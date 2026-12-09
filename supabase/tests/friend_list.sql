-- Disposable synthetic database ONLY after the audited baseline plus Stage 1/2A.
-- Executed only by the isolated local runtime harness; never run on live Supabase.
\set ON_ERROR_STOP on
begin;
create function pg_temp.assert(ok boolean,message text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'ASSERT: %',message; end if; end; $$;
insert into auth.users(id,email,email_confirmed_at)
select ('d1000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid,'privacy'||n||'@stonybrook.edu',now() from generate_series(1,4)n;
insert into auth.identities(user_id,provider,identity_data)
select id,'google',jsonb_build_object('email',email,'email_verified',true) from auth.users where id::text like 'd1000000-%';
update public.profiles set name='Synthetic student',share_year=false,share_interests=false,share_residence_status=false,share_avatar=false,is_private=(id='d1000000-0000-0000-0000-000000000002') where id::text like 'd1000000-%';
insert into public.friendships(user_id,friend_id) values
('d1000000-0000-0000-0000-000000000001','d1000000-0000-0000-0000-000000000002'),
('d1000000-0000-0000-0000-000000000001','d1000000-0000-0000-0000-000000000003');
update public.profiles set avatar_path=id::text||'/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.png' where id='d1000000-0000-0000-0000-000000000002';
-- Current offering fixtures use the audited schema, never old user_courses discovery.
insert into public.course_offerings(id,course_code,course_title,professor_name,section,professor_first_name,professor_last_name,semester,academic_year)
select 'privacy-fixture-cse-310','CSE 310','Synthetic course','Ada Lovelace','01','Ada','Lovelace',semester,academic_year
from private.resolve_current_semester(now());
insert into public.course_enrollments(user_id,course_code,course_number,section,professor_first_name,professor_last_name,semester,academic_year,verification_status,course_offering_id)
select u.id,'CSE','310','01','Ada','Lovelace',t.semester,t.academic_year,
 case when u.id='d1000000-0000-0000-0000-000000000004' then 'pending' else 'verified' end,
 case when u.id='d1000000-0000-0000-0000-000000000004' then null else 'privacy-fixture-cse-310' end
from auth.users u cross join private.resolve_current_semester(now()) t where u.id::text like 'd1000000-%';
update public.profiles set major=case when id='d1000000-0000-0000-0000-000000000004' then 'History' else 'Computer Science' end where id::text like 'd1000000-%';

set local role authenticated;
select set_config('request.jwt.claim.sub','d1000000-0000-0000-0000-000000000001',true);
select pg_temp.assert((select count(*)=2 from public.friend_list()),'both established friends including private friend visible');
select pg_temp.assert((select year is null and interests is null and residence_status is null and not has_shared_avatar from public.friend_list() where student_id='d1000000-0000-0000-0000-000000000002'),'unshared optional fields and avatar hidden');
reset role;
delete from public.course_enrollments where user_id='d1000000-0000-0000-0000-000000000001';
set local role authenticated;
select pg_temp.assert((select count(*)=2 from public.friend_list()),'caller leaving every course preserves friends');
reset role;
delete from public.course_enrollments where user_id::text like 'd1000000-%';
update public.profiles set share_year=true,year='Third year',share_interests=true,interests=array['Music'],share_residence_status=true,residence_status='dormer',share_avatar=true where id='d1000000-0000-0000-0000-000000000002';
set local role authenticated;
select pg_temp.assert((select count(*)=2 from public.friend_list()),'peer leaving every course preserves friends');
select pg_temp.assert((select year='Third year' and interests=array['Music'] and residence_status='dormer' and has_shared_avatar from public.friend_list() where student_id='d1000000-0000-0000-0000-000000000002'),'shared optional fields and avatar flag preserved without exposing path');
select pg_temp.assert((select count(*)=2 from public.friendships),'reads preserve canonical friendships');
select set_config('request.jwt.claim.sub','d1000000-0000-0000-0000-000000000002',true);
select pg_temp.assert((select count(*)=1 and min(student_id::text)='d1000000-0000-0000-0000-000000000001' from public.friend_list()),'friend_id participant sees the other side of canonical pair');
select set_config('request.jwt.claim.sub','d1000000-0000-0000-0000-000000000004',true);
select pg_temp.assert((select count(*)=0 from public.friend_list()),'unrelated caller cannot list other friendships');
reset role;
-- Insert directly in the disposable fixture so visibility is tested even with a retained friendship.
insert into public.student_blocks(blocker_id,blocked_id) values('d1000000-0000-0000-0000-000000000001','d1000000-0000-0000-0000-000000000002');
set local role authenticated;
select set_config('request.jwt.claim.sub','d1000000-0000-0000-0000-000000000001',true);
select pg_temp.assert((select count(*)=1 from public.friend_list()),'outgoing block hides friend');
reset role;
delete from public.student_blocks where blocker_id='d1000000-0000-0000-0000-000000000001';
insert into public.student_blocks(blocker_id,blocked_id) values('d1000000-0000-0000-0000-000000000002','d1000000-0000-0000-0000-000000000001');
set local role authenticated;
select pg_temp.assert((select count(*)=1 from public.friend_list()),'incoming block hides friend');
reset role;
update auth.users set email_confirmed_at=null where id='d1000000-0000-0000-0000-000000000003';
set local role authenticated;
select pg_temp.assert((select count(*)=0 from public.friend_list()),'ineligible peer excluded');
select set_config('request.jwt.claim.sub','d1000000-0000-0000-0000-000000000003',true);
do $$ begin
 begin perform public.friend_list(); raise exception 'ineligible caller accepted'; exception when insufficient_privilege then null; end;
end; $$;
select set_config('request.jwt.claim.sub','',true);
do $$ begin
 begin perform public.friend_list(); raise exception 'missing caller accepted'; exception when insufficient_privilege then null; end;
end; $$;
reset role;
select pg_temp.assert(not has_function_privilege('anon','public.friend_list()','execute'),'anon has no execute grant');
select pg_temp.assert(has_function_privilege('authenticated','public.friend_list()','execute'),'authenticated has execute grant');
set local role anon;
do $$ begin
 begin perform public.friend_list(); raise exception 'anon accepted'; exception when insufficient_privilege then null; end;
end; $$;
rollback;
