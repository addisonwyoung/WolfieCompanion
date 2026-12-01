import { useEffect, useRef, useState } from 'react'
import type { GroupAdditionPermission, GroupApi, GroupCandidate, GroupDetail } from './groupMessaging'
import { groupName } from './groupMessaging'
import GroupSetupDialog from './GroupSetupDialog'
import SetupSelector from './SetupSelector'
import StudentInitials from './StudentInitials'
interface Props {api:GroupApi;group?:GroupDetail;onClose:()=>void;onDone:(detail:GroupDetail)=>void}
type Attempt={id:string;name:string;members:string[];permission:GroupAdditionPermission;status:'pending'|'failed'}
export default function GroupPicker({api,group,onClose,onDone}:Props){
 const [permission,setPermission]=useState<GroupAdditionPermission>('all_members'),[name,setName]=useState(''),[search,setSearch]=useState(''),[rows,setRows]=useState<GroupCandidate[]>([]),[selected,setSelected]=useState<Map<string,string>>(new Map()),[error,setError]=useState(''),[loading,setLoading]=useState(true),[more,setMore]=useState(false),[paging,setPaging]=useState(false),[retry,setRetry]=useState(0),[attempt,setAttempt]=useState<Attempt|null>(null)
 const [snapshot,setSnapshot]=useState<{api:GroupApi;groupId:string|undefined;query:string}|null>(null)
 const alive=useRef(false),request=useRef<Attempt|null>(null),pageBusy=useRef(false),generation=useRef(0),pageController=useRef<AbortController|null>(null)
 const minimum=group?1:2,capacity=50-(group?.members.length??1)
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;pageController.current?.abort()}},[])
 useEffect(()=>{
  const controller=new AbortController(),run=++generation.current
  pageController.current?.abort()
  const load=()=>void api.candidates(search,controller.signal,undefined,group?.group_id).then(data=>{if(!controller.signal.aborted&&run===generation.current){setRows(data);setSnapshot({api,groupId:group?.group_id,query:search});setMore(data.length===50);setLoading(false);setError('')}},error=>{if(!controller.signal.aborted&&run===generation.current){setRows([]);setSnapshot({api,groupId:group?.group_id,query:search});setMore(false);setLoading(false);setError(error instanceof Error?error.message:'Unable to load students.')}})
  const timer=search?setTimeout(load,300):undefined
  if(!search)load()
  return()=>{clearTimeout(timer);controller.abort()}
 },[api,search,retry,group?.group_id])
 const sameScope=snapshot?.api===api&&snapshot?.groupId===group?.group_id
 const refreshing=!sameScope||snapshot?.query!==search
 const busySearch=loading||refreshing
 const visibleRows=sameScope?rows.filter(row=>row.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())):[]
 const confirmedEmpty=sameScope&&!rows.length&&!error&&search.trim().toLocaleLowerCase().startsWith(snapshot!.query.trim().toLocaleLowerCase())
 async function loadMore(){if(pageBusy.current||!rows.length)return;pageBusy.current=true;setPaging(true);const controller=new AbortController(),run=generation.current;pageController.current=controller;try{const data=await api.candidates(search,controller.signal,rows.at(-1),group?.group_id);if(alive.current&&!controller.signal.aborted&&run===generation.current){setRows(old=>[...new Map([...old,...data].map(row=>[row.student_id,row])).values()]);setMore(data.length===50);setError('')}}catch(error){if(alive.current&&!controller.signal.aborted&&run===generation.current)setError((error as Error).message)}finally{pageBusy.current=false;if(alive.current)setPaging(false)}}
 async function save(retryAttempt=false){
  if(request.current?.status==='pending')return
  let next=request.current
  if(retryAttempt){if(next?.status!=='failed')return}else{if(next)return;try{const normalized=groupName(name);if(selected.size<minimum||selected.size>capacity)throw Error(`Choose ${minimum===2?'at least two students':'at least one student'}, up to ${capacity}.`);next={id:crypto.randomUUID(),name:normalized,members:[...selected.keys()].sort(),permission,status:'pending'}}catch(error){setError((error as Error).message);return}}
  next={...next!,status:'pending'};request.current=next;setAttempt(next);setError('')
  try{const value=group?await api.add(group.group_id,next.members,next.id):await api.create(next.name,next.members,next.id,next.permission);if(alive.current)onDone(value)}catch(error){if(alive.current){const failed={...next,status:'failed' as const};request.current=failed;setAttempt(failed);setError((error as Error).message)}}
 }
 return <GroupSetupDialog className={`group-picker messaging-group-picker${group?' is-add-members':''}`} title={group?'Add members':'New group'} subtitle={group?'Bring more classmates into the conversation.':'Start a conversation together.'} headingId="group-picker-title" closeLabel={group?'Close add members':'Close new group'} busy={attempt?.status==='pending'} close={onClose}>
  <form aria-busy={attempt?.status==='pending'} onSubmit={event=>{event.preventDefault();void save()}}><div className="study-create-body">
  <fieldset disabled={!!attempt}><legend className="sr-only">Group details and member selection</legend>
  <section className="study-create-details" aria-labelledby="messaging-group-details"><h3 id="messaging-group-details">{group?'Group members':'Group details'}</h3>
  {!group&&<><label htmlFor="messaging-group-name">Group name (optional)</label><input id="messaging-group-name" data-initial-focus value={name} onChange={e=>setName(e.target.value)} placeholder="Name your group"/>
  <SetupSelector id="messaging-group-permission" label="Who can add members" value={permission} disabled={!!attempt} onChange={value=>setPermission(value as GroupAdditionPermission)} options={[{value:'all_members',label:'All Members',description:'Any group member can add students.'},{value:'creator_only',label:'Creator Only',description:'Only the group creator can add students.'}]}/></>}
  <p className="field-help">{group?'Selected students are added automatically.':'Choose at least two students. You are included automatically.'} Up to 50 members.</p></section>
  <div className="study-create-roster-heading"><h3>Choose students</h3><span role="status">{selected.size} selected</span></div>
  <label className="sr-only" htmlFor="messaging-group-search">Search students</label><div className="study-create-search"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/></svg><input id="messaging-group-search" data-initial-focus={group?true:undefined} type="search" value={search} maxLength={100} placeholder="Search students by name" onChange={e=>{setSearch(e.target.value);pageController.current?.abort()}}/></div>
  <div className="group-search-results" aria-busy={busySearch}>
  {!sameScope&&<p role="status">Loading students...</p>}{sameScope&&!error&&!visibleRows.length&&(!busySearch||confirmedEmpty)&&<p>{search?'No students match your search.':'No students available.'}</p>}
  {!busySearch&&!more&&!search&&rows.length>0&&rows.filter(row=>row.can_add).length<minimum&&<p>You need {minimum===2?'at least two students':'an available student'} who are available to add.</p>}
  <ul className="group-candidates study-create-peers">{visibleRows.map(row=><li key={row.student_id}><label className="study-create-choice"><input type="checkbox" checked={selected.has(row.student_id)} disabled={busySearch||!row.can_add&&!selected.has(row.student_id)||!selected.has(row.student_id)&&selected.size>=capacity} onChange={e=>setSelected(old=>{const next=new Map(old);if(e.target.checked)next.set(row.student_id,row.name);else next.delete(row.student_id);return next})}/><StudentInitials name={row.name} identity={row.student_id}/><span className="study-create-identity"><strong>{row.name}</strong><small>{row.major||'Major not added'}{!row.can_add&&' \u00b7 Unavailable'}</small></span></label></li>)}</ul>
  {more&&!refreshing&&<button type="button" disabled={paging||busySearch} onClick={()=>void loadMore()}>{paging?'Loading...':'Load more students'}</button>}
  </div></fieldset>
  <p className="field-help">{selected.size+(group?.members.length??1)} of 50 total members</p>{selected.size>0&&<p className="field-help">Selected: {[...selected.values()].join(', ')}</p>}
  {error&&<div role="alert"><p>{error}</p>{!attempt&&<button type="button" onClick={()=>setRetry(n=>n+1)}>Retry students</button>}</div>}
  {attempt?.status==='failed'&&<div className="study-create-retry"><p>The change was not confirmed and may already be saved. Retry keeps the same members and attempt.</p><button type="button" onClick={()=>{request.current=null;setAttempt(null);setError('')}}>Discard attempt</button></div>}
  </div><footer className="study-create-footer"><button type="button" disabled={attempt?.status==='pending'} onClick={onClose}>Cancel</button>
  {attempt?.status==='failed'?<button type="button" className="primary" onClick={()=>void save(true)}>Retry {group?'adding members':'creation'}</button>:<button type="submit" className="primary" disabled={!!attempt||selected.size<minimum||selected.size>capacity}>{attempt?'Saving...':group?'Add selected members':'Create group'}</button>}
  </footer></form>
 </GroupSetupDialog>
}
