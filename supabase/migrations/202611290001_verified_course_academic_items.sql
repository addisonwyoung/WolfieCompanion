-- Require a verified current-term course before creating coursework or
-- changing fields that can schedule academic reminders.
begin;

create function private.require_verified_academic_course()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  needs_verification boolean := tg_op = 'INSERT';
begin
  if tg_op = 'UPDATE' then
    needs_verification :=
      (new.user_course_id, new.type, new.due_date, new.due_time, new.reminder_offsets)
      is distinct from
      (old.user_course_id, old.type, old.due_date, old.due_time, old.reminder_offsets);
  end if;

  if not needs_verification then return new; end if;

  if not exists (
    select 1
    from public.course_enrollments e
    cross join lateral private.resolve_current_semester(now()) term
    where e.user_id = new.user_id
      and e.legacy_user_course_id = new.user_course_id
      and e.semester = term.semester
      and e.academic_year = term.academic_year
      and e.revoked_at is null
      and e.verification_status = 'verified'
  ) then
    raise exception 'Choose a verified current course before adding reminders.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

revoke all on function private.require_verified_academic_course() from public, anon, authenticated;

create trigger academic_items_require_verified_course
before insert or update on public.academic_items
for each row execute function private.require_verified_academic_course();

commit;
