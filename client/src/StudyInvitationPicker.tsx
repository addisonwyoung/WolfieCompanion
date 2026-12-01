import { useEffect, useState } from 'react'
import type { Classmate } from './classmates'
import type { StudyGroup, StudyGroupApi } from './studyGroupApi'

export default function StudyInvitationPicker({api,group,disabled,onInvite}:{api:StudyGroupApi;group:StudyGroup;disabled:boolean;onInvite:(ids:string[])=>void}){
 const [search,setSearch]=useState(''),[rows,setRows]=useState<Classmate[]>([]),[selected,setSelected]=useState<string[]>([]),[error,setError]=useState(''),[loading,setLoading]=useState(true),[retry,setRetry]=useState(0)
 const remaining=Math.max(0,8-group.members.length-group.pending_count)
 useEffect(()=>{
  let alive=true
  void api.candidates(null,group.group_id,search).then(value=>{if(alive){setRows(value);setError('');setLoading(false)}},()=>{if(alive){setError('Classmates are unavailable. Please retry.');setLoading(false)}})
  return()=>{alive=false}
 },[api,group.group_id,search,retry])
 return <section className="study-additional-picker" aria-label="Invite additional classmates"><div className="study-capacity-note"><span className="study-status-badge">{remaining} places available</span><p>Invitations require acceptance and expire after 7 days. Accepted members and active pending invitations reserve places.</p></div>
  <label className="study-classmate-search">Find classmates in this offering<span aria-hidden="true" className="study-search-icon"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/></svg></span><input placeholder="Search eligible classmates by name" value={search} disabled={disabled} maxLength={100} onChange={event=>{setSearch(event.target.value);setError('');setLoading(true)}}/></label>
  {loading&&<p role="status">Loading classmates...</p>}{error&&<p role="alert">{error}<button onClick={()=>{setLoading(true);setError('');setRetry(n=>n+1)}}>Retry classmates</button></p>}
  {!loading&&!error&&!rows.length&&<div className="study-empty" role="status"><h4>No eligible classmates found</h4><p>Existing members and classmates with pending invitations are excluded. Try another name.</p></div>}
  <ul className="study-peer-list" hidden={loading||!!error}>{rows.map(row=><li key={row.student_id}><label className="study-peer-choice"><input type="checkbox" disabled={disabled||loading||!selected.includes(row.student_id)&&selected.length>=remaining} checked={selected.includes(row.student_id)} onChange={event=>setSelected(old=>event.target.checked?[...old,row.student_id]:old.filter(id=>id!==row.student_id))}/><span>{row.name}</span></label></li>)}</ul>
  <div className="study-invite-footer"><span>{selected.length} selected</span><button disabled={disabled||loading||!selected.length||selected.length>remaining} onClick={()=>{onInvite([...selected].sort());setSelected([])}}>Send invitations</button></div>
 </section>
}
