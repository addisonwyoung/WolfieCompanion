-- Local migration for manual review; does not depend on course enrollment.
begin;

create function public.friend_list()
returns table (
  student_id uuid, name text, major text, year text, interests text[],
  residence_status text, has_shared_avatar boolean
)
language plpgsql stable security definer set search_path = '' as $$
declare caller uuid := auth.uid();
begin
  if caller is null or not private.is_eligible() then
    raise exception 'Eligible student account required' using errcode = '42501';
  end if;
  return query
  select p.id, p.name, p.major,
    case when p.share_year then p.year else null end,
    case when p.share_interests then p.interests else null end,
    case when p.share_residence_status then p.residence_status else null end,
    p.share_avatar and p.avatar_path is not null
  from public.friendships f
  join public.profiles p on p.id = case when f.user_id = caller then f.friend_id else f.user_id end
  where caller in (f.user_id, f.friend_id)
    and private.student_visible(caller, p.id, true)
  order by p.name, p.id;
end;
$$;

revoke all on function public.friend_list() from public, anon, authenticated;
grant execute on function public.friend_list() to authenticated;

commit;
