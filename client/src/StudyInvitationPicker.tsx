import { useCallback, useState } from 'react'
import StudentInitials from './StudentInitials'
import { useInvitationSearch } from './useInvitationSearch'
import type { StudyGroup, StudyGroupApi } from './studyGroupApi'

export default function StudyInvitationPicker({api,group,disabled,onInvite}:{api:StudyGroupApi;group:StudyGroup;disabled:boolean;onInvite:(ids:string[])=>void}){
 const [search,setSearch]=useState(''),[selected,setSelected]=useState<string[]>([])
 const remaining=Math.max(0,8-group.members.length-group.pending_count)
 const candidates=useCallback((query:string)=>api.candidates(null,group.group_id,query),[api,group.group_id])
 const roster=useInvitationSearch(candidates,group.group_id,search)
 const rows=roster.classmates,loading=roster.status==='loading',error=roster.status==='error'
 return <section className="study-additional-picker" aria-label="Invite additional classmates"><div className="study-capacity-note"><span className="study-status-badge">{remaining} places available</span><p>Invitations require acceptance and expire after 7 days. Accepted members and active pending invitations reserve places.</p></div>
  <label className="study-classmate-search">Find classmates in this offering<span aria-hidden="true" className="study-search-icon"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/></svg></span><input placeholder="Search eligible classmates by name" value={search} disabled={disabled} maxLength={100} onChange={event=>setSearch(event.target.value)}/></label>
  <div className="study-invitation-results" aria-busy={loading||roster.status==='refreshing'}>{loading&&<p role="status">Loading classmates...</p>}{error&&<p role="alert">{roster.message}<button type="button" onClick={roster.retry}>Retry classmates</button></p>}
  {(roster.status==='success'||(roster.status==='refreshing'&&roster.emptyConfirmed))&&!rows.length&&<div className="study-empty" role="status"><h4>No eligible classmates found</h4><p>Existing members and classmates with pending invitations are excluded. Try another name.</p></div>}
  <ul className="study-peer-list" hidden={loading||!!error}>{rows.map(row=><li key={row.student_id}><label className="study-peer-choice"><input type="checkbox" aria-label={row.name} disabled={disabled||loading||!selected.includes(row.student_id)&&selected.length>=remaining} checked={selected.includes(row.student_id)} onChange={event=>setSelected(old=>event.target.checked?[...old,row.student_id]:old.filter(id=>id!==row.student_id))}/><StudentInitials name={row.name} identity={row.student_id}/><span className="study-create-identity"><strong>{row.name}</strong><small>{row.major ?? 'Major not added'}</small></span></label></li>)}</ul></div>
  <div className="study-invite-footer"><span>{selected.length} selected</span><button disabled={disabled||loading||!selected.length||selected.length>remaining} onClick={()=>{onInvite([...selected].sort());setSelected([])}}>Send invitations</button></div>
 </section>
}
