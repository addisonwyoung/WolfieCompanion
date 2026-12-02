import { useEffect, useState } from 'react'
import type { AcademicApi } from './academicItems'
import { campusZone, compareItems, itemGroup } from './academicItems'
import type { SavedCourse } from './account'
import { readableDeadline } from './dateTime'
import { DashboardWelcomeArtwork } from './DashboardArtwork'
import { useAcademicItems } from './useAcademicItems'

interface Props { userId: string; name: string; api: AcademicApi; courses: Pick<SavedCourse, 'databaseId' | 'code'>[]; onViewCoursework: (id?: string) => void }

export default function DashboardWelcome({ name, api, courses, onViewCoursework }: Props) {
  const state = useAcademicItems(api)
  const { retry } = state
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const update = () => setNow(new Date())
    const refresh = () => { update(); retry() }
    const timer = window.setInterval(update, 30_000)
    window.addEventListener('focus', refresh)
    window.addEventListener('online', refresh)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh); window.removeEventListener('online', refresh) }
  }, [retry])
  const pending = state.items.filter(item => ['Today', 'Upcoming'].includes(itemGroup(item, now))).sort(compareItems)
  const next = pending[0]
  const course = courses.find(course => course.databaseId === next?.user_course_id)
  const firstName=name.trim().split(/\s+/u)[0]
  const currentYear=new Intl.DateTimeFormat('en-US',{timeZone:campusZone,year:'numeric'}).format(now)
  let deadline=next?readableDeadline(next.due_date,next.due_time):''
  if(next?.due_date.startsWith(`${currentYear}-`))deadline=deadline.replace(`, ${currentYear}`,'')

  return <section className="dashboard-welcome" aria-labelledby="dashboard-welcome-heading">
    <DashboardWelcomeArtwork/>
    <div className="dashboard-welcome-content"><p className="dashboard-welcome-date">{new Intl.DateTimeFormat('en-US', { timeZone: campusZone, weekday: 'long', month: 'long', day: 'numeric' }).format(now)}</p>
    <h1 id="dashboard-welcome-heading">{firstName?`Welcome, ${firstName}`:'Welcome'}</h1>
    <div className="dashboard-coursework-summary" aria-busy={state.status==='loading'}>
    {state.status === 'loading' && !state.hasLoaded && <><p role="status" className="dashboard-loading-message">Loading your coursework...</p><div className="dashboard-summary-footprint" aria-hidden="true"><p className="dashboard-briefing-top"><span>Coming up next</span></p><div className="dashboard-next-item"><span className="dashboard-deadline-link">Upcoming coursework</span></div><p className="dashboard-next-deadline">Deadline</p><span className="dashboard-coursework-link">View coursework</span></div></>}
    {state.status === 'error' && <div role="alert"><p>We couldn't load your coursework.</p><button type="button" onClick={state.retry}>Retry coursework summary</button></div>}
    {state.hasLoaded && <>
      <p className="dashboard-briefing-top"><span>Coming up next</span></p>
      {next ? <><div className="dashboard-next-item"><button type="button" className="dashboard-deadline-link" onClick={() => onViewCoursework(next.id)}>{next.title}</button>{course&&<span className="dashboard-next-course">{course.code}</span>}</div><p className="dashboard-next-deadline">Due {deadline}{next.due_time?' ET':''}</p></> : <><h2 className="dashboard-caught-up">You're all caught up!</h2><p className="dashboard-next-deadline">Your next coursework deadline will appear here.</p></>}
      <button type="button" className="dashboard-coursework-link" onClick={() => onViewCoursework()}>View coursework <span aria-hidden="true">{'\u2192'}</span></button>
    </>}
    </div></div>
  </section>
}
