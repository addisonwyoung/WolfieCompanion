// Synthetic API data only. Real navigation, notification, profile and study UI.
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import AppNavigation, { NavigationHeader } from '../src/AppNavigation'
import type { AppView } from '../src/useAppNavigation'
import { MessagingNotifications } from '../src/MessagingNotifications'
import { useMessageNotifications } from '../src/messagingUnread'
import AcademicReminderProvider from '../src/AcademicReminderProvider'
import { defaultReminderSettings } from '../src/academicReminders'
import type { ReminderApi, AcademicReminder } from '../src/academicReminders'
import ClassmateProfile from '../src/PeerProfileDialog'
import FriendProfileDialog from '../src/FriendProfileDialog'
import type { FriendApi } from '../src/friendshipApi'
import type { MessagingApi } from '../src/messaging'
import type { PeerApi, ClassmateProfile as Peer } from '../src/classmateProfile'
import StudyGroups from '../src/StudyGroups'
import type { StudyGroupApi, StudyGroup } from '../src/studyGroupApi'
import '../src/index.css'
import '../src/App.css'

const uid=(n:number)=>`c3000000-0000-0000-0000-${String(n).padStart(12,'0')}`
const direct=`direct:${uid(1)}`,group=`group:${uid(2)}`
let counts:Record<string,number>={[direct]:2,[group]:1},rows:AcademicReminder[]=[],groups:StudyGroup[]=[]
const controls={finishProfile:()=>{},createCalls:0,readCalls:[] as string[],failCreate:true,releaseCreate:()=>{},holdCreate:false,arrive:()=>{rows=[{id:uid(3),item_id:uid(4),title:'Review session',course_code:'CSE 416',item_type:'exam',offset_key:'three_hours',due_at:'2026-11-30T14:00:00Z',delivered_at:'2026-11-30T14:00:00Z',read_at:null,deadline_date:'2026-11-30',deadline_time:'12:00'}]}}
Object.assign(window,{phase3Fixture:controls})
const reminders:ReminderApi={refresh:async()=>{},settings:async()=>defaultReminderSettings,list:async()=>({rows,unread:rows.filter(row=>!row.read_at).length}),read:async id=>{rows=rows.map(row=>row.id===id?{...row,read_at:new Date().toISOString()}:row)},clear:async id=>{rows=rows.filter(row=>row.id!==id)},bound:async()=>0,clearAll:async()=>{rows=[]},saveSettings:async value=>value}
const unread={load:async()=>({...counts}),read:async(id:string)=>{controls.readCalls.push(id);delete counts[id]}}
const peers:PeerApi={detail:async(_course,_section,_first,_last,student)=>new Promise<Peer>(resolve=>{controls.finishProfile=()=>resolve({student_id:student,name:student==='ada'?'Ada Student':'Grace Student',major:'Computer Science',year:'Fourth year',residence_status:'commuter',interests:['Baking','Movies','Reading'],has_shared_avatar:false})}),picture:async()=>{throw Error('No authorized picture')}}
const friendProfiles={profile:(student:string)=>peers.detail('CSE 416','03','Shuai','Mu',student,new AbortController().signal),picture:async()=>{throw Error('No authorized picture')}} as unknown as FriendApi
const profileMessaging={contact:async()=>({student_id:'grace',name:'Grace Student',conversation_id:null,can_send:true,reason:null})} as unknown as MessagingApi
const profilePrivacy={blocks:[],outgoing:new Set<string>(),loading:false,error:'',busy:new Set<string>(),refresh:async()=>{},mutate:async()=>true}
const studies:StudyGroupApi={list:async()=>structuredClone(groups),candidates:async(_offering,_group,search='')=>Array.from({length:12},(_,n)=>({student_id:uid(100+n),name:n===0?'Private friend (eligible) with a long name':`Classmate ${n}`,major:n%2?'Computer Science':'Applied Mathematics'})).filter(row=>row.name.toLowerCase().includes(search.toLowerCase())),create:async(input)=>{controls.createCalls++;if(controls.holdCreate)await new Promise<void>(resolve=>{controls.releaseCreate=resolve});if(controls.failCreate){controls.failCreate=false;throw Error('Response lost. Retry the same change.')}const id=uid(500);groups=[{group_id:id,name:input.name,course_code:input.courseCode,course_section:input.section,owner_id:'self',created_at:new Date().toISOString(),my_status:'accepted',can_invite:true,pending_count:input.invitees.length,invitation_id:null,expires_at:null,invitation_state:null,inviter:null,outgoing_invitations:[],professor_first_name:'Shuai',professor_last_name:'Mu',semester:null,academic_year:null,members:[{user_id:'self',name:'You',status:'accepted',role:'owner',study_role:null}],availability:[],tasks:[]}];return id},invite:async()=>{},respond:async()=>{},leave:async()=>{},saveAvailability:async()=>{},setMemberRole:async()=>{},addTask:async()=>uid(900),setTaskComplete:async()=>{},deleteTask:async()=>{}}
function Content({account,signOut}:{account:string;signOut:()=>void}){
 const [view,setView]=useState<AppView>('dashboard'),[student,setStudent]=useState<string|null>(null),[friend,setFriend]=useState(false)
 const {markRead}=useMessageNotifications()
 return <><NavigationHeader><div className="header-navigation"><AppNavigation view={view} onNavigate={setView} onSignOut={()=>{counts={};signOut()}} checkItem={async()=>true} onViewItem={()=>setView('academic')}/></div></NavigationHeader><main id="main"><h1>Phase 3 local review</h1><p>Synthetic data — no hosted services. Account {account}</p><div className="form-actions"><button onClick={()=>{setFriend(false);setStudent('ada')}}>View Ada</button><button onClick={()=>{setFriend(false);setStudent('grace')}}>View Grace</button><button onClick={()=>{setFriend(true);setStudent('grace')}}>View friend</button><button onClick={()=>markRead(direct,1)}>Read direct</button><button onClick={()=>markRead(group,1)}>Read group</button></div><StudyGroups key={account} userId={account} api={studies} classmatesApi={async()=>[]} courses={[{id:'course',databaseId:uid(600),code:'CSE 416',section:'03',professorFirstName:'Shuai',professorLastName:'Mu',verificationStatus:'verified'},{id:'310',databaseId:uid(601),code:'CSE 310',section:'01',professorFirstName:'Aruna',professorLastName:'Balasubramanian',verificationStatus:'verified'},{id:'361',databaseId:uid(602),code:'CSE 361',section:'01',professorFirstName:'Nick',professorLastName:'Nikiforakis',verificationStatus:'verified'},{id:'507',databaseId:uid(603),code:'MBA 507',section:'01',professorFirstName:'Gary',professorLastName:'Sherman',verificationStatus:'verified'}]} onGoToCourses={()=>setView('dashboard')}/>{student&&friend&&<FriendProfileDialog api={friendProfiles} student={student} privacy={profilePrivacy} messaging={profileMessaging} onMessage={()=>{}} onClose={()=>setStudent(null)}/>}
{student&&!friend&&<ClassmateProfile privacy={profilePrivacy} messaging={profileMessaging} onMessage={()=>{}} student={student} course="CSE 416" section="03" professorFirstName="Shuai" professorLastName="Mu" api={peers} onClose={()=>setStudent(null)}/>}</main></>
}
export function Fixture(){const [account,setAccount]=useState('self');return <AcademicReminderProvider key={account} api={reminders}><MessagingNotifications userId={account} api={unread}><Content account={account} signOut={()=>setAccount('other')}/></MessagingNotifications></AcademicReminderProvider>}
createRoot(document.getElementById('root')!).render(<Fixture/>)
