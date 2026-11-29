-- Disposable localhost PostgreSQL ONLY. Apply the email migration first.
\set ON_ERROR_STOP on
begin;
create function pg_temp.assert(ok boolean,message text) returns void language plpgsql as $$begin if ok is distinct from true then raise exception 'ASSERT: %',message;end if;end $$;
insert into auth.users(id,email,email_confirmed_at) values
 ('e0000000-0000-4000-8000-000000000001','email-a@stonybrook.edu',now()),
 ('e0000000-0000-4000-8000-000000000002','email-b@stonybrook.edu',now()),
 ('e0000000-0000-4000-8000-000000000003','outsider@example.com',now());
insert into auth.identities select id,'google',jsonb_build_object('email',email,'email_verified',true) from auth.users where id::text like 'e0000000-%';
insert into public.user_courses(id,user_id,course_code) values
 ('e1000000-0000-4000-8000-000000000001','e0000000-0000-4000-8000-000000000001','CSE 416');
select pg_temp.assert(not has_function_privilege('authenticated','public.academic_reminder_email_claim()','execute'),'student cannot send email');
select pg_temp.assert(not has_function_privilege('anon','public.academic_reminder_email_payload(uuid,uuid)','execute'),'anon cannot see recipients');
select pg_temp.assert(not has_table_privilege('authenticated','private.academic_reminder_email_outbox','select'),'outbox private');
select pg_temp.assert(private.academic_email_recipient('e0000000-0000-4000-8000-000000000003') is null,'outsider excluded');
set local role authenticated;
select set_config('request.jwt.claim.sub','e0000000-0000-4000-8000-000000000001',true);
select pg_temp.assert(public.academic_reminder_settings()->>'email_enabled'='false','email defaults off');
select public.academic_reminder_settings_save('{"enabled":true,"assignment":["day"],"quiz":["day"],"exam":["day"],"project":["day"],"email_enabled":true}');
-- Older clients cannot silently turn off a previously saved email preference.
select public.academic_reminder_settings_save('{"enabled":true,"assignment":["day"],"quiz":["day"],"exam":["day"],"project":["day"]}');
select pg_temp.assert(public.academic_reminder_settings()->>'email_enabled'='true','old client preserves opt-in');
insert into public.academic_items(id,user_course_id,title,type,due_date,due_time,reminder_offsets)
 values('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001','Project','assignment',current_date+5,'17:00',array['day']);
reset role;
-- Move a synthetic threshold into the past, without changing production clocks.
update public.academic_reminder_preferences set email_enabled_at=now()-interval '10 minutes';
update public.academic_reminder_occurrences set due_at=now()-interval '1 minute';
set local role service_role;
select set_config('test.claim',public.academic_reminder_email_claim()::text,true);
select pg_temp.assert(jsonb_array_length(current_setting('test.claim')::jsonb)=1,'background delivery without browser');
select set_config('test.id',current_setting('test.claim')::jsonb->0->>'id',true);
select set_config('test.lease',current_setting('test.claim')::jsonb->0->>'lease',true);
select pg_temp.assert(public.academic_reminder_email_payload(current_setting('test.id')::uuid,current_setting('test.lease')::uuid)->>'email'='email-a@stonybrook.edu','recipient comes from Auth');
select pg_temp.assert(public.academic_reminder_email_payload(current_setting('test.id')::uuid,gen_random_uuid()) is null,'wrong lease rejected');
select pg_temp.assert(public.academic_reminder_email_claim()='[]','overlapping workers cannot claim twice');
reset role;
update public.academic_reminder_preferences set email_enabled=false;
set local role service_role;
select pg_temp.assert(public.academic_reminder_email_payload(current_setting('test.id')::uuid,current_setting('test.lease')::uuid) is null,'opt-out before send suppresses');
reset role;
update public.academic_reminder_preferences set email_enabled=true;
set local role service_role;
select public.academic_reminder_email_finish(current_setting('test.id')::uuid,current_setting('test.lease')::uuid,'sent','provider-id');
select pg_temp.assert(public.academic_reminder_email_claim()='[]','accepted email never replayed');
reset role;
select pg_temp.assert((select status='sent' and provider_message_id='provider-id' from private.academic_reminder_email_outbox),'acceptance recorded');

-- More synthetic coursework for expiry, cancellation, and daily budget checks.
insert into public.academic_items(user_id,user_course_id,title,type,due_date,due_time,reminder_offsets)
 values('e0000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001','Second','quiz',current_date+5,'17:00',array['day']);
update public.academic_reminder_occurrences set due_at=now()-interval '1 minute' where state='scheduled';
update private.academic_reminder_email_budget set attempts=250 where scope='global';
select pg_temp.assert(public.academic_reminder_email_claim()='[]','global daily cap');
update private.academic_reminder_email_budget set attempts=0 where scope='global';
update private.academic_reminder_email_budget set attempts=20 where scope<>'global';
select pg_temp.assert(public.academic_reminder_email_claim()='[]','student daily cap');
update private.academic_reminder_email_budget set attempts=0;
select set_config('test.claim',public.academic_reminder_email_claim()::text,true);
select pg_temp.assert(jsonb_array_length(current_setting('test.claim')::jsonb)=1,'allowance available');
select set_config('test.id',current_setting('test.claim')::jsonb->0->>'id',true);
select set_config('test.lease',current_setting('test.claim')::jsonb->0->>'lease',true);
-- An acknowledgement outage must not cause a duplicate long after provider dedup expires.
update private.academic_reminder_email_outbox set first_attempt_at=now()-interval '11 minutes',lease_until=now()-interval '1 minute' where occurrence_id=current_setting('test.id')::uuid;
select pg_temp.assert(public.academic_reminder_email_claim()='[]','expired uncertain send never replays');
select pg_temp.assert((select status='uncertain' from private.academic_reminder_email_outbox where occurrence_id=current_setting('test.id')::uuid),'uncertainty visible to owner');
-- Re-enable does not backfill old reminders.
update public.academic_reminder_preferences set email_enabled_at=now();
select pg_temp.assert(not private.academic_email_current(current_setting('test.id')::uuid),'old threshold not backfilled');
rollback;
