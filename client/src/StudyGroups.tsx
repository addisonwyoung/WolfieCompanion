import ThemedSelect from './ThemedSelect'
import { SharedGroupWarningBanner } from './StudentPrivacyControls'
import type { StudentPrivacyApi } from './studentPrivacy'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, FormEvent } from 'react'
import type { SavedCourse } from './account'
import type { ClassmateApi, Classmate } from './classmates'
import { useInvitationSearch } from './useInvitationSearch'
import { findSharedWindows, formatTime, timeToMinutes } from './studyGroupScheduling'
import type { WeeklyAvailability } from './studyGroupScheduling'
import { studyDays } from './studyGroupApi'
import type { StudyDay, StudyGroup, StudyGroupApi, StudyWindow } from './studyGroupApi'
import { formatProfessorName, meetingMinutes } from './studyGroupPresentation'
import StudyBoard from './StudyBoard'
import StudyCreationDialog from './StudyCreationDialog'
import StudyCourseSelector from './StudyCourseSelector'
import StudentInitials from './StudentInitials'
import StudyInvitationPicker from './StudyInvitationPicker'
import { studyGroupColor, studyPastels } from './studyPastels'
import { GroupCoverArtwork, StudyStationeryArtwork } from './StudyGroupArtwork'
import './StudyGroups.css'
import './StudyLanding.css'

const invitationDate = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
const invitationTime = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' })
function invitationExpiration(value: string) { const date = new Date(value); return `${invitationDate.format(date)} ${invitationTime.format(date)}` }

const studyRoleOptions = ['Coordinator', 'Researcher', 'Note-taker', 'Presenter', 'Editor', 'Designer', 'Timekeeper']

function StudyGroupIcon(){return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M16 3a4 4 0 0 1 0 8M22 21v-2a4 4 0 0 0-3-3.87"/><circle cx="9" cy="7" r="4"/></svg>}

function MeetingCalendarIcon(){return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M4 5h16v16H4zM4 9h16M8 2v6M16 2v6m-8 7 3 3 5-6"/></svg>}

function uniqueWindows(windows: WeeklyAvailability[]): WeeklyAvailability[] {
  const seen = new Set<string>()
  return windows.filter(window => {
    const key = `${window.day}:${window.start}:${window.end}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

function fromGroup(group: StudyGroup | null, userId: string): WeeklyAvailability[] {
  return uniqueWindows(group?.availability.filter(window => window.user_id === userId).map(({ day, start_minute, end_minute }) => ({ day, start: start_minute, end: end_minute })) ?? [])
}

function toStudyWindows(windows: WeeklyAvailability[]): StudyWindow[] {
  return windows.map(({ day, start, end }) => ({ day, start_minute: start, end_minute: end }))
}

function windowsFor(group: StudyGroup, userId: string): WeeklyAvailability[] {
  return uniqueWindows(group.availability.filter(window => window.user_id === userId).map(({ day, start_minute, end_minute }) => ({ day, start: start_minute, end: end_minute })))
}

export default function StudyGroups({ userId, courses, api, onGoToCourses, privacyApi }: {
  userId: string; courses: SavedCourse[]; classmatesApi: ClassmateApi
  api: StudyGroupApi; onGoToCourses: () => void; privacyApi?: StudentPrivacyApi
}) {
  const verifiedCourses = useMemo(() => courses.filter(value => value.verificationStatus === 'verified'), [courses])
  const [groups, setGroups] = useState<StudyGroup[]>([])
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [loadVersion, setLoadVersion] = useState(0)
  const [busy, setBusy] = useState(false)
  const [operation,setOperation]=useState('')
  const [roleSavingFor,setRoleSavingFor]=useState<string|null>(null)
  const feedbackGeneration=useRef(0)
  const [feedback,setFeedback]=useState<{text:string;group:string|null;tab:string}|null>(null)
  useEffect(()=>{if(!feedback)return;const timer=setTimeout(()=>setFeedback(null),4000);return()=>clearTimeout(timer)},[feedback])
  const [creating,setCreating]=useState(false)
  const [tab,setTab]=useState('Availability')
  const inviteSection=useRef<HTMLDivElement>(null)
  const [inviting,setInviting]=useState(false)
  const [noteError,setNoteError]=useState('')
  const createTrigger=useRef<HTMLButtonElement>(null)
  function closeCreation(){if(!busy){setCreating(false);createTrigger.current?.focus()}}
  const [error, setError] = useState('')
  type Attempt={run:()=>Promise<unknown>;done?: (value:unknown)=>void}
  const [attempt,setAttempt]=useState<Attempt|null>(null)
  const operationPending=useRef(false),alive=useRef(true),invitationAttempt=useRef<Attempt|null>(null)
  useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[])
  async function runInvitation(next:Attempt){
    if(operationPending.current)return
    operationPending.current=true;invitationAttempt.current=next;setBusy(true);setAttempt(next);setError('')
    try{const value=await next.run();if(alive.current){invitationAttempt.current=null;setAttempt(null);next.done?.(value);refreshGroups()}}
    catch(reason){if(alive.current){setError(reason instanceof Error?reason.message:'Study invitation unavailable.');refreshGroups()}}
    finally{operationPending.current=false;if(alive.current)setBusy(false)}
  }
  function invitation(action:(request:string)=>Promise<unknown>,done?:(value:unknown)=>void){
    if(attempt||operationPending.current)return
    const request=crypto.randomUUID()
    void runInvitation({run:()=>action(request),done})
  }
  const [courseId, setCourseId] = useState(verifiedCourses[0]?.id ?? '')
  const course = verifiedCourses.find(value => value.id === courseId) ?? verifiedCourses[0]
  const [candidateSearch,setCandidateSearch]=useState('')
  const candidateApi=useCallback((search:string)=>api.candidates({courseCode:course?.code??'',section:course?.section??'',professorFirstName:course?.professorFirstName??'',professorLastName:course?.professorLastName??''},undefined,search),[api,course?.code,course?.section,course?.professorFirstName,course?.professorLastName])
  const roster=useInvitationSearch(candidateApi,course?.section?JSON.stringify([userId,course.code,course.section,course.professorFirstName,course.professorLastName]):null,candidateSearch)
  const [selectedPeers, setSelectedPeers] = useState<Classmate[]>([])
  const [groupName, setGroupName] = useState('')
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null)
  const [meetingHours,setMeetingHours]=useState('1'),[meetingMins,setMeetingMins]=useState('0')
  const duration=meetingMinutes(meetingHours,meetingMins)
  const validDuration = duration !== null
  const [draft, setDraft] = useState<WeeklyAvailability[]>([])
  const [startTimeInput, setStartTimeInput] = useState('10:00 AM')
  const [endTimeInput, setEndTimeInput] = useState('12:00 PM')
  const [timeInputErrors, setTimeInputErrors] = useState<{ start?: string; end?: string }>({})
  const [roleDrafts, setRoleDrafts] = useState<Record<string, string>>({})
  const [customRoleEditing, setCustomRoleEditing] = useState<Record<string, boolean>>({})
  useEffect(()=>{feedbackGeneration.current++},[selectedGroupId,tab])
  const selectedGroup = groups.find(group => group.group_id === selectedGroupId) ?? null
  const groupPanel = useRef<HTMLElement>(null)
  const visibleGroupId = selectedGroup?.my_status === 'accepted' ? selectedGroup.group_id : null
  useEffect(() => {
    if (!visibleGroupId) return
    const frame = requestAnimationFrame(() => {
      const panel = groupPanel.current
      if (!panel) return
      const header = document.querySelector<HTMLElement>('.site-header')
      const headerStyle = header && getComputedStyle(header)
      const inset = header && headerStyle && ['fixed', 'sticky'].includes(headerStyle.position)
        ? Math.max(0, header.getBoundingClientRect().height + (parseFloat(headerStyle.top) || 0)) : 0
      panel.style.scrollMarginTop = `${inset + 16}px`
      const bounds = panel.getBoundingClientRect()
      const heading = panel.querySelector('.study-detail-header')?.getBoundingClientRect() ?? bounds
      if (bounds.top >= inset + 16 && heading.bottom <= window.innerHeight) return
      panel.scrollIntoView?.({ block: 'start', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
    })
    return () => cancelAnimationFrame(frame)
  }, [visibleGroupId])
  const [draftContext, setDraftContext] = useState({ groupId: selectedGroupId, userId })
  // Reset only when the selected group/account changes, never on a background
  // refresh that could otherwise overwrite unsaved availability.
  if (draftContext.groupId !== selectedGroupId || draftContext.userId !== userId) {
    setDraftContext({ groupId: selectedGroupId, userId })
    setDraft(fromGroup(selectedGroup, userId))
  }
  const refreshGroups = useCallback(() => {
    setLoadState(current => current === 'ready' ? 'ready' : 'loading')
    setLoadVersion(value => value + 1)
  }, [])

  useEffect(() => {
    let alive = true
    void api.list().then(result => {
      if (alive) { setGroups(result); setLoadState('ready'); if(!invitationAttempt.current)setError('') }
    }, reason => {
      if (alive) { setLoadState('error'); setError(reason instanceof Error ? reason.message : 'Study groups could not be loaded. Please retry.') }
    })
    return () => { alive = false }
  }, [api, loadVersion])

  useEffect(() => {
    const refreshVisibleGroups = () => {
      if (document.visibilityState === 'visible') refreshGroups()
    }
    const timer = window.setInterval(refreshVisibleGroups, 15_000)
    window.addEventListener('student-communication-settings-changed', refreshVisibleGroups)
    return () => { window.clearInterval(timer); window.removeEventListener('student-communication-settings-changed', refreshVisibleGroups) }
  }, [refreshGroups])

  const members = useMemo(() => selectedGroup?.members.filter(member => member.status === 'accepted') ?? [], [selectedGroup])
  const allHaveTimes = members.length > 0 && members.every(member => windowsFor(selectedGroup!, member.user_id).length > 0)
  const shared = useMemo(() => allHaveTimes && selectedGroup && validDuration
    ? findSharedWindows(members.map(member => member.user_id === userId ? draft : windowsFor(selectedGroup, member.user_id)), duration)
    : [], [allHaveTimes, selectedGroup, members, userId, draft, duration, validDuration])

  function changeCourse(value: string) {
    setCourseId(value); setSelectedPeers([]); setGroupName('');setCandidateSearch('')
  }
  function togglePeer(peer: Classmate) {
    setSelectedPeers(current => current.some(value => value.student_id === peer.student_id)
      ? current.filter(value => value.student_id !== peer.student_id)
      : current.length < 7 ? [...current, peer] : current)
  }
  function addWindow(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (draft.length >= 56) { setError('A member can save up to 56 weekly windows.'); return }
    const form = new FormData(event.currentTarget)
    const start = timeToMinutes(startTimeInput)
    const end = timeToMinutes(endTimeInput)
    const day = String(form.get('day') ?? '') as StudyDay
    if (!studyDays.includes(day)) {
      setError('Choose a valid day.')
      return
    }
    const inputErrors: { start?: string; end?: string } = {}
    if (start === null || start >= 1440) inputErrors.start = 'Enter a start time from 00:00 through 23:59, such as 10:35 AM or 0:00.'
    if (end === null || end < 1 || end > 1440) inputErrors.end = 'Enter an end time from 00:01 through 24:00, such as 12:00 PM or 24:00.'
    else if (start !== null && end <= start) inputErrors.end = 'End time must be later than start time. Overnight windows are not supported.'
    if (inputErrors.start || inputErrors.end || start === null || end === null || start >= 1440 || end < 1 || end > 1440 || end <= start) {
      setTimeInputErrors(inputErrors)
      return
    }
    if (draft.some(window => window.day === day && window.start === start && window.end === end)) {
      setError('That exact availability window is already listed.')
      return
    }
    setError(''); setTimeInputErrors({})
    setDraft(current => [...current, { day, start, end }].sort((a, b) => studyDays.indexOf(a.day as StudyDay) - studyDays.indexOf(b.day as StudyDay) || a.start - b.start))
    event.currentTarget.reset()
    setStartTimeInput('10:00 AM'); setEndTimeInput('12:00 PM')
  }
  async function perform(action: () => Promise<unknown>, done?: (result: unknown) => void, kind = 'change') {
    if (busy||operationPending.current) return
    const generation=feedbackGeneration.current
    operationPending.current=true;setBusy(true);setOperation(kind);setFeedback(null); setError('');setNoteError('')
    try { const result = await action(); if(alive.current){done?.(result);if(generation===feedbackGeneration.current)setFeedback({text:kind==='availability'?'Availability saved.':kind==='role'?'Project role saved.':'Board updated.',group:selectedGroupId,tab}); refreshGroups()} }
    catch (reason) { if(alive.current){const message=reason instanceof Error?reason.message:'That change could not be saved. Please retry.';if(kind==='task'||kind.startsWith('note-'))setNoteError(message);else setError(message)} }
    finally { operationPending.current=false;if(alive.current){setBusy(false);setOperation('')} }
  }
  function leaveSelectedGroup() {
    if (!selectedGroup || busy || attempt) return
    if (selectedGroup.owner_id === userId && members.length === 1 && !window.confirm('You are the only accepted member. Leaving will permanently delete this group. Continue?')) return
    invitation(request => api.leave(selectedGroup.group_id, request), () => setSelectedGroupId(null))
  }
  function createGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!course || course.verificationStatus !== 'verified' || !selectedPeers.length || !groupName.trim()) return
    const section = course.section
    if (!section) { setError('Choose a saved course section before inviting classmates.'); return }
    const input={courseCode:course.code,section,professorFirstName:course.professorFirstName??'',professorLastName:course.professorLastName??'',name:groupName,invitees:selectedPeers.map(peer=>peer.student_id).sort()}
    invitation(request => api.create(input,request), result => {
      if (typeof result === 'string') setSelectedGroupId(result)
      setGroupName(''); setSelectedPeers([]);setCreating(false)
    })
  }
  function updateMemberRole(memberId: string, role: string | null, afterSave?: () => void) {
    if (!selectedGroup || busy || operationPending.current || !members.some(member=>member.user_id===memberId) || (memberId !== userId && selectedGroup.owner_id !== userId)) return
    setRoleSavingFor(memberId)
    void perform(() => api.setMemberRole(selectedGroup.group_id, memberId, role), afterSave, 'role')
  }
  const pendingInvites = groups.filter(group => group.my_status === 'pending')
  const activeGroups = groups.filter(group => group.my_status === 'accepted')
  const meetingWindows = shared.slice(0, 12)

  return <section className="study-groups-view" aria-labelledby="study-groups-title">
    <header className="study-groups-intro study-landing-hero" hidden={!!selectedGroup}>
      <StudyStationeryArtwork/><div className="study-hero-copy"><p className="study-hero-eyebrow">BETTER TOGETHER</p><h1 id="study-groups-title">Study buddy groups</h1><p>Make time to study, share ideas, and keep each other on track.</p></div>
      <button ref={createTrigger} aria-haspopup="dialog" aria-expanded={creating} className="primary" onClick={()=>{setFeedback(null);setSelectedGroupId(null);setCreating(true)}}><span aria-hidden="true">+</span> Create group</button>
    </header>

    {!creating&&attempt&&<div role="status"><p>This change has not been confirmed. Retry checks the same change. Stopping retries will not undo a change already saved.</p><button disabled={busy} onClick={()=>void runInvitation(attempt)}>Retry Study change</button><button disabled={busy} onClick={()=>{invitationAttempt.current=null;setAttempt(null);setError('')}}>Stop retrying</button></div>}
    {feedback&&feedback.group===selectedGroupId&&feedback.tab===tab&&<p className="study-success" role="status">{feedback.text}</p>}
    {!creating && error && <div className="study-error" role="alert">{error}<button type="button" onClick={() => setError('')}>Dismiss</button></div>}
    {loadState === 'loading' && <p role="status">Loading your study groups…</p>}
    {loadState === 'error' && <div className="study-empty"><p>Groups could not be refreshed.</p><button type="button" onClick={refreshGroups}>Retry</button></div>}

    {!!pendingInvites.length && <section className="study-invitations panel" aria-labelledby="study-invitations-title">
      <p className="eyebrow">YOU HAVE AN INVITATION</p><h2 id="study-invitations-title">Group invitations</h2>
      {pendingInvites.map(group => <article className="study-invitation" key={group.group_id}><div><h3>{group.name}</h3><p>{group.course_code}{group.course_section ? ` · Section ${group.course_section}` : ''} · invited by {group.inviter?.name ?? 'a classmate'}{group.invitation_state==='pending'&&group.expires_at?` - Expires ${invitationExpiration(group.expires_at)}`:group.invitation_state==='expired'?' - Expired':' - Invitation unavailable'}</p></div><div className="study-actions"><button type="button" disabled={busy||!!attempt||group.invitation_state!=='pending'} onClick={() => invitation(request => api.respond(group.group_id,group.invitation_id,true,request))}>Accept</button><button type="button" disabled={busy||!!attempt} onClick={() => invitation(request => api.respond(group.group_id,group.invitation_id,false,request))}>Decline</button></div></article>)}
    </section>}

    {creating && <StudyCreationDialog busy={busy} close={closeCreation}>
      <form id="study-create-form" onSubmit={createGroup} aria-busy={busy}><div className="study-create-body">
        {error && <div className="study-error" role="alert">{error}<button type="button" onClick={()=>setError('')}>Dismiss</button></div>}
        {attempt && <div role="status" className="study-create-retry"><p>This change has not been confirmed. Retry checks the same change. Stopping retries will not undo a change already saved.</p><button type="button" disabled={busy} onClick={()=>void runInvitation(attempt)}>Retry Study change</button><button type="button" disabled={busy} onClick={()=>{invitationAttempt.current=null;setAttempt(null);setError('')}}>Stop retrying</button></div>}
        {!verifiedCourses.length ? <div className="study-empty"><h3>{courses.length ? 'Verify a course first' : 'Add a course first'}</h3><p>{courses.length ? 'Study groups are available for verified courses. Check your saved courses on the dashboard.' : 'Study groups start from a course you have saved.'}</p><button type="button" className="primary" onClick={()=>{closeCreation();onGoToCourses()}}>Go to My dashboard</button></div> : <fieldset disabled={busy || !!attempt}><legend className="sr-only">Group details and invitations</legend>
          <section className="study-create-details" aria-labelledby="study-create-details-heading"><h3 id="study-create-details-heading">Group details</h3>
          <StudyCourseSelector courses={verifiedCourses} value={course?.id ?? ''} disabled={busy || !!attempt} onChange={changeCourse}/>

          <p className="field-help">Choose a course section to find classmates from that section. Private friends in the same offering can also be invited. Invited students choose whether to join; invitations expire after 7 days.</p>
          <label htmlFor="study-group-name">Group name</label><input id="study-group-name" value={groupName} onChange={event => setGroupName(event.target.value)} maxLength={80} placeholder={`${course?.code ?? 'Course'} study group`} required />
          </section>
          <div className="study-create-roster-heading"><h3>Invite classmates</h3><span aria-live="polite">{selectedPeers.length}/7 selected</span></div>
          <label className="sr-only" htmlFor="study-create-search">Find classmates in the selected offering</label><div className="study-create-search"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/></svg><input id="study-create-search" type="search" placeholder="Search classmates by name" maxLength={100} value={candidateSearch} onChange={event=>setCandidateSearch(event.target.value)}/></div>
          {!course?.section && <div className="study-empty"><p>Save a course with a section before inviting classmates.</p><button type="button" className="primary" onClick={()=>{closeCreation();onGoToCourses()}}>Go to My dashboard</button></div>}
          <div className="study-invitation-results" aria-busy={roster.status==='loading'||roster.status==='refreshing'}>
          {course?.section && roster.status === 'loading' && <p role="status">Finding classmates in {course.code} · Section {course.section}…</p>}
          {roster.status === 'error' && <div className="study-empty"><p role="alert">{roster.message}</p><button type="button" onClick={roster.retry}>Retry</button></div>}
          {(roster.status === 'success'||(roster.status==='refreshing'&&roster.emptyConfirmed)) && !roster.classmates.length && <div className="study-empty"><h3>{candidateSearch.trim()?'No matching classmates':'No classmates'} in {course?.code} · Section {course.section} yet</h3><p>{candidateSearch.trim()?'Try another name.':'Other students need to save this section before they appear here.'}</p></div>}
          {(roster.status === 'success'||roster.status==='refreshing') && !!roster.classmates.length && <ul className="study-create-peers">{roster.classmates.map(peer => {
            const checked = selectedPeers.some(item => item.student_id === peer.student_id)
            return <li key={peer.student_id}><label className="study-create-choice"><input type="checkbox" checked={checked} disabled={!checked && selectedPeers.length >= 7} onChange={() => togglePeer(peer)} /><StudentInitials name={peer.name} identity={peer.student_id}/><span className="study-create-identity"><strong>{peer.name}</strong><small>{peer.major ?? 'Major not added'}</small></span>{checked && <span className="sr-only">Selected</span>}</label></li>
          })}</ul>}</div>
          <p className="study-create-disclosure"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></svg><span>Invited classmates must accept. Availability is visible only to accepted members of that group.</span></p>
        </fieldset>}
      </div><footer className="study-create-footer"><button type="button" disabled={busy} onClick={closeCreation}>Cancel</button>{!!verifiedCourses.length && <button className="primary" type="submit" disabled={busy || !!attempt || course?.verificationStatus !== 'verified' || !course?.section || !selectedPeers.length || !groupName.trim()}>{busy ? 'Creating…' : 'Create group and invite'}</button>}</footer></form>
    </StudyCreationDialog>}
    <div className="study-groups-grid" hidden={!!selectedGroup}>
      <section className="panel study-groups-list" aria-labelledby="study-groups-list-title">
        <div className="study-section-heading"><h2 id="study-groups-list-title">Your groups</h2><span className="study-group-count">{activeGroups.length} {activeGroups.length===1?'group':'groups'}</span></div>
        {!activeGroups.length ? loadState==='ready' && <div className="study-empty"><h3>Your next study team starts here</h3><button onClick={()=>{setFeedback(null);setSelectedGroupId(null);setCreating(true)}}>Create group</button><p>Create a group or accept an invitation to start comparing times.</p></div> : <ul className="study-saved-groups">{activeGroups.map(group => <li key={group.group_id}><button type="button" className="study-group-card" data-group-color={studyGroupColor(group.group_id)} style={groupColors(group.group_id)} aria-pressed={selectedGroupId === group.group_id} onClick={() => { setFeedback(null);setTab('Availability');setSelectedGroupId(group.group_id); setDraft(fromGroup(group, userId)) }}><span className="study-card-cover"><GroupCoverArtwork/></span><span className="study-card-main"><span className="avatar study-group-symbol" aria-hidden="true"><StudyGroupIcon/></span><span className="study-card-copy"><strong>{group.name}</strong><span className="study-course-meta">{group.course_code}{group.course_section?` \u00b7 Section ${group.course_section}`:''}</span></span><svg className="study-chevron" aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="m9 6 6 6-6 6"/></svg></span><span className="study-card-footer"><span className="study-card-members"><span aria-hidden="true"><StudyGroupIcon/></span>{group.members.filter(member=>member.status==='accepted').length} members</span>{group.pending_count>0&&<PendingInvitations count={group.pending_count}/>}</span></button></li>)}</ul>}
      </section>
    </div>

    {selectedGroup?.my_status === 'accepted' && <section ref={groupPanel} className="panel study-detail" aria-labelledby="study-detail-heading">
      <button className="study-back" onClick={()=>{setFeedback(null);setSelectedGroupId(null)}}><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="m14 6-6 6 6 6M8 12h13"/></svg>Your groups</button><header className="study-detail-header study-colored-header" data-group-color={studyGroupColor(selectedGroup.group_id)} style={groupColors(selectedGroup.group_id)}><GroupCoverArtwork/><span className="avatar study-group-symbol" aria-hidden="true"><StudyGroupIcon/></span><div><h2 id="study-detail-heading">{selectedGroup.name}</h2><p className="study-course-meta">{[selectedGroup.course_code,selectedGroup.course_section&&`Section ${selectedGroup.course_section}`,[selectedGroup.semester,selectedGroup.academic_year].filter(Boolean).join(' '),formatProfessorName([selectedGroup.professor_first_name,selectedGroup.professor_last_name].filter(Boolean).join(' '))].filter(Boolean).join(' - ')}</p><div className="study-membership-counts study-header-counts"><span className="study-header-members"><span aria-hidden="true"><StudyGroupIcon/></span>{members.length} accepted member{members.length === 1 ? '' : 's'}</span>{selectedGroup.pending_count>0&&<span className="study-header-pending"><span aria-hidden="true" className="study-count-separator">{'\u00b7'}</span><PendingInvitations count={selectedGroup.pending_count}/></span>}</div></div><button className="study-leave-group" type="button" disabled={busy||!!attempt} onClick={leaveSelectedGroup}><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M9 4H4v16h5M13 8l4 4-4 4M8 12h9"/></svg>Leave group</button></header><div className="study-workspace-surface"><nav className="study-tabs" aria-label="Group sections">{['Availability','Tasks & notes','Members'].map(name=><button key={name} aria-pressed={tab===name} onClick={()=>{setFeedback(null);setTab(name)}}>{name}</button>)}</nav>
      <SharedGroupWarningBanner api={privacyApi} userId={userId} context="study" groupId={selectedGroup.group_id} onLeave={leaveSelectedGroup} leaveDisabled={busy||!!attempt} />
<div hidden={tab!=='Availability'}>      <section className="study-overlap" aria-labelledby="study-overlap-heading"><div className="study-overlap-heading"><div><p className="eyebrow">SHARED WINDOWS</p><h3 id="study-overlap-heading">Times that work for everyone</h3></div><div className="study-meeting-length"><span>Meeting length</span><input id="study-meeting-hours" aria-label="Meeting hours" type="text" inputMode="numeric" pattern="[0-9]*" value={meetingHours} aria-invalid={!validDuration} aria-describedby={!validDuration?'meeting-length-error':undefined} onChange={event=>setMeetingHours(event.target.value)}/><label htmlFor="study-meeting-hours">hr</label><input id="study-meeting-minutes" aria-label="Meeting minutes" type="text" inputMode="numeric" pattern="[0-9]*" value={meetingMins} aria-invalid={!validDuration} aria-describedby={!validDuration?'meeting-length-error':undefined} onChange={event=>setMeetingMins(event.target.value)}/><label htmlFor="study-meeting-minutes">min</label></div></div>
        {allHaveTimes&&(!validDuration||!shared.length)&&<p className="study-sharing-summary">{members.length} of {members.length} members have shared availability</p>}
        {!validDuration ? <p id="meeting-length-error" className="study-overlap-message" role="alert">Use whole hours (0 to 24) and minutes (0 to 59), totaling 1 minute to 24 hours.</p> : !allHaveTimes ? <div className="study-waiting"><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/></svg><div><h4>Waiting for availability</h4><p>{members.filter(member=>windowsFor(selectedGroup,member.user_id).length>0).length} of {members.length} members have shared availability.</p><p>Still waiting for {members.filter(member=>!windowsFor(selectedGroup,member.user_id).length).map(member=>member.user_id===userId?'you':member.name).join(', ')}.</p></div></div> : shared.length ? <div className="study-match-results"><div className="study-match-heading"><span className="study-match-icon"><MeetingCalendarIcon/></span><div><h4>It's a match!</h4></div></div><ul className="study-overlap-list">{meetingWindows.map(window => <li key={`${window.day}-${window.start}-${window.end}`}><MeetingCalendarIcon/><div><span className="study-overlap-day">{window.day}</span><strong>{formatTime(window.start)}{' \u2013 '}{formatTime(window.end)}</strong></div><span className="study-match-duration">{Math.floor((window.end-window.start)/60)>0&&`${Math.floor((window.end-window.start)/60)} hr `}{(window.end-window.start)%60>0&&`${(window.end-window.start)%60} min `}open</span></li>)}</ul><p className="study-match-confirmation">{members.length} of {members.length} members have shared availability.</p></div> : <div className="study-no-match"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M4 5h16v16H4zM4 9h16M8 2v6M16 2v6M8 15h8"/></svg><div><h4>No matching times yet</h4><p>{findSharedWindows(members.map(member=>member.user_id===userId?draft:windowsFor(selectedGroup,member.user_id)),1).length?'Overlapping windows exist, but are shorter than your requested meeting. Try a shorter duration.':'No overlapping times found. Add or adjust availability to find a shared time.'}</p></div></div>}
      </section>

      <div className="study-members">
        {[...members].sort((a,b)=>Number(b.user_id===userId)-Number(a.user_id===userId)).map((member,memberIndex,ordered) => {
          const own = member.user_id === userId
          const times = own ? draft : windowsFor(selectedGroup, member.user_id)
          return <div key={member.user_id}>{!own&&(memberIndex===0||ordered[memberIndex-1].user_id===userId)&&<h3 className="study-group-availability-title">Group availability</h3>}<section className={`study-member-availability ${own?'study-own-availability':'study-peer-availability'}`}><div className="study-member-heading"><div><span className="avatar" aria-hidden="true">{member.name.split(/\s+/).slice(0,2).map(part=>part[0]).join('')}</span><h3>{own ? 'Your availability' : member.name}</h3><p className="muted">{own ? 'Only accepted group members can see your availability. Add your weekly times manually.' : ''}</p></div><span className={`study-availability-status${times.length ? ' is-ready' : ''}`}>{times.length ? `${times.length} window${times.length === 1 ? '' : 's'}` : own?'Add availability':'Not shared yet'}</span></div>
            {times.length > 0 && <ul className="study-time-list">{times.map((window, index) => <li key={`${window.day}-${window.start}-${window.end}-${index}`}><span><strong>{window.day}</strong><span>{formatTime(window.start)} – {formatTime(window.end)}</span></span>{own && <button type="button" disabled={busy} onClick={() => setDraft(current => current.filter((_, currentIndex) => currentIndex !== index))}>Remove</button>}</li>)}</ul>}
            {own && <><form className="study-availability-form" onSubmit={addWindow}><div className="study-time-inputs"><label>Day<ThemedSelect aria-label="Day" name="day" defaultValue="Monday">{studyDays.map(day => <option key={day}>{day}</option>)}</ThemedSelect></label><label>From<input name="start" type="text" inputMode="text" placeholder="10:35 AM" value={startTimeInput} aria-invalid={Boolean(timeInputErrors.start)} aria-describedby={timeInputErrors.start ? 'study-start-time-error' : undefined} onChange={event => { setStartTimeInput(event.target.value); setTimeInputErrors({}) }} required />{timeInputErrors.start && <span className="study-input-error" id="study-start-time-error" role="alert">{timeInputErrors.start}</span>}</label><label>Until<input name="end" type="text" inputMode="text" placeholder="12:00 PM" value={endTimeInput} aria-invalid={Boolean(timeInputErrors.end)} aria-describedby={timeInputErrors.end ? 'study-end-time-error' : undefined} onChange={event => { setEndTimeInput(event.target.value); setTimeInputErrors({}) }} required />{timeInputErrors.end && <span className="study-input-error" id="study-end-time-error" role="alert">{timeInputErrors.end}</span>}</label></div><p className="field-help">Use either 12-hour or 24-hour time (e.g., 2:30 PM or 14:30).</p><div className="study-availability-actions"><button type="submit">Add time</button><button className="primary study-save-times" type="button" disabled={busy} onClick={() => void perform(() => api.saveAvailability(selectedGroup.group_id, toStudyWindows(draft)), undefined, 'availability')}>{operation==='availability' ? 'Saving…' : 'Save my availability'}</button></div></form></>}
          </section></div>
        })}
      </div>
</div><div hidden={tab!=='Members'}><div className="study-members-toolbar"><div><h3>Members <small>({members.length})</small></h3><p>{Math.max(0,8-members.length-selectedGroup.pending_count)} places available</p></div>{selectedGroup.can_invite&&<button className="study-invite-trigger" aria-controls="study-member-invitations" aria-expanded={inviting} onClick={()=>{setInviting(open=>!open);if(!inviting)setTimeout(()=>inviteSection.current?.querySelector('input')?.focus(),0)}}>Invite classmates</button>}</div>{[...members].sort((a,b)=>Number(b.user_id===userId)-Number(a.user_id===userId)).map(member=>{const own=member.user_id===userId,mayAssignRole=own||selectedGroup.owner_id===userId,knownRole=member.study_role===null||studyRoleOptions.includes(member.study_role),isCustomRoleEditing=customRoleEditing[member.user_id]??!knownRole,roleSelectValue=isCustomRoleEditing?'__custom__':member.study_role??'',customRoleValue=roleDrafts[member.user_id]??(knownRole?'':member.study_role??'');return <div className="study-member-row" key={member.user_id}><span className="avatar">{member.name.split(/\s+/).slice(0,2).map(part=>part[0]).join('')}</span><div><strong>{member.name}{member.user_id===userId?' (you)':''}</strong>{member.user_id===selectedGroup.owner_id&&<small className="study-creator-label">Creator</small>}<p>{windowsFor(selectedGroup,member.user_id).length?'Availability shared':'Availability not shared'}</p></div><div className="study-member-role">{operation==='role'&&roleSavingFor===member.user_id&&<span role="status">Saving role...</span>}<label className="sr-only" htmlFor={`study-role-${selectedGroup.group_id}-${member.user_id}`}>Project role</label>{mayAssignRole ? <><ThemedSelect aria-label="Project role" id={`study-role-${selectedGroup.group_id}-${member.user_id}`} value={roleSelectValue} disabled={busy} onChange={event => {
              const value = event.target.value
              if (value === '__custom__') {
                setRoleDrafts(current => ({ ...current, [member.user_id]: knownRole ? '' : member.study_role ?? '' }))
                setCustomRoleEditing(current => ({ ...current, [member.user_id]: true }))
              } else {
                setCustomRoleEditing(current => ({ ...current, [member.user_id]: false }))
                updateMemberRole(member.user_id, value || null)
              }
            }}><option value="">Not assigned</option>{studyRoleOptions.map(role => <option key={role} value={role}>{role}</option>)}<option value="__custom__">Other role…</option>{!knownRole && <option value={member.study_role!}>{member.study_role}</option>}</ThemedSelect>{roleSelectValue === '__custom__' && <form className="study-custom-role" onSubmit={event => { event.preventDefault(); updateMemberRole(member.user_id, customRoleValue.trim() || null, () => setCustomRoleEditing(current => ({ ...current, [member.user_id]: false }))) }}><input aria-label={`Custom project role for ${member.name}`} value={customRoleValue} maxLength={60} placeholder="Type a role" onChange={event => setRoleDrafts(current => ({ ...current, [member.user_id]: event.target.value }))} /><button type="submit" disabled={busy || !customRoleValue.trim()}>{busy ? 'Saving…' : 'Save role'}</button></form>}</> : <p className="study-role-readonly">{member.study_role || 'Not assigned'}</p>}</div></div>})}      {selectedGroup.can_invite?<div ref={inviteSection} hidden={!inviting} id="study-member-invitations" className="study-invitation-management"><header className="study-invite-panel-header"><h4>Invite classmates</h4><button className="study-close-invites" aria-label="Close invitations" title="Close invitations" onClick={()=>{setInviting(false);document.querySelector<HTMLButtonElement>('.study-invite-trigger')?.focus()}}><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="m6 6 12 12M6 18 18 6"/></svg></button></header><StudyInvitationPicker key={selectedGroup.group_id} api={api} group={selectedGroup} disabled={busy||!!attempt} onInvite={ids=>invitation(request=>api.invite(selectedGroup.group_id,ids,request))}/></div>:<p>New invitations are unavailable for this group. Accepted members can continue collaborating.</p>}
      {selectedGroup.outgoing_invitations.length>0&&<details className="study-invitation-management study-sent-accordion"><summary><span>Sent invitations</span><small>{'\u00b7'} {selectedGroup.outgoing_invitations.filter(row=>row.state==='pending').length} pending</small><svg className="study-accordion-chevron" aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="m6 9 6 6 6-6"/></svg></summary><ul className="study-sent-invitations">{selectedGroup.outgoing_invitations.map(row=><li key={row.invitation_id}><div><strong>{row.name}</strong><p>{row.expires_at?`Expires ${invitationExpiration(row.expires_at)}`:'Expiration unavailable'}</p></div><span className={`study-status-badge is-${row.state}`}>{row.state==='pending'?'Pending':row.state==='expired'?'Expired':'Unavailable'}</span></li>)}</ul></details>}
</div><div hidden={tab!=='Tasks & notes'}><StudyBoard error={noteError} group={selectedGroup} api={api} userId={userId} busy={busy} operation={operation} mutate={(action,done,kind)=>{void perform(action,done,kind)}}/></div>
    </div></section>}
  </section>
}

function groupColors(id:string):CSSProperties {
 const [background,accent]=studyPastels[studyGroupColor(id)]
 return {'--study-group-bg':background,'--study-group-accent':accent} as CSSProperties
}

function PendingInvitations({count}:{count:number}) {
 return <span className="study-pending-count"><svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l-3 2"/></svg>{count} pending invitation{count===1?'':'s'}</span>
}
