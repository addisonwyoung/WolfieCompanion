import { afterEach, expect, test, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import DashboardWelcome from '../src/DashboardWelcome'
import type { AcademicApi, AcademicItem } from '../src/academicItems'
import type { SavedCourse } from '../src/account'

afterEach(() => { sessionStorage.clear(); vi.useRealTimers() })
const course = [{ id: 'cse-416', databaseId: 'course-id', code: 'CSE 416' }] as SavedCourse[]
function item(id: string, due_date: string, due_time: string | null = null, completed_at: string | null = null): AcademicItem {
  return { id, title: id, user_course_id: 'course-id', due_date, due_time, completed_at, type: 'assignment', notes: null, location: null }
}
function api(items: AcademicItem[]) { return { load: vi.fn(async () => items) } as unknown as AcademicApi }
function clock() { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-01T17:00:00Z')) }

test('daily briefing counts all upcoming coursework and respects campus time', async () => {
  clock()
  const service = api([
    item('Later', '2026-12-07'), item('Outside the week', '2026-12-08'),
    item('Overdue today', '2026-12-01', '11:00'), item('Completed', '2026-12-01', null, '2026-12-01T16:00:00Z'),
    item('Today paper', '2026-12-01'),
  ])
  const navigate = vi.fn()
  render(<DashboardWelcome userId="a" name="Addison" api={service} courses={course} onViewCoursework={navigate} />)
  expect(screen.getByRole('heading', { name: 'Welcome back, Addison.' })).toBeInTheDocument()
  fireEvent.click(await screen.findByRole('button', { name: 'Today paper' }))
  expect(navigate).toHaveBeenCalledOnce()
  expect(screen.getByText('3 upcoming items')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'View coursework' }))
  expect(navigate).toHaveBeenLastCalledWith()
  expect(screen.queryByText('Overdue today')).not.toBeInTheDocument()
  vi.setSystemTime(new Date('2026-12-02T05:00:00Z'))
  fireEvent.focus(window)
  await screen.findByRole('button', { name: 'Later' })
  expect(service.load).toHaveBeenCalledTimes(2)
})

test('previous dismissal cannot hide the banner and there is no close button', async () => {
  clock()
  sessionStorage.setItem('wolfie:welcome-dismissed:a', '1')
  render(<DashboardWelcome userId="a" name="Addison" api={api([])} courses={course} onViewCoursework={vi.fn()} />)
  expect(screen.getByRole('heading', { name: 'Welcome back, Addison.' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Dismiss welcome summary' })).not.toBeInTheDocument()
  await screen.findByText('No upcoming deadlines. You’re all caught up.')
})

test('load errors never pretend there are zero deadlines and can be retried', async () => {
  clock()
  const load = vi.fn().mockRejectedValueOnce(Error('offline')).mockResolvedValue([])
  render(<DashboardWelcome userId="a" name="Addison" api={{ load } as unknown as AcademicApi} courses={course} onViewCoursework={vi.fn()} />)
  await screen.findByRole('alert')
  expect(screen.queryByText('No upcoming deadlines. You’re all caught up.')).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Retry coursework summary' }))
  await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
  expect(screen.getByRole('button', { name: 'View coursework' })).toBeInTheDocument()
})
