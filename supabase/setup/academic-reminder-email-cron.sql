-- Apply AFTER the migration, deployed function and Edge Function secrets.
-- Requires pg_cron, pg_net, and Supabase Vault enabled in the dashboard.
-- First add these TWO secrets in Supabase Vault (not this file):
--   reminder_project_url = https://YOUR_PROJECT.supabase.co
--   reminder_cron_secret = the SAME random value as REMINDER_CRON_SECRET in Edge secrets
-- No Brevo key or Supabase service key is stored in the cron command.
do $$
begin
 if not exists(select 1 from vault.decrypted_secrets where name='reminder_project_url')
 or not exists(select 1 from vault.decrypted_secrets where name='reminder_cron_secret' and length(decrypted_secret)>=32) then
  raise exception 'Create reminder_project_url and reminder_cron_secret in Vault first';
 end if;
end; $$;

select cron.schedule(
 'academic-reminder-email',
 '* * * * *',
 $job$
 select net.http_post(
  url := (select decrypted_secret from vault.decrypted_secrets where name='reminder_project_url') || '/functions/v1/academic-reminder-email',
  headers := jsonb_build_object('Content-Type','application/json','X-Reminder-Secret',
   (select decrypted_secret from vault.decrypted_secrets where name='reminder_cron_secret')),
  body := '{}'::jsonb,
  timeout_milliseconds := 90000
 );
 $job$
);

-- To stop scheduling later:
-- select cron.unschedule('academic-reminder-email');
