-- Disposable audited PostgreSQL ONLY. No hosted execution.
\set ON_ERROR_STOP on
begin;
create function pg_temp.assert(ok boolean,label text) returns void language plpgsql as $$ begin
 if ok is distinct from true then raise exception 'ASSERT: %',label; end if;
end; $$;
create function pg_temp.actor(n integer) returns uuid language sql as $$ select ('d8200000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid; $$;
create function pg_temp.run(n integer,sql text,allowed boolean default true,code text default '42501') returns void language plpgsql as $$
declare failed boolean:=false; begin
 perform set_config('request.jwt.claim.sub',pg_temp.actor(n)::text,true); set local role authenticated;
 begin execute sql; exception when others then if sqlstate<>code then raise; end if; failed:=true; end;
 reset role; perform pg_temp.assert(failed=not allowed,'authorization: '||sql);
end; $$;
insert into auth.users(id,email,email_confirmed_at)
select pg_temp.actor(n),'study'||n||'@stonybrook.edu',now() from generate_series(1,12)n;
insert into auth.identities(user_id,provider,identity_data)
select id,'google',jsonb_build_object('email',email,'email_verified',true) from auth.users where id::text like 'd8200000-%';
insert into public.course_offerings(id,course_code,course_title,professor_name,section,professor_first_name,professor_last_name,semester,academic_year)
select 'study-fixture','CSE 416','Study fixture','Ada Lovelace','01','Ada','Lovelace',semester,academic_year from private.resolve_current_semester(now());
insert into public.course_enrollments(user_id,course_code,course_number,section,professor_first_name,professor_last_name,semester,academic_year,verification_status,course_offering_id)
select pg_temp.actor(n),'CSE','416','01','Ada',case when n=11 then 'Other' else 'Lovelace' end,t.semester,t.academic_year,
 case when n=12 then 'pending' else 'verified' end,case when n=12 then null else 'study-fixture' end
from generate_series(1,12)n cross join private.resolve_current_semester(now()) t;
update public.profiles set is_private=true where id in(pg_temp.actor(1),pg_temp.actor(2),pg_temp.actor(4));
insert into public.friendships(user_id,friend_id) values(pg_temp.actor(1),pg_temp.actor(2));
set local role authenticated;
select set_config('request.jwt.claim.sub',pg_temp.actor(1)::text,true);
select pg_temp.assert(exists(select 1 from jsonb_array_elements(public.study_invitation_candidates('CSE 416','01','Ada','Lovelace')) x where x->>'student_id'=pg_temp.actor(2)::text),'private friend candidate');
select pg_temp.assert(not exists(select 1 from jsonb_array_elements(public.study_invitation_candidates('CSE 416','01','Ada','Lovelace')) x where x->>'student_id' in(pg_temp.actor(4)::text,pg_temp.actor(11)::text,pg_temp.actor(12)::text)),'private nonfriend/wrong professor/pending excluded');
select set_config('test.study',public.study_create('CSE 416','01','Ada','Lovelace','Verified group',array[pg_temp.actor(2),pg_temp.actor(3)],'d8200000-0000-0000-0001-000000000001')::text,true);
reset role;
select pg_temp.assert((select private.study_occupied(current_setting('test.study')::uuid,clock_timestamp())=3),'reservation count');
-- Exact section/semester/year/course and account eligibility cannot be bypassed by UUID.
do $$ declare n integer; original public.course_enrollments; begin
 select * into original from public.course_enrollments where user_id=pg_temp.actor(10);
 for n in 1..4 loop
  update public.course_enrollments set section=case when n=1 then '02' else original.section end,
   semester=case when n=2 then case when original.semester='Fall' then 'Spring' else 'Fall' end else original.semester end,
   academic_year=case when n=3 then original.academic_year-1 else original.academic_year end,
   course_number=case when n=4 then '415' else original.course_number end where user_id=pg_temp.actor(10);
  perform pg_temp.assert(not private.study_offering_member(pg_temp.actor(10),current_setting('test.study')::uuid),'exact offering mismatch');
  perform pg_temp.run(1,format('select public.study_invite(%L,array[%L::uuid],gen_random_uuid())',current_setting('test.study'),pg_temp.actor(10)),false);
 end loop;
 update public.course_enrollments set section=original.section,semester=original.semester,academic_year=original.academic_year,course_number=original.course_number where user_id=pg_temp.actor(10);
 delete from auth.identities where user_id=pg_temp.actor(10);
 perform pg_temp.run(1,format('select public.study_invite(%L,array[%L::uuid],gen_random_uuid())',current_setting('test.study'),pg_temp.actor(10)),false);
 insert into auth.identities(user_id,provider,identity_data) select id,'google',jsonb_build_object('email',email,'email_verified',true) from auth.users where id=pg_temp.actor(10);
end; $$;
select pg_temp.run(4,format('select public.study_invitation_candidates(null,null,null,null,%L)',current_setting('test.study')),false);
-- Atomic batch failure does not create a group, membership or receipt.
do $$ declare before_count bigint; begin
 select count(*) into before_count from public.study_groups;
 perform pg_temp.run(1,format('select public.study_create(''CSE 416'',''01'',''Ada'',''Lovelace'',''Denied'',array[%L::uuid,%L::uuid],gen_random_uuid())',pg_temp.actor(4),pg_temp.actor(5)),false);
 perform pg_temp.assert(before_count=(select count(*) from public.study_groups),'creation atomic');
 perform pg_temp.run(1,format('select public.study_invite(%L,array[%L::uuid,%L::uuid],gen_random_uuid())',current_setting('test.study'),pg_temp.actor(4),pg_temp.actor(5)),false);
 perform pg_temp.assert(not exists(select 1 from public.study_group_members where group_id=current_setting('test.study')::uuid and user_id=pg_temp.actor(5)),'addition atomic');
end; $$;
set local role authenticated;
select set_config('request.jwt.claim.sub',pg_temp.actor(2)::text,true);
select pg_temp.assert((select x->'members'='[]'::jsonb and x->'tasks'='[]'::jsonb and x->'availability'='[]'::jsonb and x->'owner_id'='null'::jsonb and x->'outgoing_invitations'='[]'::jsonb from jsonb_array_elements(public.my_study_groups()) x where x->>'group_id'=current_setting('test.study')),'pending projection private');
reset role;
-- Issuance authority persists after unfriend; co-member blocks do not veto acceptance.
delete from public.friendships where user_id=pg_temp.actor(1) and friend_id=pg_temp.actor(2);
select pg_temp.run(2,format('select public.block_student(%L)',pg_temp.actor(3)));
select pg_temp.run(2,format('select public.study_respond(%L,%L,true,gen_random_uuid())',current_setting('test.study'),(select invitation_id from public.study_group_members where group_id=current_setting('test.study')::uuid and user_id=pg_temp.actor(2))));


-- Requires both note-color and edit-note migrations; disposable baseline ONLY.
do $$ declare g uuid; author_id uuid; creator_id uuid; note_id uuid; before_row jsonb; before_count bigint; begin
 for g in select id from public.study_groups where id in (current_setting('test.study')::uuid,'c61b70c9-3db6-498b-831f-8f6cbea3964c'::uuid) loop
  select created_by into creator_id from public.study_groups where id=g;
  select user_id into author_id from public.study_group_members where group_id=g and status='accepted' and user_id<>creator_id limit 1;
  if author_id is null then raise exception 'Edit fixture requires accepted author'; end if;
  perform set_config('request.jwt.claim.sub',author_id::text,true);set local role authenticated;
  note_id:=public.add_colored_study_group_task(g,'Original title','Original details','yellow');
  reset role;
  select to_jsonb(t) into before_row from public.study_group_tasks t where id=note_id;
  select count(*) into before_count from public.study_group_tasks where group_id=g;
  perform set_config('request.jwt.claim.sub',author_id::text,true);set local role authenticated;
  perform public.edit_study_group_task(note_id,'  Edited title  ','  Edited details  ','blue');
  reset role;
  perform pg_temp.assert((select title='Edited title' and details='Edited details' and color='blue' and (to_jsonb(t)-'title'-'details'-'color')=(before_row-'title'-'details'-'color') from public.study_group_tasks t where id=note_id),'active note identity, author, date, group and completion preserved');
  perform pg_temp.assert((select count(*)=before_count from public.study_group_tasks where group_id=g),'editing does not create a new note');
  perform set_config('request.jwt.claim.sub',author_id::text,true);set local role authenticated;
  perform public.set_study_group_task_complete(note_id,true);
  perform public.edit_study_group_task(note_id,'Completed edited','Still completed','peach');
  reset role;
  perform pg_temp.assert((select is_complete and color='peach' and title='Completed edited' from public.study_group_tasks where id=note_id),'completed edit preserves completion');
  select to_jsonb(t) into before_row from public.study_group_tasks t where id=note_id;
  perform set_config('request.jwt.claim.sub',author_id::text,true);set local role authenticated;
  begin perform public.edit_study_group_task(note_id,' ','Valid','pink');raise exception 'Blank title allowed';exception when invalid_parameter_value then null;end;
  begin perform public.edit_study_group_task(note_id,repeat('x',161),'Valid','pink');raise exception 'Long title allowed';exception when invalid_parameter_value then null;end;
  begin perform public.edit_study_group_task(note_id,'Valid',repeat('x',1001),'pink');raise exception 'Long details allowed';exception when invalid_parameter_value then null;end;
  begin perform public.edit_study_group_task(note_id,'Valid','Valid','invalid');raise exception 'Invalid color allowed';exception when invalid_parameter_value then null;end;
  begin perform public.edit_study_group_task(note_id,'Valid','Valid',null);raise exception 'Null color allowed';exception when invalid_parameter_value then null;end;
  reset role;
  perform pg_temp.assert((select to_jsonb(t)=before_row from public.study_group_tasks t where id=note_id),'validation failures are atomic');
  perform set_config('request.jwt.claim.sub',creator_id::text,true);set local role authenticated;
  begin perform public.edit_study_group_task(note_id,'Denied','','pink');raise exception 'Creator edited another author note';exception when insufficient_privilege then null;end;
  perform pg_temp.assert(exists(select 1 from jsonb_array_elements(public.my_study_groups()) x,jsonb_array_elements(x->'tasks') t where t->>'id'=note_id::text and t->>'title'='Completed edited' and t->>'color'='peach'),'accepted co-member reads persisted edit');
  reset role;
  -- Ineligible author is denied even while accepted.
  delete from auth.identities where user_id=author_id;
  perform set_config('request.jwt.claim.sub',author_id::text,true);set local role authenticated;
  begin perform public.edit_study_group_task(note_id,'Denied','','pink');raise exception 'Ineligible author edited';exception when insufficient_privilege then null;end;
  reset role;
  insert into auth.identities(user_id,provider,identity_data) select id,'google',jsonb_build_object('email',email,'email_verified',true) from auth.users where id=author_id;
  -- Pending invitee and nonmember are denied.
  perform set_config('request.jwt.claim.sub',pg_temp.actor(3)::text,true);set local role authenticated;
  begin perform public.edit_study_group_task(note_id,'Denied','','pink');raise exception 'Pending invitee edited';exception when insufficient_privilege then null;end;
  reset role;
  perform set_config('request.jwt.claim.sub',pg_temp.actor(11)::text,true);set local role authenticated;
  begin perform public.edit_study_group_task(note_id,'Denied','','pink');raise exception 'Nonmember edited';exception when insufficient_privilege then null;end;
  reset role;
  delete from public.study_group_members where group_id=g and user_id=author_id;
  perform set_config('request.jwt.claim.sub',author_id::text,true);set local role authenticated;
  begin perform public.edit_study_group_task(note_id,'Denied','','pink');raise exception 'Former author edited';exception when insufficient_privilege then null;end;
  reset role;
 end loop;
end; $$;
set local role anon;
do $$ begin begin perform public.edit_study_group_task(gen_random_uuid(),'Denied','','pink');raise exception 'Anonymous edited';exception when insufficient_privilege then null;end;end; $$;
reset role;
rollback;
