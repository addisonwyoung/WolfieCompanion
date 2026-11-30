-- Tighten the academic item guard: legacy planner courses can group several
-- current section enrollments, so every active section under that course ID
-- must be verified before coursework can schedule reminders.
begin;

create or replace function private.require_verified_academic_course()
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
      and not exists (
        select 1
        from public.course_enrollments other
        where other.user_id = e.user_id
          and other.legacy_user_course_id = e.legacy_user_course_id
          and other.semester = e.semester
          and other.academic_year = e.academic_year
          and other.revoked_at is null
          and other.verification_status in ('pending', 'rejected')
      )
  ) then
    raise exception 'Choose a verified current course before adding reminders.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

commit;
