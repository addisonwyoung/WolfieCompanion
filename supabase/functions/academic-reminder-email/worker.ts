type Environment = Record<string, string | undefined>;
type Job = { id: string; lease: string };
type Payload = { id: string; email: string; title: string; course_code: string; item_type: string; deadline_date: string; deadline_time: string | null };
type Outcome = { outcome: 'sent' | 'retry' | 'failed'; messageId?: string; error?: string };

export function reminderEmail(payload: Payload, sender: { email: string; name: string }) {
  // Plain text: course titles cannot inject HTML or additional email headers.
  const subjectTitle = `${payload.course_code}: ${payload.title}`.replace(/[\r\n]/g, ' ').slice(0, 180);
  return {
    sender,
    to: [{ email: payload.email }],
    subject: `Academic reminder — ${subjectTitle}`,
    textContent: [
      `${payload.course_code} — ${payload.title}`,
      `Type: ${payload.item_type}`,
      `Due: ${payload.deadline_date}${payload.deadline_time ? ` at ${payload.deadline_time.slice(0, 5)} Eastern Time` : ' (no specific time)'}`,
      '',
      'View your coursework: https://wolfiecompanion.vercel.app/',
      '',
      'You opted into academic reminder emails for Wolfie Companion.',
      'To stop these emails, open Notifications → Reminder settings and turn off “Email me academic reminders”.',
    ].join('\n'),
    headers: { idempotencyKey: payload.id },
    tags: ['academic-reminder'],
  };
}

export async function sendReminder(payload: Payload, env: Environment, request: typeof fetch): Promise<Outcome> {
  try {
    const response = await request('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'api-key': env.BREVO_API_KEY! },
      body: JSON.stringify(reminderEmail(payload, { email: env.BREVO_SENDER_EMAIL!, name: env.BREVO_SENDER_NAME || 'Wolfie Companion' })),
      signal: AbortSignal.timeout(10_000),
    });
    const body = await response.json().catch(() => ({}));
    if (response.status === 201 && typeof body.messageId === 'string') return { outcome: 'sent', messageId: body.messageId };
    // Brevo already accepted a previous request with this occurrence UUID.
    if (response.status === 400 && body.code === 'duplicate_parameter') return { outcome: 'sent' };
    if (response.status === 429 || response.status >= 500 || response.status === 408 || response.ok) {
      return { outcome: 'retry', error: `provider_${response.status}` };
    }
    return { outcome: 'failed', error: `provider_${response.status}` };
  } catch {
    // Delivery is uncertain. Only retry the same UUID within the database's short window.
    return { outcome: 'retry', error: 'provider_timeout_or_network' };
  }
}

export function createReminderHandler(env: Environment, request: typeof fetch = fetch) {
  return async (req: Request): Promise<Response> => {
    const reply = (status: number, body: object) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
    if (req.method !== 'POST') return reply(405, { error: 'POST required.' });
    if (!env.REMINDER_CRON_SECRET || env.REMINDER_CRON_SECRET.length < 32) return reply(503, { error: 'Reminder scheduler is not configured.' });
    if (req.headers.get('X-Reminder-Secret') !== env.REMINDER_CRON_SECRET) return reply(401, { error: 'Unauthorized.' });
    if (env.REMINDER_EMAIL_ENABLED !== '1') return reply(200, { enabled: false, processed: 0 });
    if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY || !env.BREVO_API_KEY || !env.BREVO_SENDER_EMAIL) {
      return reply(503, { error: 'Reminder email configuration is incomplete.' });
    }
    async function rpc<T>(name: string, args: object = {}): Promise<T> {
      const response = await request(`${env.SUPABASE_URL}/rest/v1/rpc/${name}`, {
        method: 'POST',
        headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY!, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(args), signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) throw new Error('Reminder database unavailable.');
      return response.status === 204 ? undefined as T : await response.json() as T;
    }
    try {
      const jobs = await rpc<Job[]>('academic_reminder_email_claim');
      if (!Array.isArray(jobs) || jobs.length > 5) throw new Error('Invalid reminder batch.');
      const counts = { processed: 0, accepted: 0, retry: 0, failed: 0, cancelled: 0 };
      for (const job of jobs) {
        const payload = await rpc<Payload | null>('academic_reminder_email_payload', { p_id: job.id, p_lease: job.lease });
        if (!payload) {
          await rpc('academic_reminder_email_finish', { p_id: job.id, p_lease: job.lease, p_outcome: 'cancelled' });
          counts.cancelled++; counts.processed++; continue;
        }
        const result = await sendReminder(payload, env, request);
        await rpc('academic_reminder_email_finish', { p_id: job.id, p_lease: job.lease, p_outcome: result.outcome, p_message_id: result.messageId ?? null, p_error: result.error ?? null });
        counts.processed++;
        if (result.outcome === 'sent') counts.accepted++;
        else counts[result.outcome]++;
      }
      return reply(200, { enabled: true, ...counts });
    } catch {
      // Do not log coursework, recipients, provider bodies or secrets.
      return reply(503, { error: 'Reminder delivery could not finish. Check the reminder job and database configuration.' });
    }
  };
}
