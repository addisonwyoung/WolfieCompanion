-- Shared note colors only. Owner review/manual application; never run by the client.
-- Deployment: apply after 202611210002_study_buddies_authorization.sql, verify RPCs,
-- then deploy the color-aware client. Do not deploy the new client first.
-- Compatibility: old add_study_group_task callers keep their signature and get yellow;
-- existing notes retain all content with a yellow default. The group JSON only gains
-- task.color. Older clients ignore it; newer clients default missing colors to yellow.
-- This migration does not change project-role, completion, deletion or invitation rules.
-- Keep the additive schema/RPCs if rolling the client back; do not drop note colors.
begin;
alter table public.study_group_tasks add column color text not null default 'yellow'
 check (color in ('yellow','pink','blue','green','lavender','peach'));

create function public.add_colored_study_group_task(p_group_id uuid,p_title text,p_details text,p_color text default 'yellow')
returns uuid language plpgsql security definer set search_path='' as $$
declare task_id uuid; begin
 if p_color is null or p_color not in ('yellow','pink','blue','green','lavender','peach') then
  raise exception 'Unsupported note color' using errcode='22023';
 end if;
 -- Reuse all existing authentication, accepted-membership, capacity and content checks.
 task_id := public.add_study_group_task(p_group_id,p_title,p_details);
 update public.study_group_tasks set color=p_color where id=task_id;
 return task_id;
end; $$;

create function public.set_study_group_task_color(p_task_id uuid,p_color text)
returns void language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid(); group_value uuid; begin
 if caller is null or not private.is_eligible() then raise exception 'Eligible student account required' using errcode='42501'; end if;
 if p_color is null or p_color not in ('yellow','pink','blue','green','lavender','peach') then raise exception 'Unsupported note color' using errcode='22023'; end if;
 select group_id into group_value from public.study_group_tasks where id=p_task_id;
 if not found then raise exception 'Note unavailable' using errcode='42501'; end if;
 perform private.study_lock_member(group_value);
 update public.study_group_tasks t set color=p_color where t.id=p_task_id and t.created_by=caller
 and exists(select 1 from public.study_group_members m where m.group_id=t.group_id and m.user_id=caller and m.status='accepted');
 if not found then raise exception 'Only an accepted note author can change its color' using errcode='42501'; end if;
end; $$;
revoke all on function public.add_colored_study_group_task(uuid,text,text,text),public.set_study_group_task_color(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.add_colored_study_group_task(uuid,text,text,text),public.set_study_group_task_color(uuid,text) to authenticated;

create or replace function public.my_study_groups() returns jsonb
language plpgsql stable security definer set search_path='' as $$ declare result jsonb; at_time timestamptz:=clock_timestamp(); begin
 if auth.uid() is null or not private.is_eligible() then raise exception 'Study group unavailable' using errcode='42501'; end if;
 select coalesce(jsonb_agg(jsonb_build_object(
 'group_id',g.id,'course_code',g.course_code,'course_section',g.course_section,'name',g.name,'created_at',g.created_at,
 'owner_id',case when mine.status='accepted' then g.created_by else null end,'my_status',mine.status,
 'professor_first_name',g.professor_first_name,'professor_last_name',g.professor_last_name,'semester',g.semester,'academic_year',g.academic_year,
 'can_invite',mine.status='accepted' and private.study_offering_member(auth.uid(),g.id),
 'pending_count',case when mine.status='accepted' then (select count(*) from public.study_group_members m where m.group_id=g.id and m.status='pending' and m.invitation_id is not null and m.invitation_issued_at+interval '168 hours'>at_time) else 0 end,
 'invitation_id',mine.invitation_id,'expires_at',mine.invitation_issued_at+interval '168 hours',
 'invitation_state',case when mine.status='accepted' then null when mine.invitation_id is null then 'unavailable' when mine.invitation_issued_at+interval '168 hours'<=at_time then 'expired' else 'pending' end,
 'inviter',case when mine.status='pending' and mine.invited_by is not null then jsonb_build_object('student_id',mine.invited_by,'name',coalesce((select name from public.profiles where id=mine.invited_by),'A classmate')) else null end,
 'members',case when mine.status='accepted' then (select coalesce(jsonb_agg(jsonb_build_object('user_id',m.user_id,'name',p.name,'status',m.status,'role',m.role,'study_role',m.study_role) order by m.created_at,m.user_id),'[]'::jsonb) from public.study_group_members m join public.profiles p on p.id=m.user_id where m.group_id=g.id and m.status='accepted') else '[]'::jsonb end,
 'availability',case when mine.status='accepted' then (select coalesce(jsonb_agg(jsonb_build_object('user_id',a.user_id,'day',a.day,'start_minute',a.start_minute,'end_minute',a.end_minute) order by a.user_id,a.day,a.start_minute),'[]'::jsonb) from public.study_group_availability a join public.study_group_members m on m.group_id=a.group_id and m.user_id=a.user_id where a.group_id=g.id and m.status='accepted') else '[]'::jsonb end,
 'tasks',case when mine.status='accepted' then (select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'title',t.title,'details',t.details,'is_complete',t.is_complete,'created_by',t.created_by,'created_by_name',coalesce(p.name,'Group member'),'created_at',t.created_at,'color',t.color) order by t.created_at desc,t.id),'[]'::jsonb) from public.study_group_tasks t left join public.profiles p on p.id=t.created_by where t.group_id=g.id) else '[]'::jsonb end,
 'outgoing_invitations',case when mine.status='accepted' then (select coalesce(jsonb_agg(jsonb_build_object('student_id',m.user_id,'name',coalesce(p.name,'A classmate'),'invitation_id',m.invitation_id,'expires_at',m.invitation_issued_at+interval '168 hours','state',case when m.invitation_id is null then 'unavailable' when m.invitation_issued_at+interval '168 hours'<=at_time then 'expired' else 'pending' end) order by m.user_id),'[]'::jsonb) from public.study_group_members m left join public.profiles p on p.id=m.user_id where m.group_id=g.id and m.status='pending' and m.invited_by=auth.uid()) else '[]'::jsonb end
 ) order by g.created_at desc),'[]'::jsonb) into result from public.study_groups g join public.study_group_members mine on mine.group_id=g.id where mine.user_id=auth.uid();
 return result;
end; $$;

commit;
