// Isolated visual/interaction fixture. No credentials or hosted requests.
import {createRoot} from 'react-dom/client'
import {useState} from 'react'
import AppNavigation,{NavigationHeader} from '../src/AppNavigation'
import AcademicReminderProvider from '../src/AcademicReminderProvider'
import {defaultReminderSettings} from '../src/academicReminders'
import type {ReminderApi} from '../src/academicReminders'
import {UnreadContext} from '../src/messagingUnread'
import type {AppView} from '../src/useAppNavigation'
import Profile from '../src/Profile'
import AcademicPlanner from '../src/AcademicPlanner'
import type {AcademicApi,AcademicItem} from '../src/academicItems'
import type {StudentProfile} from '../src/account'
import '../src/index.css'
import '../src/App.css'

const reminderApi:ReminderApi={refresh:async()=>{},settings:async()=>defaultReminderSettings,list:async()=>({rows:[],unread:0}),read:async()=>{},clear:async()=>{},bound:async()=>0,clearAll:async()=>{},saveSettings:async value=>value}
let items:AcademicItem[]=[]
const academicApi:AcademicApi={load:async()=>items,save:async(value,id=crypto.randomUUID())=>{const item={...value,id};items=[...items.filter(row=>row.id!==id),item];return item},complete:async(id,done)=>{const item={...items.find(row=>row.id===id)!,completed_at:done?new Date().toISOString():null};items=items.map(row=>row.id===id?item:row);return item},remove:async id=>{items=items.filter(row=>row.id!==id)}}
const profile:StudentProfile={id:'self',name:'Alex Student',major:'Computer Science',year:null,interests:['Reading'],residence_status:null,is_private:false,avatar_path:null}
export function Fixture(){
 const [view,setView]=useState<AppView>('dashboard'),[signedOut,setSignedOut]=useState(false)
 return <AcademicReminderProvider api={reminderApi}><UnreadContext.Provider value={{counts:{thread:3},markRead:()=>{}}}>
 <NavigationHeader><div className="header-navigation"><AppNavigation view={view} onNavigate={setView} onSignOut={()=>setSignedOut(true)} checkItem={async()=>true} onViewItem={()=>setView('academic')}/></div></NavigationHeader>
 <main id="main">{signedOut?<p role="status">Signed out in local fixture</p>:view==='dashboard'?<><section className="welcome"><h1>Your campus, connected.</h1><p>Local fixture for shared typography and surfaces.</p></section><div className="dashboard"><Profile profile={profile} onSave={async()=>{}}/><section className="panel" style={{padding:24}}><h2>My courses</h2><p>CSE 416 · Software engineering</p><button className="primary" onClick={()=>setView('academic')}>View coursework</button></section></div></>:view==='academic'?<AcademicPlanner api={academicApi} courses={[{id:'course',databaseId:'10000000-0000-0000-0000-000000000021',code:'CSE 416',verificationStatus:'verified'}]} onAddCourses={()=>setView('dashboard')}/>:<section className="panel" style={{marginTop:24,padding:24}}><h1>{view}</h1><p>Navigation destination fixture. Full feature checks use the existing dedicated fixtures.</p></section>}</main>
 </UnreadContext.Provider></AcademicReminderProvider>
}
createRoot(document.getElementById('root')!).render(<Fixture/> )
