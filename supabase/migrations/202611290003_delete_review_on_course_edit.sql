-- Delete only the owner's review when an enrollment edit moves it to a
-- different course offering. Removing a course uses a separate code path.
begin;

create function private.delete_owned_review_after_course_edit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  replacement_offering_id text;
begin
  if old.course_offering_id is null
    or new.superseded_by is null then
    return new;
  end if;

  select e.course_offering_id into replacement_offering_id
  from public.course_enrollments e
  where e.id = new.superseded_by
    and e.user_id = new.user_id;

  if old.course_offering_id is distinct from replacement_offering_id then
    delete from public.course_reviews
    where user_id = old.user_id
      and offering_id = old.course_offering_id;
  end if;

  return new;
end;
$$;

revoke all on function private.delete_owned_review_after_course_edit() from public, anon, authenticated;

create trigger course_enrollment_delete_owned_review_after_edit
after update of superseded_by on public.course_enrollments
for each row
when (old.superseded_by is null and new.superseded_by is not null)
execute function private.delete_owned_review_after_course_edit();

commit;
