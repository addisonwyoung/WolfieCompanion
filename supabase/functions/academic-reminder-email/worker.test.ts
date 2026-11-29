import { createReminderHandler, reminderEmail, sendReminder } from './worker.ts';

function equal(actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}
const env = { SUPABASE_URL: 'https://project.example', SUPABASE_SERVICE_ROLE_KEY: 'service-key', BREVO_API_KEY: 'email-key', BREVO_SENDER_EMAIL: 'sender@example.com', REMINDER_CRON_SECRET: 'a'.repeat(64), REMINDER_EMAIL_ENABLED: '1' };
const payload = { id: 'e0000000-0000-4000-8000-000000000001', email: 'student@stonybrook.edu', title: 'Project <one>', course_code: 'CSE 416', item_type: 'project', deadline_date: '2026-12-05', deadline_time: '17:30:00' };
const post = () => new Request('https://worker.example', { method: 'POST', headers: { 'X-Reminder-Secret': env.REMINDER_CRON_SECRET } });

Deno.test('scheduler rejects anonymous/student calls before contacting any service and supports kill switch', async () => {
  let calls = 0;
  const request: typeof fetch = () => { calls++; throw new Error('No service should be contacted'); };
  equal((await createReminderHandler(env, request)(new Request('https://worker.example', { method: 'POST', headers: { Authorization: 'Bearer student-token' } }))).status, 401);
  equal((await createReminderHandler(env, request)(new Request('https://worker.example'))).status, 405);
  equal((await createReminderHandler({ ...env, REMINDER_EMAIL_ENABLED: '0' }, request)(post())).status, 200);
  equal((await createReminderHandler({ ...env, BREVO_API_KEY: '' }, request)(post())).status, 503);
  equal(calls, 0);
});

Deno.test('sends only the recipient resolved by the database, with stable occurrence ID and safe text', async () => {
  const calls: string[] = [];
  const request: typeof fetch = async (url, options) => {
    const name = String(url).split('/').at(-1)!;
    calls.push(name);
    const body = JSON.parse((options as { body: string }).body);
    if (name === 'academic_reminder_email_claim') return Response.json([{ id: payload.id, lease: 'lease' }]);
    if (name === 'academic_reminder_email_payload') return Response.json(payload);
    if (name === 'email') {
      equal(body.to, [{ email: payload.email }]); equal(body.headers, { idempotencyKey: payload.id });
      equal(body.htmlContent, undefined); equal(body.textContent.includes('17:30 Eastern Time'), true);
      return Response.json({ messageId: 'accepted-id' }, { status: 201 });
    }
    equal(body.p_outcome, 'sent'); equal(body.p_message_id, 'accepted-id');
    return new Response(null, { status: 204 });
  };
  const response = await createReminderHandler(env, request)(post());
  equal(response.status, 200); equal((await response.json()).accepted, 1);
  equal(calls, ['academic_reminder_email_claim', 'academic_reminder_email_payload', 'email', 'academic_reminder_email_finish']);
  equal(reminderEmail({ ...payload, title: 'Title\r\nBcc: victim' }, { email: 'from@example.com', name: 'Wolfie' }).subject.includes('\n'), false);
});

Deno.test('opt-out or completion between claim and send cancels without contacting Brevo', async () => {
  let sent = false;
  const request: typeof fetch = async (url, options) => {
    const name = String(url).split('/').at(-1)!;
    if (name === 'academic_reminder_email_claim') return Response.json([{ id: payload.id, lease: 'lease' }]);
    if (name === 'academic_reminder_email_payload') return Response.json(null);
    if (name === 'email') sent = true;
    equal(JSON.parse((options as { body: string }).body).p_outcome, 'cancelled');
    return new Response(null, { status: 204 });
  };
  equal((await createReminderHandler(env, request)(post())).status, 200); equal(sent, false);
});

Deno.test('bounded retries reuse idempotency key; duplicates are accepted and permanent failures are not retried', async () => {
  for (const [status, code, outcome] of [[429, '', 'retry'], [500, '', 'retry'], [401, '', 'failed'], [400, 'duplicate_parameter', 'sent']] as const) {
    equal((await sendReminder(payload, env, async () => Response.json({ code }, { status }))).outcome, outcome);
  }
  equal((await sendReminder(payload, env, () => { throw new Error('network timeout'); })).outcome, 'retry');
  equal((await sendReminder(payload, env, async () => new Response('invalid', { status: 201 }))).outcome, 'retry');
});

Deno.test('database failure fails closed; acknowledgement failure never pretends the batch completed', async () => {
  let providerCalls = 0;
  const databaseDown: typeof fetch = async () => new Response('private database details', { status: 500 });
  const response = await createReminderHandler(env, databaseDown)(post());
  equal(response.status, 503); equal((await response.text()).includes('private database'), false);
  const ackFailure: typeof fetch = async url => {
    const name = String(url).split('/').at(-1);
    if (name === 'academic_reminder_email_claim') return Response.json([{ id: payload.id, lease: 'lease' }]);
    if (name === 'academic_reminder_email_payload') return Response.json(payload);
    if (name === 'email') { providerCalls++; return Response.json({ messageId: 'id' }, { status: 201 }); }
    return new Response('', { status: 500 });
  };
  equal((await createReminderHandler(env, ackFailure)(post())).status, 503); equal(providerCalls, 1);
});
