// Real presentation components, synthetic local storage and APIs only. No hosted services.
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import Profile from '../src/Profile'
import CourseBrowser from '../src/CourseBrowser'
import Connections from '../src/Connections'
import DashboardHero from '../src/DashboardArtwork'
import DashboardWelcome from '../src/DashboardWelcome'
import type { AcademicApi } from '../src/academicItems'
import { campusDate } from '../src/academicCalendarDates'
import Friends from '../src/Friends'
import FriendRequests from '../src/FriendRequests'
import { BlockedStudentsSection } from '../src/StudentPrivacyControls'
import { useStudentPrivacy } from '../src/useStudentPrivacy'
import AppNavigation, { NavigationHeader } from '../src/AppNavigation'
import AcademicReminderProvider from '../src/AcademicReminderProvider'
import { defaultReminderSettings } from '../src/academicReminders'
import type { ReminderApi } from '../src/academicReminders'
import type { StudentProfile } from '../src/account'
import type { Course } from '../src/sampleData'
import type { FriendApi } from '../src/friendshipApi'
import type { StudentPrivacyApi } from '../src/studentPrivacy'
import '../src/index.css'
import '../src/App.css'
import '../src/Dashboard.css'

const initial: StudentProfile = { id:'self',name:'Mina Jaromy',major:'Computer Science',year:'Fourth year',residence_status:'commuter',interests:['Baking','Crafting','Movies','Video Games','Reading'],is_private:false,avatar_path:null,share_interests:true,share_year:true }
const courses: Course[] = [['CSE 310','01','Aruna','Balasubramanian'],['CSE 361','01','Nick','Nikiforakis'],['CSE 416','03','shuai','mu'],['MBA 507','01','Gary','Sherman']].map(([code,section,professorFirstName,professorLastName],i)=>({id:String(i),enrollmentId:String(i),code,section,professorFirstName,professorLastName,verificationStatus:'verified'}))
const peer = { student_id:'peer',name:'Addison Young',major:'Computer Science',has_shared_avatar:false }
const reminders: ReminderApi = { refresh:async()=>{},settings:async()=>defaultReminderSettings,list:async()=>({rows:[],unread:0}),read:async()=>{},clear:async()=>{},bound:async()=>0,clearAll:async()=>{},saveSettings:async value=>value }
const privacyApi: StudentPrivacyApi = { blocks:async()=>{fixture.blockCalls++;if(fixture.holdBlocks)await new Promise<void>(resolve=>{fixture.releaseBlocks=resolve});return []},block:async()=>{},unblock:async()=>{},warnings:async()=>[],dismiss:async()=>{},groupPicture:async()=>new Blob() }
const friendApi: FriendApi = { directory:async()=>[{...peer,relationship:'none'}],friends:async()=>[peer],profile:async()=>peer,picture:async()=>{throw Error('No authorized picture')},inbox:async()=>[],relationships:async()=>[],send:async()=>'',sendToStudent:async()=>'',respond:async()=>{},unfriend:async()=>{} }
const fixture = { welcomeEmpty:false, holdWelcome:new URLSearchParams(location.search).has("holdWelcome"), releaseWelcome:()=>{}, failSave:false, holdSave:false, saves:0, release:()=>{}, blockCalls:0, holdBlocks:false, releaseBlocks:()=>{} }
Object.assign(window,{dashboardFixture:fixture})
const welcomeApi={load:async()=>{if(fixture.holdWelcome)await new Promise<void>(resolve=>{fixture.releaseWelcome=resolve});return fixture.welcomeEmpty?[]:[{id:'welcome-item',title:'Milestone 6',user_course_id:'welcome-course',due_date:campusDate(new Date(Date.now()+86400000)),due_time:'14:00',completed_at:null,type:'assignment',notes:null,location:null}]} } as unknown as AcademicApi
export function Fixture() {
 const [profile,setProfile] = useState<StudentProfile>(()=>JSON.parse(localStorage.getItem('dashboard-profile')??'null')??initial)
 const [enrolled,setEnrolled] = useState(courses),[selected,setSelected] = useState<string|null>('0'),[friend,setFriend] = useState(true),[request,setRequest] = useState(true)
 const privacy = useStudentPrivacy(privacyApi,'self')
 return <AcademicReminderProvider api={reminders}><NavigationHeader><div className="header-navigation"><AppNavigation view="dashboard" onNavigate={()=>{}} onSignOut={()=>{}} checkItem={async()=>false} onViewItem={()=>{}}/></div></NavigationHeader><main id="main">{new URLSearchParams(location.search).has('welcome')?<DashboardWelcome userId="self" name={profile.name} api={welcomeApi} courses={[{databaseId:'welcome-course',code:'CSE 416'}]} onViewCoursework={()=>{}}/>:<DashboardHero/>}<div className="dashboard"><div className="profile-column">
 <Profile profile={profile} onSave={async (value,picture)=>{fixture.saves++;if(fixture.holdSave)await new Promise<void>(resolve=>{fixture.release=resolve});if(fixture.failSave){fixture.failSave=false;throw Error('Offline. Please retry.')}const next={...value,avatar_path:picture?.remove?null:value.avatar_path};setProfile(next);localStorage.setItem('dashboard-profile',JSON.stringify(next))}}/>
 <Connections><Friends friends={{status:'success',data:friend?[peer]:[]}} busyIds={new Set()} onRetry={()=>{}} onViewProfile={()=>{}} onUnfriend={()=>setFriend(false)} api={friendApi} onOpenRequests={()=>document.querySelector<HTMLButtonElement>('[aria-label="Friend requests"] .friend-requests-trigger')?.click()}/><FriendRequests incoming={request?[{request_id:'r',sender_id:'other',sender_name:'Jordan Student',sender_major:'Biology',created_at:'2026-11-30T12:00:00Z'}]:[]} loading={false} error={false} busyIds={new Set()} onRespond={()=>setRequest(false)} onViewProfile={()=>{}} onRetry={()=>{}}/><BlockedStudentsSection privacy={privacy}/></Connections>
 </div><CourseBrowser enrolledCourses={enrolled} selectedId={selected} onSelect={setSelected} onAddClasses={async rows=>setEnrolled(previous=>[...previous,...rows.map(row=>({id:crypto.randomUUID(),code:row.code,section:row.section,professorFirstName:row.professor_first_name,professorLastName:row.professor_last_name,verificationStatus:'pending'}))])} onEditCourse={async (id,row)=>{const next={id,enrollmentId:id,code:row.code,section:row.section,professorFirstName:row.professor_first_name,professorLastName:row.professor_last_name,verificationStatus:'verified'};setEnrolled(previous=>previous.map(course=>course.id===id?next:course));return next}} onRemoveCourse={async id=>setEnrolled(previous=>previous.filter(course=>course.id!==id))} professorCatalog={{status:'success',professors:[],retry:()=>{}}} roster={{status:'success',classmates:[peer]}} onRetry={()=>{}} onViewProfile={()=>{}} profile={profile} relationshipById={new Map([['karen',{student_id:'karen',relationship:'outgoing_pending',request_id:'kr'}],['harvey',{student_id:'harvey',relationship:'outgoing_pending',request_id:'hr'}]])} recommendations={{status:'success',candidates:[{...peer,student_id:'karen',name:'Karen Elshemy',year:'Fourth year',residence_status:null,interests:['Movies','Video Games'],shared_courses:['CSE 416']},{...peer,student_id:'harvey',name:'Harvey Cao',year:null,residence_status:null,interests:['Baking','Crafting'],shared_courses:['CSE 416']}]}}/>
 </div></main><footer><span>Wolfie Companion</span><span>Local fixture — synthetic data</span></footer></AcademicReminderProvider>
}
createRoot(document.getElementById('root')!).render(<Fixture/>)
