import './academicDialogSupport'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import ClassmateProfile from '../src/PeerProfileDialog'
import CourseBrowser from '../src/CourseBrowser'
import { parsePeer, peerApi } from '../src/classmateProfile'
import type { PeerApi, ClassmateProfile as Peer } from '../src/classmateProfile'
import type { SupabaseClient } from '@supabase/supabase-js'
import { useState } from 'react'
import FriendProfileDialog from '../src/FriendProfileDialog'
import type { FriendApi } from '../src/friendshipApi'

const peer: Peer={student_id:'b',name:'Real Peer',major:null,has_shared_avatar:false}

test('friend profile loading uses a skeleton, null is unavailable, and switching masks former students',async()=>{
 const pending=deferred<Peer|null>(),service={profile:vi.fn().mockReturnValueOnce(pending.promise).mockResolvedValueOnce(null),picture:vi.fn()} as unknown as FriendApi
 const {rerender,container}=render(<FriendProfileDialog api={service} student="b" onClose={vi.fn()}/>);expect(container.querySelector('.profile-loading-space')).not.toBeNull()
 rerender(<FriendProfileDialog api={service} student="c" onClose={vi.fn()}/>);await screen.findByText('Profile unavailable.');expect(container.querySelector('.profile-skeleton')).toBeNull()
 await act(async()=>pending.resolve({...peer,name:'Former authorized student'}));expect(screen.queryByText('Former authorized student')).not.toBeInTheDocument();expect(service.picture).not.toHaveBeenCalled()
})

test('a replaced profile API masks prior details before its new authorization response',async()=>{
 const service=api(),next=api();vi.mocked(next.detail).mockReturnValue(new Promise(()=>{}))
 const {rerender}=render(<ClassmateProfile api={service} course="CSE 310" section="01" professorFirstName="Ada" professorLastName="Lovelace" student="b" onClose={vi.fn()}/>);await screen.findByText('Real Peer')
 rerender(<ClassmateProfile api={next} course="CSE 310" section="01" professorFirstName="Ada" professorLastName="Lovelace" student="b" onClose={vi.fn()}/>);expect(screen.queryByText('Real Peer')).not.toBeInTheDocument();expect(screen.getByLabelText('Loading student profile')).toBeInTheDocument()
})

test('friend profile API denial cannot restore an older successful profile with the same student key',async()=>{
 const first={profile:vi.fn(async()=>({...peer,name:'Old authorized name'})),picture:vi.fn()} as unknown as FriendApi
 const next={profile:vi.fn().mockRejectedValue(Error('Denied')),picture:vi.fn()} as unknown as FriendApi
 const {rerender}=render(<FriendProfileDialog api={first} student="b" onClose={vi.fn()}/>);await screen.findByText('Old authorized name')
 rerender(<FriendProfileDialog api={next} student="b" onClose={vi.fn()}/>);await screen.findByRole('alert');expect(screen.queryByText('Old authorized name')).not.toBeInTheDocument();expect(next.picture).not.toHaveBeenCalled()
})
function deferred<T>(){let resolve!:(value:T)=>void;let reject!:(error:Error)=>void;const promise=new Promise<T>((yes,no)=>{resolve=yes;reject=no});return {promise,resolve,reject}}
function api():PeerApi{return {detail:vi.fn().mockResolvedValue(peer),picture:vi.fn().mockRejectedValue(new Error('offline'))}}
test('strict detail parsing allowlists fields and rejects invalid values and mismatched identities',()=>{
 expect(parsePeer({...peer,email:'private',avatar_path:'private',year:null,interests:[],residence_status:'commuter'},'b')).toEqual({...peer,year:null,interests:[],residence_status:'commuter'})
 for(const row of [{...peer,student_id:'c'},{...peer,year:'invalid'},{...peer,interests:['x',null]},{...peer,residence_status:'address'},{...peer,has_shared_avatar:'yes'},null])expect(()=>parsePeer(row,'b')).toThrow()
})
test('adapter derives caller from session, separates unavailable and errors and passes abort signal',async()=>{
 const response={data:peer,error:null} as {data:unknown,error:null|{code:string}}
 const abortSignal=vi.fn(async()=>response),rpc=vi.fn(()=>({abortSignal}))
 const adapter=peerApi({rpc} as unknown as SupabaseClient),signal=new AbortController().signal
 expect(await adapter.detail('CSE310','01','Ada','Lovelace','b',signal)).toEqual(peer)
 expect(rpc).toHaveBeenCalledWith('get_classmate_profile_by_professor',{p_course_code:'CSE310',p_section:'01',p_professor_first_name:'Ada',p_professor_last_name:'Lovelace',p_student_id:'b'});expect(abortSignal).toHaveBeenCalledWith(signal)
 response.data=null;expect(await adapter.detail('CSE310','01','Ada','Lovelace','b',signal)).toBeNull()
 response.error={code:'42501'};expect(await adapter.detail('CSE310','01','Ada','Lovelace','b',signal)).toBeNull()
 response.error={code:'network'};await expect(adapter.detail('CSE310','01','Ada','Lovelace','b',signal)).rejects.toThrow('retry')
})
function Flow({service}:{service:PeerApi}){
 const [selected,setSelected]=useState('cse-310'),[target,setTarget]=useState<string|null>(null)
 return <><CourseBrowser enrolledCourses={[{id:'cse-310',code:'CSE 310',section:'01',professorFirstName:'Ada',professorLastName:'Lovelace',verificationStatus:'verified'}]} selectedId={selected} onSelect={setSelected} onAddClasses={vi.fn()} onRetry={vi.fn()} onViewProfile={setTarget} roster={{status:'success',classmates:[peer]}}/>{target&&<ClassmateProfile api={service} course="CSE 310" section="01" professorFirstName="Ada" professorLastName="Lovelace" student={target} onClose={()=>setTarget(null)}/>}</>
}
test('class roster opens read-only profile and closes with focus restored and fresh lookup on reopening',async()=>{
 const service=api(),user=userEvent.setup();render(<Flow service={service}/> )
 const button=screen.getByRole('button',{name:'View profile of Real Peer'});button.focus();await user.keyboard('{Enter}')
 const dialog=screen.getByRole('dialog');expect(dialog).toHaveAttribute('open')
 await waitFor(()=>expect(screen.getAllByText('Major not added')).toHaveLength(2))
 expect(screen.queryByText('Year of study')).not.toBeInTheDocument();expect(screen.queryByText('Interests')).not.toBeInTheDocument();expect(screen.queryByRole('button',{name:/message|edit profile/i})).not.toBeInTheDocument()
 screen.getByRole('button',{name:'Close profile'}).focus();await user.tab();expect(screen.getByRole('button',{name:'Close profile'})).toHaveFocus()
 fireEvent(dialog,new Event('cancel',{bubbles:true,cancelable:true}))
 expect(button).toHaveFocus();expect(screen.queryByRole('dialog')).not.toBeInTheDocument();expect(screen.getByRole('button',{name:/CSE 310/})).toHaveAttribute('aria-pressed','true')
 vi.mocked(service.detail).mockResolvedValue({...peer,name:'New Name'})
 await user.click(button);await screen.findByRole('heading',{name:'New Name'});expect(service.detail).toHaveBeenCalledTimes(2);expect(service.detail).toHaveBeenLastCalledWith('CSE 310','01','Ada','Lovelace','b',expect.any(AbortSignal))
})
test('shared empty fields, picture-only failure, transient retry and unavailable states',async()=>{
 const service=api();vi.mocked(service.detail).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({...peer,year:null,residence_status:null,interests:[],has_shared_avatar:true}).mockResolvedValueOnce(null)
 const {unmount}=render(<ClassmateProfile api={service} course="CSE 310" section="01" professorFirstName="Ada" professorLastName="Lovelace" student="b" onClose={vi.fn()}/> )
 await screen.findByRole('alert');fireEvent.click(screen.getByRole('button',{name:'Retry profile'}))
 await screen.findByText('Interests');expect(screen.getAllByText('Not added')).toHaveLength(2);expect(screen.getByText('No interests added yet.')).toBeInTheDocument()
 await waitFor(()=>expect(service.picture).toHaveBeenCalledOnce());expect(screen.getByRole('heading',{name:'Real Peer'})).toBeInTheDocument();expect(screen.queryByRole('img')).not.toBeInTheDocument()
 unmount();render(<ClassmateProfile api={service} course="CSE 310" section="01" professorFirstName="Ada" professorLastName="Lovelace" student="b" onClose={vi.fn()}/> );await screen.findByText('Profile unavailable.')
})
test('unmount aborts late details and picture URLs are released',async()=>{
 const pending=deferred<Peer|null>(),latePicture=deferred<Blob>(),service=api();vi.mocked(service.detail).mockReturnValueOnce(pending.promise).mockResolvedValue({...peer,has_shared_avatar:true});vi.mocked(service.picture).mockReturnValue(latePicture.promise)
 const create=vi.fn(()=> 'blob:peer'),revoke=vi.fn();vi.stubGlobal('URL',Object.assign(URL,{createObjectURL:create,revokeObjectURL:revoke}))
 const first=render(<ClassmateProfile api={service} course="CSE 310" section="01" professorFirstName="Ada" professorLastName="Lovelace" student="b" onClose={vi.fn()}/> );first.unmount();await act(async()=>pending.resolve({...peer,has_shared_avatar:true}));expect(service.picture).not.toHaveBeenCalled();expect(vi.mocked(service.detail).mock.calls[0][5].aborted).toBe(true)
 const second=render(<ClassmateProfile api={service} course="CSE 310" section="01" professorFirstName="Ada" professorLastName="Lovelace" student="b" onClose={vi.fn()}/> );await waitFor(()=>expect(service.picture).toHaveBeenCalledOnce());await act(async()=>latePicture.resolve(new Blob(['png'],{type:'image/png'})));expect(screen.getByRole('img')).toHaveAttribute('src','blob:peer');second.unmount();expect(revoke).toHaveBeenCalledWith('blob:peer')
})

test('changing peer/course masks existing data synchronously and ignores a late picture',async()=>{
 const service=api(),pendingPicture=deferred<Blob>(),create=vi.fn(()=> 'blob:late')
 vi.stubGlobal('URL',Object.assign(URL,{createObjectURL:create,revokeObjectURL:vi.fn()}))
 vi.mocked(service.detail).mockResolvedValueOnce({...peer,interests:['Private old interest'],has_shared_avatar:true}).mockReturnValueOnce(new Promise(()=>{}))
 vi.mocked(service.picture).mockReturnValueOnce(pendingPicture.promise)
 const {rerender}=render(<ClassmateProfile api={service} course="CSE 310" section="01" professorFirstName="Ada" professorLastName="Lovelace" student="b" onClose={vi.fn()}/> );await screen.findByText('Private old interest')
 rerender(<ClassmateProfile api={service} course="AMS 210" section="02" professorFirstName="Grace" professorLastName="Hopper" student="c" onClose={vi.fn()}/> )
 expect(screen.queryByText('Private old interest')).not.toBeInTheDocument();expect(screen.getByLabelText('Loading student profile')).toBeInTheDocument()
 await act(async()=>pendingPicture.resolve(new Blob(['late'])));expect(create).not.toHaveBeenCalled()
})

test.each(['classmate','friend'])('%s profile uses a compact identity header, plain interests and confirmed privacy menu actions',async(kind)=>{
 const mutate=vi.fn(async()=>true),close=vi.fn(),privacy={blocks:[],outgoing:new Set<string>(),loading:false,error:'',busy:new Set<string>(),refresh:vi.fn(async()=>{}),mutate}
 const detail={...peer,major:'Computer Science',interests:['Baking','Movies']}
 render(kind==='classmate'?<ClassmateProfile api={{detail:vi.fn(async()=>detail),picture:vi.fn()}} course="CSE 416" section="01" professorFirstName="Shuai" professorLastName="Mu" student="b" privacy={privacy} onClose={close}/>:<FriendProfileDialog api={{profile:vi.fn(async()=>detail),picture:vi.fn()} as unknown as FriendApi} student="b" privacy={privacy} onClose={close}/>);
 await screen.findByText('Real Peer');expect(document.querySelector('.student-profile-header')).toHaveTextContent('Computer Science');expect(screen.getByText('Baking \u00b7 Movies')).toHaveClass('student-profile-interests');expect(document.querySelector('.tags')).toBeNull();expect(screen.queryByRole('button',{name:'Block Real Peer'})).not.toBeInTheDocument()
 fireEvent.keyDown(screen.getByRole('button',{name:'Profile actions for Real Peer'}),{key:'ArrowDown'});const action=screen.getByRole('menuitem',{name:'Block Real Peer'});expect(action).toHaveFocus();fireEvent.click(action);expect(mutate).not.toHaveBeenCalled();fireEvent.click(screen.getByRole('button',{name:'Confirm block'}));await waitFor(()=>expect(mutate).toHaveBeenCalledWith('b',true));await waitFor(()=>expect(close).toHaveBeenCalled())
})
