import { useEffect, useState } from 'react'
import type { AcademicApi } from './academicItems'
import { campusZone, compareItems, itemGroup } from './academicItems'
import type { SavedCourse } from './account'
import { readableDeadline } from './dateTime'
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
  return <section className="dashboard-welcome" aria-labelledby="dashboard-welcome-heading">
    <p className="dashboard-welcome-date">{new Intl.DateTimeFormat('en-US', { timeZone: campusZone, weekday: 'long', month: 'long', day: 'numeric' }).format(now)}</p>
    <h1 id="dashboard-welcome-heading">Welcome back{name.trim() ? `, ${name.trim()}` : ''}.</h1>
    {state.status === 'loading' && <p className="dashboard-briefing" role="status">Loading your coursework…</p>}
    {state.status === 'error' && <div className="dashboard-briefing" role="alert"><p>We couldn’t load your coursework.</p><button type="button" onClick={state.retry}>Retry coursework summary</button></div>}
    {state.status === 'success' && <>
      <p className="dashboard-briefing">{next ? <>You have <strong>{pending.length} upcoming {pending.length === 1 ? 'item' : 'items'}</strong>, with <button type="button" className="dashboard-deadline-link" onClick={() => onViewCoursework(next.id)}>{next.title}</button>{course ? ` (${course.code})` : ''} due next on <strong>{readableDeadline(next.due_date, next.due_time)}{next.due_time ? ' ET' : ''}</strong>.</> : 'No upcoming deadlines. You’re all caught up.'}</p>
      <button type="button" className="dashboard-coursework-link" onClick={() => onViewCoursework()}>View coursework <span aria-hidden="true">→</span></button>
    </>}
  </section>
}
