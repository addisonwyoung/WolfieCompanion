-- Additive RPC for owner review/manual application. Apply after 202611300001_study_note_colors.sql,
-- before releasing the edit-capable client. Never applied by the client.
begin;

create function public.edit_study_group_task(p_task_id uuid,p_title text,p_details text,p_color text)
returns void language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid(); group_value uuid;
begin
 if caller is null or not private.is_eligible() then
  raise exception 'Eligible student account required' using errcode='42501';
 end if;
 if p_title is null or length(btrim(p_title)) not between 1 and 160
 or p_details is not null and length(btrim(p_details))>1000 then
  raise exception 'Task title must be 1 to 160 characters and details at most 1,000 characters' using errcode='22023';
 end if;
 if p_color is null or p_color not in ('yellow','pink','blue','green','lavender','peach') then
  raise exception 'Unsupported note color' using errcode='22023';
 end if;
 select group_id into group_value from public.study_group_tasks where id=p_task_id;
 if not found then raise exception 'Note unavailable' using errcode='42501'; end if;
 perform private.study_lock_member(group_value);
 update public.study_group_tasks t set title=btrim(p_title),details=coalesce(btrim(p_details),''),color=p_color
 where t.id=p_task_id and t.created_by=caller
 and exists(select 1 from public.study_group_members m where m.group_id=t.group_id and m.user_id=caller and m.status='accepted');
 if not found then raise exception 'Only an accepted note author can edit this note' using errcode='42501'; end if;
end; $$;

revoke all on function public.edit_study_group_task(uuid,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.edit_study_group_task(uuid,text,text,text) to authenticated;
commit;
