import './academicDialogSupport'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import StudyGroups from '../src/StudyGroups'
import type { StudyGroup, StudyGroupApi } from '../src/studyGroupApi'
import type { ClassmateApi } from '../src/classmates'

function fixture() {
  const groups: StudyGroup[] = ['Alpha', 'Beta'].map((name, index) => ({
    group_id: name, course_code: 'CSE 416', course_section: '01', name, owner_id: 'self', created_at: '2026-11-02T12:00:00Z', my_status: 'accepted',can_invite:false,pending_count:0,invitation_id:null,expires_at:null,invitation_state:null,inviter:null,outgoing_invitations:[],professor_first_name:null,professor_last_name:null,semester:null,academic_year:null,
    members: [
      { user_id: 'self', name: 'You', status: 'accepted', role: 'owner', study_role: null },
      { user_id: 'peer', name: 'Peer', status: 'accepted', role: 'member', study_role: null },
    ],
    availability: [
      { user_id: 'self', day: index ? 'Tuesday' : 'Monday', start_minute: 600, end_minute: 720 },
      { user_id: 'peer', day: 'Wednesday', start_minute: 780, end_minute: 840 },
    ], tasks: [],
  }))
  const api: StudyGroupApi = { list: vi.fn(async () => structuredClone(groups)), create: vi.fn(), candidates:vi.fn(async()=>[]),invite:vi.fn(),respond: vi.fn(), saveAvailability: vi.fn(), setMemberRole: vi.fn(), addTask: vi.fn(), setTaskComplete: vi.fn(), deleteTask: vi.fn(), leave: vi.fn() }
  const classmatesApi: ClassmateApi = vi.fn(async () => [])
  return { api, classmatesApi }
}
function ownAvailability() {
  return within(screen.getByRole('heading', { name: 'Your availability' }).closest('section')!)
}

test('background group refresh retains unsaved availability; group/account changes load their own windows', async () => {
  const { api, classmatesApi } = fixture()
  const timer = vi.spyOn(window, 'setInterval')
  const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
  const props = { courses: [], api, classmatesApi, onGoToCourses: vi.fn() }
  const { rerender } = render(<StudyGroups {...props} userId="self" />)
  fireEvent.click(await screen.findByRole('button', { name: /Alpha/ }))
  expect(within(ownAvailability().getByRole('list')).getByText('Monday')).toBeInTheDocument()
  fireEvent.click(ownAvailability().getByRole('button', { name: 'Remove' }))
  expect(ownAvailability().queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument()
  try {
    await act(async () => { const refresh = timer.mock.calls.find(call => call[1] === 15_000)![0]; if (typeof refresh === 'function') refresh() })
    expect(api.list).toHaveBeenCalledTimes(2)
    expect(ownAvailability().queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument()
  } finally { timer.mockRestore(); visibility.mockRestore() }
  fireEvent.click(screen.getByRole('button',{name:/Your groups/}));fireEvent.click(screen.getByRole('button', { name: /Beta/ }))
  expect(within(ownAvailability().getByRole('list')).getByText('Tuesday')).toBeInTheDocument()
  rerender(<StudyGroups {...props} userId="peer" />)
  expect(within(ownAvailability().getByRole('list')).getByText('Wednesday')).toBeInTheDocument()
  expect(within(ownAvailability().getByRole('list')).queryByText('Tuesday')).not.toBeInTheDocument()
  expect(api.saveAvailability).not.toHaveBeenCalled()
})

test('retry transitions failed group load to loading and restores the list after success', async () => {
  const { api, classmatesApi } = fixture()
  vi.mocked(api.list).mockRejectedValueOnce(Error('Offline'))
  render(<StudyGroups userId="self" courses={[]} api={api} classmatesApi={classmatesApi} onGoToCourses={vi.fn()} />)
  await screen.findByText('Groups could not be refreshed.')
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
  await screen.findByRole('button', { name: /Alpha/ })
  await waitFor(() => expect(screen.queryByText('Groups could not be refreshed.')).not.toBeInTheDocument())
})

function scrollFrames() {
  let id = 0
  const frames = new Map<number, FrameRequestCallback>()
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { frames.set(++id, callback); return id })
  vi.stubGlobal('cancelAnimationFrame', (frame: number) => { frames.delete(frame) })
  return { frames, flush() { act(() => { for (const [id, callback] of [...frames]) { frames.delete(id); callback(0) } }) } }
}

test('scrolls rendered details for each newly selected group without scrolling again on edits, re-selection or background refresh', async () => {
  const { api, classmatesApi } = fixture(), { frames, flush } = scrollFrames()
  const timer = vi.spyOn(window, 'setInterval')
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })))
  render(<StudyGroups userId="self" courses={[]} api={api} classmatesApi={classmatesApi} onGoToCourses={vi.fn()} />)
  const alpha = await screen.findByRole('button', { name: /Alpha/ })
  expect(frames.size).toBe(0)
  fireEvent.click(alpha)
  const panel = screen.getByRole('heading', { name: 'Alpha' }).closest('section')!
  const scroll = vi.fn(); panel.scrollIntoView = scroll
  vi.spyOn(panel, 'getBoundingClientRect').mockReturnValue({ top: 1500, bottom: 3500, height: 2000 } as DOMRect)
  vi.spyOn(panel.querySelector('.study-detail-header')!, 'getBoundingClientRect').mockReturnValue({ top: 1500, bottom: 1600, height: 100 } as DOMRect)
  expect(frames.size).toBe(1); expect(scroll).not.toHaveBeenCalled()
  flush(); expect(scroll).toHaveBeenCalledOnce()
  fireEvent.click(screen.getByRole('button',{name:/Your groups/}));fireEvent.click(screen.getByRole('button', { name: /Beta/ }))
  const nextPanel=screen.getByRole('heading',{name:'Beta'}).closest('section')!;nextPanel.scrollIntoView=scroll
  vi.spyOn(nextPanel,'getBoundingClientRect').mockReturnValue({top:1500,bottom:3500,height:2000} as DOMRect)
  vi.spyOn(nextPanel.querySelector('.study-detail-header')!,'getBoundingClientRect').mockReturnValue({top:1500,bottom:1600,height:100} as DOMRect)
  flush(); expect(scroll).toHaveBeenCalledTimes(2)
  expect(scroll).toHaveBeenLastCalledWith({ block: 'start', behavior: 'smooth' })
  fireEvent.click(screen.getByRole('button',{name:'Tasks & notes'}));fireEvent.click(screen.getByRole('button',{name:/Add note/}))
  fireEvent.change(screen.getByLabelText('Task or note'), { target: { value: 'Unsaved task' } })
  await act(async () => { const refresh = timer.mock.calls.find(call => call[1] === 15_000)![0]; if (typeof refresh === 'function') refresh() })
  expect(frames.size).toBe(0); expect(scroll).toHaveBeenCalledTimes(2)
  expect(screen.getByLabelText('Task or note')).toHaveValue('Unsaved task')
})

test('skips visible detail headings but scrolls headings obscured by a sticky header with reduced motion', async () => {
  const { api, classmatesApi } = fixture(), { flush } = scrollFrames()
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })))
  render(<><header className="site-header" style={{ position: 'sticky', top: 0 }}>Navigation</header><StudyGroups userId="self" courses={[]} api={api} classmatesApi={classmatesApi} onGoToCourses={vi.fn()}/></>)
  vi.spyOn(document.querySelector('.site-header')!, 'getBoundingClientRect').mockReturnValue({ top: 0, bottom: 88, height: 88 } as DOMRect)
  fireEvent.click(await screen.findByRole('button', { name: /Alpha/ }))
  const panel = screen.getByRole('heading', { name: 'Alpha' }).closest('section')!
  const scroll = vi.fn(); panel.scrollIntoView = scroll
  vi.spyOn(panel, 'getBoundingClientRect').mockReturnValue({ top: 120, bottom: 2120, height: 2000 } as DOMRect)
  vi.spyOn(panel.querySelector('.study-detail-header')!, 'getBoundingClientRect').mockReturnValue({ top: 120, bottom: 220, height: 100 } as DOMRect)
  flush(); expect(scroll).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button',{name:/Your groups/}));fireEvent.click(screen.getByRole('button', { name: /Beta/ }))
  const nextPanel=screen.getByRole('heading',{name:'Beta'}).closest('section')!;nextPanel.scrollIntoView=scroll
  vi.spyOn(nextPanel,'getBoundingClientRect').mockReturnValue({ top: 40, bottom: 2040, height: 2000 } as DOMRect)
  vi.spyOn(nextPanel.querySelector('.study-detail-header')!,'getBoundingClientRect').mockReturnValue({ top: 40, bottom: 140, height: 100 } as DOMRect)
  flush()
  expect(scroll).toHaveBeenCalledWith({ block: 'start', behavior: 'instant' })
  expect(nextPanel.style.scrollMarginTop).toBe('104px')
})

test.each([
 {canInvite:false,actor:'self',target:'self'}, {canInvite:true,actor:'self',target:'self'},
 {canInvite:false,actor:'self',target:'peer'}, {canInvite:true,actor:'self',target:'peer'},
 {canInvite:false,actor:'peer',target:'peer'}, {canInvite:true,actor:'peer',target:'peer'},
])('role permissions and independent saving state: %j',async ({canInvite,actor,target})=>{
 const {api,classmatesApi}=fixture();const rows=await api.list();rows[0].can_invite=canInvite;vi.mocked(api.list).mockResolvedValue(rows)
 let finish!:()=>void;vi.mocked(api.setMemberRole).mockImplementation(()=>new Promise<void>(resolve=>{finish=resolve}))
 render(<StudyGroups userId={actor} courses={[]} api={api} classmatesApi={classmatesApi} onGoToCourses={vi.fn()}/>)
 fireEvent.click(await screen.findByRole('button',{name:/Alpha/}));fireEvent.click(ownAvailability().getByRole('button',{name:'Remove'}))
 fireEvent.click(screen.getByRole('button',{name:'Members',exact:true}))
 expect(screen.getAllByRole('combobox')).toHaveLength(actor==='self'?2:1)
 expect(screen.getByText('Creator')).toBeVisible()
 const targetRow=screen.getByText(target===actor?(actor==='self'?'You (you)':'Peer (you)'):'Peer',{selector:'strong'}).closest('.study-member-row')!
 if(actor==='peer')expect(document.querySelector('#study-role-Alpha-self')).toBeNull()
 fireEvent.change(within(targetRow as HTMLElement).getByRole('combobox'),{target:{value:'Researcher'}})
 expect(api.setMemberRole).toHaveBeenCalledWith('Alpha',target,'Researcher');expect(screen.getByText('Saving role...')).toBeVisible()
 fireEvent.click(screen.getByRole('button',{name:'Availability',exact:true}))
 expect(ownAvailability().getByRole('button',{name:'Save my availability'})).toBeDisabled()
 expect(ownAvailability().queryByRole('button',{name:/Saving/})).toBeNull()
 await act(async()=>finish())
 expect(ownAvailability().getByRole('button',{name:'Save my availability'})).toBeEnabled()
 expect(ownAvailability().queryByRole('button',{name:'Remove'})).toBeNull()
 expect(api.saveAvailability).not.toHaveBeenCalled()
})

test('success feedback expires and is cleared on section and homepage navigation',async()=>{
 const {api,classmatesApi}=fixture()
 render(<StudyGroups userId="self" courses={[]} api={api} classmatesApi={classmatesApi} onGoToCourses={vi.fn()}/> )
 fireEvent.click(await screen.findByRole('button',{name:/Alpha/}));fireEvent.click(ownAvailability().getByRole('button',{name:'Save my availability'}))
 await screen.findByText('Availability saved.')
 fireEvent.click(screen.getByRole('button',{name:'Members',exact:true}));expect(screen.queryByText('Availability saved.')).toBeNull()
 fireEvent.click(screen.getByRole('button',{name:'Availability',exact:true}));expect(screen.queryByText('Availability saved.')).toBeNull()
 vi.useFakeTimers()
 try{await act(async()=>fireEvent.click(ownAvailability().getByRole('button',{name:'Save my availability'})));expect(screen.getByText('Availability saved.')).toBeVisible();await act(async()=>vi.advanceTimersByTime(4001));expect(screen.queryByText('Availability saved.')).toBeNull()}finally{vi.useRealTimers()}
 fireEvent.click(ownAvailability().getByRole('button',{name:'Save my availability'}));await screen.findByText('Availability saved.')
 fireEvent.click(screen.getByRole('button',{name:/Your groups/}));expect(screen.queryByText('Availability saved.')).toBeNull()
})

test('pending note creation prevents duplicate submission and retains its modal draft on failure',async()=>{
 const {api,classmatesApi}=fixture();let reject!:(error:Error)=>void
 vi.mocked(api.addTask).mockImplementation(()=>new Promise<string>((_,no)=>{reject=no}))
 render(<StudyGroups userId="self" courses={[]} api={api} classmatesApi={classmatesApi} onGoToCourses={vi.fn()}/> )
 fireEvent.click(await screen.findByRole('button',{name:/Alpha/}));fireEvent.click(screen.getByRole('button',{name:'Tasks & notes'}));fireEvent.click(screen.getByRole('button',{name:/Add note/}))
 const modal=screen.getByRole('dialog'),title=screen.getByLabelText('Task or note')
 fireEvent.change(title,{target:{value:'Keep my note draft'}})
 fireEvent.submit(title.closest('form')!);fireEvent.submit(title.closest('form')!)
 expect(api.addTask).toHaveBeenCalledTimes(1);expect(screen.getByRole('button',{name:'Close note creation'})).toBeDisabled()
 fireEvent(modal,new Event('cancel',{cancelable:true}));expect(modal).toHaveAttribute('open')
 await act(async()=>reject(Error("Couldn't post your note. Please try again.")))
 expect(within(modal).getByRole('alert')).toHaveTextContent("Couldn't post your note")
 expect(title).toHaveValue('Keep my note draft');expect(screen.getByRole('button',{name:'Post note'})).toBeEnabled()
 fireEvent.click(screen.getByRole('button',{name:'Cancel'}));expect(screen.queryByRole('dialog')).toBeNull()
})

test.each([1,2])('valid meeting matches have a dedicated success presentation (%i windows)',async count=>{
 const {api,classmatesApi}=fixture();const rows=await api.list()
 rows[0].availability=['self','peer'].flatMap(user_id=>[{user_id,day:'Monday' as const,start_minute:600,end_minute:720},...(count===2?[{user_id,day:'Tuesday' as const,start_minute:600,end_minute:720}]:[])])
 vi.mocked(api.list).mockResolvedValue(rows)
 render(<StudyGroups userId="self" courses={[]} api={api} classmatesApi={classmatesApi} onGoToCourses={vi.fn()}/> )
 fireEvent.click(await screen.findByRole('button',{name:/Alpha/}))
 expect(screen.getByRole('heading',{name:"It's a match!"})).toBeVisible()
 expect(screen.queryByText(/Everyone is available during/)).toBeNull()
 expect(screen.queryByText('Find shared weekly windows for your next study session.')).toBeNull()
 const duration=screen.getByRole('textbox',{name:'Meeting length'})
 expect(duration.parentElement?.querySelector('#meeting-length-help')).toHaveTextContent('e.g., 45 min or 1 hr 30 min.')
 expect(document.querySelectorAll('.study-match-results li')).toHaveLength(count)
 expect(screen.getByText('2 of 2 members have shared availability.')).toBeVisible()
 fireEvent.change(screen.getByLabelText('Meeting length'),{target:{value:'200'}})
 expect(screen.queryByText("It's a match!")).toBeNull();expect(screen.getByRole('heading',{name:'No matching times yet'})).toBeVisible();expect(screen.getByText(/shorter than your requested meeting/)).toBeVisible()
 fireEvent.change(screen.getByLabelText('Meeting length'),{target:{value:'0'}})
 expect(screen.getByRole('alert')).toHaveTextContent('1 minute to 24 hours');expect(document.querySelector('.study-match-results')).toBeNull()
})

test('missing availability remains distinct from fully shared non-overlapping times',async()=>{
 const {api,classmatesApi}=fixture();const rows=await api.list();rows[0].availability=rows[0].availability.filter(window=>window.user_id==='self');vi.mocked(api.list).mockResolvedValue(rows)
 render(<StudyGroups userId="self" courses={[]} api={api} classmatesApi={classmatesApi} onGoToCourses={vi.fn()}/> )
 fireEvent.click(await screen.findByRole('button',{name:/Alpha/}))
 expect(screen.getByRole('heading',{name:'Waiting for availability'})).toBeVisible();expect(screen.getByText('1 of 2 members have shared availability.')).toBeVisible();expect(screen.getByText('Still waiting for Peer.')).toBeVisible()
 expect(document.querySelector('.study-match-results')).toBeNull();expect(screen.queryByText('No matching times yet')).toBeNull()
})

test('flexible durations normalize on blur and filter matches without changing scheduling',async()=>{
 const {api,classmatesApi}=fixture();const rows=await api.list()
 rows[0].professor_first_name='shuai';rows[0].professor_last_name='mu'
 rows[0].availability=['self','peer'].map(user_id=>({user_id,day:'Monday' as const,start_minute:600,end_minute:720}))
 vi.mocked(api.list).mockResolvedValue(rows)
 render(<StudyGroups userId="self" courses={[]} api={api} classmatesApi={classmatesApi} onGoToCourses={vi.fn()}/> )
 fireEvent.click(await screen.findByRole('button',{name:/Alpha/}))
 expect(screen.getByText(/Shuai Mu/)).toBeVisible();expect(rows[0].professor_first_name).toBe('shuai')
 const input=screen.getByRole('textbox',{name:'Meeting length'})
 expect(screen.getByText('e.g., 45 min or 1 hr 30 min.')).toBeVisible()
 for(const [value,normalized] of [['45','45 min'],['90','1 hr 30 min'],['2 hrs','2 hrs']]){
  fireEvent.change(input,{target:{value}});expect(screen.getByText("It's a match!")).toBeVisible();fireEvent.blur(input);expect(input).toHaveValue(normalized)
 }
 fireEvent.change(input,{target:{value:'2h 15m'}});expect(screen.queryByText("It's a match!")).toBeNull();expect(screen.getByText('No matching times yet')).toBeVisible()
 fireEvent.blur(input);expect(input).toHaveValue('2 hrs 15 min')
 for(const value of ['','1 hr 30','25h','0']){fireEvent.change(input,{target:{value}});expect(input).toHaveAttribute('aria-invalid','true');expect(screen.queryByText("It's a match!")).toBeNull();expect(screen.getByRole('alert')).toHaveTextContent('1 minute to 24 hours');fireEvent.blur(input);expect(input).toHaveValue(value)}
 fireEvent.change(input,{target:{value:'1h30m'}});fireEvent.blur(input);expect(input).toHaveValue('1 hr 30 min');expect(screen.getByText("It's a match!")).toBeVisible()
 expect(screen.getByText('Use either 12-hour or 24-hour time (e.g., 2:30 PM or 14:30).')).toBeVisible()
 expect(api.saveAvailability).not.toHaveBeenCalled()
})

test('secondary Leave group button preserves the lone creator confirmation and cancellation',async()=>{
 const {api,classmatesApi}=fixture();const rows=await api.list();rows[0].members=rows[0].members.filter(member=>member.user_id==='self');vi.mocked(api.list).mockResolvedValue(rows)
 const confirm=vi.spyOn(window,'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
 try{
  render(<StudyGroups userId="self" courses={[]} api={api} classmatesApi={classmatesApi} onGoToCourses={vi.fn()}/> )
  fireEvent.click(await screen.findByRole('button',{name:/Alpha/}))
  const leave=screen.getByRole('button',{name:'Leave group'});expect(screen.queryByLabelText('Group options')).toBeNull();expect(leave.querySelector('svg')).toHaveAttribute('aria-hidden','true')
  fireEvent.click(leave);expect(confirm).toHaveBeenCalledTimes(1);expect(api.leave).not.toHaveBeenCalled()
  fireEvent.click(leave);await waitFor(()=>expect(api.leave).toHaveBeenCalledWith('Alpha',expect.any(String)))
 }finally{confirm.mockRestore()}
})
