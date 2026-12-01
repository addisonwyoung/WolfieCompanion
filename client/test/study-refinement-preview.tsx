// Synthetic browser fixture only; no network data or real students.
import {createRoot} from 'react-dom/client'
import StudyGroups from '../src/StudyGroups'
import {NavigationHeader} from '../src/AppNavigation'
import type {StudyGroup,StudyGroupApi} from '../src/studyGroupApi'
import '../src/index.css'
import '../src/App.css'
  const groups: StudyGroup[] = ['Campus collaboration team with a longer name', 'Biology review'].map((name, index) => ({
    group_id: name, course_code: 'CSE 416', course_section: '01', name, owner_id: 'self', created_at: '2026-11-02T12:00:00Z', my_status: 'accepted',can_invite:false,pending_count:0,invitation_id:null,expires_at:null,invitation_state:null,inviter:null,outgoing_invitations:[],professor_first_name:null,professor_last_name:null,semester:null,academic_year:null,
    members: [
      { user_id: 'self', name: 'You', status: 'accepted', role: 'owner', study_role: null },
      { user_id: 'peer', name: 'Peer', status: 'accepted', role: 'member', study_role: null },
    ],
    availability: [
      { user_id: 'self', day: index ? 'Tuesday' : 'Monday', start_minute: 600, end_minute: 720 },
      { user_id: 'peer', day: 'Wednesday', start_minute: 780, end_minute: 840 },
    ], tasks: [{id:'note-1',title:'Prepare our shared notes',details:'Read the chapter and compare examples. '+ 'Long detail '.repeat(30),is_complete:false,created_by:'self',created_by_name:'Alex',created_at:'2026-11-02T12:00:00Z'}],
  }))

groups[0].professor_first_name='shuai';groups[0].professor_last_name='mu'
const scenario=new URLSearchParams(location.search).get('state')
if(scenario==='single'||scenario==='multiple'||scenario==='colors'){
 groups[0].availability=['self','peer'].flatMap(user_id=>[{user_id,day:'Monday' as const,start_minute:600,end_minute:720},...(scenario==='multiple'?[{user_id,day:'Wednesday' as const,start_minute:780,end_minute:900}]:[])])
}
if(scenario==='waiting')groups[0].availability=groups[0].availability.filter(window=>window.user_id==='self')
if(scenario==='colors')groups[0].tasks=(['yellow','pink','blue','green','lavender','peach'] as const).map((color,index)=>({...groups[0].tasks[0],id:`color-${color}`,title:`${color[0].toUpperCase()+color.slice(1)} study note`,details:`An idea for our next study session. Note ${index+1}.`,color}))
if(scenario==='completed')groups[0].tasks=(['yellow','pink','blue','green','lavender','peach'] as const).map(color=>({...groups[0].tasks[0],id:`completed-${color}`,title:`${color} completed note`,color,is_complete:true}))
groups[0].can_invite=true

const api:StudyGroupApi={list:async()=>structuredClone(groups),candidates:async()=>[{student_id:'new-peer',name:'Alex Student',major:'Biology'}],create:async()=>groups[0].group_id,invite:async()=>{},respond:async()=>{},leave:async()=>{},saveAvailability:async()=>{},setMemberRole:async()=>{},addTask:async(_id,title,details,color='yellow')=>{const id=crypto.randomUUID();groups[0].tasks.push({id,title,details,color,is_complete:false,created_by:'self',created_by_name:'You',created_at:new Date().toISOString()});return id},updateTask:async(id,title,details,color)=>{const task=groups[0].tasks.find(task=>task.id===id)!;if(task.created_by!=='self')throw Error('Only the author can edit');Object.assign(task,{title,details,color})},setTaskColor:async(id,color)=>{groups[0].tasks.find(task=>task.id===id)!.color=color},setTaskComplete:async(id,value)=>{groups[0].tasks.find(task=>task.id===id)!.is_complete=value},deleteTask:async(id)=>{groups[0].tasks=groups[0].tasks.filter(task=>task.id!==id)}}
const landing=new URLSearchParams(location.search).get('landing')
if(landing){groups[0].pending_count=1;if(landing==='many'){const base=structuredClone(groups[0]);for(let n=0;n<10;n++)groups.push({...structuredClone(base),group_id:`group-${n}`,name:`Campus study group ${n+3}`,pending_count:0})}if(landing==='empty')groups.splice(0)}
createRoot(document.getElementById('root')!).render(<><NavigationHeader/><main><StudyGroups userId="self" courses={[{id:'course',code:'CSE 416',section:'01',verificationStatus:'verified'}]} api={api} classmatesApi={async()=>[]} onGoToCourses={()=>{}}/></main><footer><span>Wolfie Companion</span><span>A small step toward a more connected campus.</span></footer></>)
