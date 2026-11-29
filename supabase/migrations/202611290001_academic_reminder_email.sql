-- Review and apply manually after accounts, academic items and academic reminders.
-- No emails are sent by this migration. Opt-in defaults off. Cron is installed separately.
begin;
alter table public.academic_reminder_preferences
 add column email_enabled boolean not null default false,
 add column email_enabled_at timestamptz;

create or replace function public.academic_reminder_settings() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare caller uuid:=private.reminder_authorize();result jsonb;
begin
 select to_jsonb(p)-'user_id'-'email_enabled_at' into result from public.academic_reminder_preferences p where user_id=caller;
 return coalesce(result,'{"enabled":true,"email_enabled":false,"assignment":["day"],"exam":["week","day"],"quiz":["day"],"project":["week","day"]}'::jsonb);
end; $$;
create or replace function public.academic_reminder_settings_save(p_settings jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare caller uuid:=private.reminder_authorize();v public.academic_reminder_preferences;
begin
 if p_settings is null or jsonb_typeof(p_settings)<>'object' or not (p_settings ?& array['enabled','assignment','exam','quiz','project']) or exists(select 1 from jsonb_object_keys(p_settings) k where k not in ('enabled','assignment','exam','quiz','project','email_enabled')) or (p_settings ? 'email_enabled' and jsonb_typeof(p_settings->'email_enabled')<>'boolean') or jsonb_typeof(p_settings->'enabled')<>'boolean' then raise exception 'Invalid settings' using errcode='22023';end if;
 select * into v from jsonb_populate_record(null::public.academic_reminder_preferences,p_settings);
 if v.enabled is null or not coalesce(private.valid_reminder_offsets(v.assignment) and private.valid_reminder_offsets(v.exam) and private.valid_reminder_offsets(v.quiz) and private.valid_reminder_offsets(v.project),false) then raise exception 'Invalid offsets' using errcode='22023';end if;
 insert into public.academic_reminder_preferences(user_id,enabled,assignment,exam,quiz,project,email_enabled,email_enabled_at) values(caller,v.enabled,v.assignment,v.exam,v.quiz,v.project,coalesce(v.email_enabled,false),case when v.email_enabled then clock_timestamp() end)
 on conflict(user_id) do update set enabled=excluded.enabled,assignment=excluded.assignment,exam=excluded.exam,quiz=excluded.quiz,project=excluded.project,
 email_enabled=case when p_settings ? 'email_enabled' then excluded.email_enabled else academic_reminder_preferences.email_enabled end,
 email_enabled_at=case when not (p_settings ? 'email_enabled') then academic_reminder_preferences.email_enabled_at when not excluded.email_enabled then null when not academic_reminder_preferences.email_enabled then clock_timestamp() else academic_reminder_preferences.email_enabled_at end;
 return public.academic_reminder_settings();
end; $$;

create function private.refresh_academic_reminders_for(caller uuid) returns void language plpgsql security definer set search_path='' as $$
declare moment timestamptz;row public.academic_reminder_occurrences;
begin
 perform private.reminder_lock(caller);moment:=clock_timestamp();
 -- Queries following the owner lock see committed source state under READ COMMITTED.
 update public.academic_reminder_occurrences o set state='skipped' from public.academic_items i
 where o.user_id=caller and o.item_id=i.id and o.state='scheduled' and o.due_at<=moment and
 (i.completed_at is not null or (i.due_time is null and i.due_date<(moment at time zone 'America/New_York')::date) or (i.due_time is not null and (i.due_date+i.due_time) at time zone 'America/New_York'<moment));
 for row in select distinct on(item_id) * from public.academic_reminder_occurrences where user_id=caller and state='scheduled' and due_at<=moment order by item_id,due_at desc,id desc loop
  update public.academic_reminder_occurrences set state='skipped' where user_id=caller and item_id=row.item_id and state='scheduled' and due_at<=moment and id<>row.id;
  update public.academic_reminder_occurrences set state='delivered',delivered_at=moment,delivery_order=nextval('private.academic_delivery_order') where id=row.id;
 end loop;
end; $$;

-- Existing browser refresh keeps its authentication and catch-up behavior.
create or replace function public.academic_reminders_refresh() returns void
language plpgsql security definer set search_path='' as $$
begin perform private.refresh_academic_reminders_for(private.reminder_authorize()); end; $$;
revoke all on function private.refresh_academic_reminders_for(uuid) from public,anon,authenticated;

create table private.academic_reminder_email_outbox (
 occurrence_id uuid primary key references public.academic_reminder_occurrences(id) on delete cascade,
 status text not null default 'pending' check(status in('pending','sending','sent','failed','uncertain','cancelled')),
 attempts integer not null default 0,
 first_attempt_at timestamptz,
 next_attempt_at timestamptz not null default now(),
 lease_id uuid,
 lease_until timestamptz,
 provider_message_id text,
 accepted_at timestamptz,
 last_error text check(length(last_error)<=80)
);
alter table private.academic_reminder_email_outbox enable row level security;
revoke all on private.academic_reminder_email_outbox from public,anon,authenticated;
create table private.academic_reminder_email_budget (
 usage_day date not null,
 scope text not null,
 attempts integer not null default 0,
 primary key(usage_day,scope)
);
alter table private.academic_reminder_email_budget enable row level security;
revoke all on private.academic_reminder_email_budget from public,anon,authenticated;

-- Resolve recipients from trusted Auth records, never request bodies or profile data.
create function private.academic_email_recipient(p_user uuid) returns text
language sql stable security definer set search_path='' as $$
 select u.email from auth.users u where u.id=p_user and u.email_confirmed_at is not null
 and lower(split_part(u.email,'@',2))='stonybrook.edu' and u.email ~ '^[^@]+@[^@]+$'
 and exists(select 1 from auth.identities i where i.user_id=u.id and i.provider='google'
   and i.identity_data->>'email_verified'='true' and lower(i.identity_data->>'email')=lower(u.email));
$$;
create function private.academic_email_current(p_occurrence uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.academic_reminder_occurrences o
 join public.academic_items i on i.id=o.item_id
 join public.academic_reminder_preferences p on p.user_id=o.user_id
 where o.id=p_occurrence and o.state='delivered' and o.dismissed_at is null
 and p.enabled and p.email_enabled and o.due_at>=p.email_enabled_at
 and i.completed_at is null and i.reminder_revision=o.revision
 and private.academic_email_recipient(o.user_id) is not null
 and case when i.due_time is null then i.due_date >= (now() at time zone 'America/New_York')::date
 else (i.due_date+i.due_time) at time zone 'America/New_York'>=now() end);
$$;

-- Fixed budgets: 250 attempts total/day and 20/student/day (UTC), including retries.
-- Claim at most 5 per invocation; exclusive leases keep overlapping workers apart.
create function public.academic_reminder_email_claim() returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 owner_id uuid; job record; result jsonb:='[]'; token uuid;
 day_key date := (clock_timestamp() at time zone 'UTC')::date;
 global_count integer; user_count integer;
begin
 if not pg_try_advisory_xact_lock(hashtextextended('academic-reminder-email-worker',0)) then return result; end if;
 for owner_id in select distinct o.user_id from public.academic_reminder_occurrences o
 join public.academic_reminder_preferences p on p.user_id=o.user_id
 where p.enabled and p.email_enabled and o.state='scheduled' and o.due_at<=now()
 and private.academic_email_recipient(o.user_id) is not null
 loop perform private.refresh_academic_reminders_for(owner_id); end loop;

 -- Enabling email never backfills previously crossed thresholds. Stale reminders expire.
 insert into private.academic_reminder_email_outbox(occurrence_id)
 select o.id from public.academic_reminder_occurrences o
 where o.due_at between now()-interval '1 hour' and now()
 and private.academic_email_current(o.id)
 on conflict do nothing;
 update private.academic_reminder_email_outbox q set status='cancelled',lease_id=null,lease_until=null
 where q.status in('pending','sending') and not private.academic_email_current(q.occurrence_id);
 -- An expired uncertain send is never replayed outside our 10-minute retry window.
 update private.academic_reminder_email_outbox set status='uncertain',lease_id=null,lease_until=null
 where status in('pending','sending') and (lease_until is null or lease_until<now())
 and first_attempt_at is not null and (first_attempt_at<now()-interval '10 minutes' or attempts>=3);

 insert into private.academic_reminder_email_budget values(day_key,'global',0) on conflict do nothing;
 select attempts into global_count from private.academic_reminder_email_budget
 where usage_day=day_key and scope='global' for update;
 for job in select q.occurrence_id,o.user_id from private.academic_reminder_email_outbox q
 join public.academic_reminder_occurrences o on o.id=q.occurrence_id
 where q.status in('pending','sending') and q.next_attempt_at<=now()
 and (q.lease_until is null or q.lease_until<now())
 and o.due_at>=now()-interval '1 hour' and private.academic_email_current(q.occurrence_id)
 order by o.due_at,q.occurrence_id limit 100
 loop
  exit when jsonb_array_length(result)>=5 or global_count>=250;
  insert into private.academic_reminder_email_budget values(day_key,job.user_id::text,0) on conflict do nothing;
  select attempts into user_count from private.academic_reminder_email_budget
   where usage_day=day_key and scope=job.user_id::text for update;
  if user_count>=20 then continue; end if;
  token:=gen_random_uuid();
  update private.academic_reminder_email_budget set attempts=attempts+1
   where usage_day=day_key and scope in('global',job.user_id::text);
  global_count:=global_count+1;
  update private.academic_reminder_email_outbox set status='sending',attempts=attempts+1,
   first_attempt_at=coalesce(first_attempt_at,now()),lease_id=token,lease_until=now()+interval '2 minutes'
   where occurrence_id=job.occurrence_id;
  result:=result||jsonb_build_array(jsonb_build_object('id',job.occurrence_id,'lease',token));
 end loop;
 return result;
end; $$;

-- Check opt-out, completion, deletion and rescheduling again immediately before sending.
create function public.academic_reminder_email_payload(p_id uuid,p_lease uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 select jsonb_build_object('id',o.id,'email',private.academic_email_recipient(o.user_id),
 'title',o.title,'course_code',o.course_code,'item_type',o.item_type,
 'deadline_date',o.deadline_date,'deadline_time',o.deadline_time)
 into result from private.academic_reminder_email_outbox q
 join public.academic_reminder_occurrences o on o.id=q.occurrence_id
 where q.occurrence_id=p_id and q.lease_id=p_lease and q.status='sending' and q.lease_until>now()
 and q.first_attempt_at>now()-interval '10 minutes' and private.academic_email_current(o.id);
 return result;
end; $$;
create function public.academic_reminder_email_finish(p_id uuid,p_lease uuid,p_outcome text,p_message_id text default null,p_error text default null) returns void
language plpgsql security definer set search_path='' as $$
begin
 if p_outcome not in ('sent','retry','failed','cancelled') then raise exception 'Invalid outcome'; end if;
 update private.academic_reminder_email_outbox set
 status=case when p_outcome='retry' then case when attempts>=3 then 'uncertain' else 'pending' end else p_outcome end,
 next_attempt_at=now()+interval '1 minute',lease_id=null,lease_until=null,
 provider_message_id=case when p_outcome='sent' then left(p_message_id,500) else null end,
 accepted_at=case when p_outcome='sent' then now() else null end,
 last_error=left(p_error,80)
 where occurrence_id=p_id and lease_id=p_lease and status='sending';
end; $$;
revoke all on function private.academic_email_recipient(uuid),private.academic_email_current(uuid) from public,anon,authenticated;
revoke all on function public.academic_reminder_email_claim(),public.academic_reminder_email_payload(uuid,uuid),public.academic_reminder_email_finish(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.academic_reminder_email_claim(),public.academic_reminder_email_payload(uuid,uuid),public.academic_reminder_email_finish(uuid,uuid,text,text,text) to service_role;
commit;
