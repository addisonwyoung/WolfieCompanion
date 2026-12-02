import { afterEach, expect, test, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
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

function deferred<T>() {
  let resolve!: (value: T) => void, reject!: (error: Error) => void
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}

test('daily briefing shows only the nearest upcoming coursework and respects campus time', async () => {
  clock()
  const service = api([
    item('Later', '2026-12-07'), item('Outside the week', '2026-12-08'),
    item('Overdue today', '2026-12-01', '11:00'), item('Completed', '2026-12-01', null, '2026-12-01T16:00:00Z'),
    item('Today paper', '2026-12-01'),
  ])
  const navigate = vi.fn()
  render(<DashboardWelcome userId="a" name="Addison" api={service} courses={course} onViewCoursework={navigate} />)
  expect(screen.getByRole('heading', { name: 'Welcome, Addison' })).toBeInTheDocument()
  fireEvent.click(await screen.findByRole('button', { name: 'Today paper' }))
  expect(navigate).toHaveBeenCalledOnce()
  expect(screen.queryByText(/\d+ upcoming items?/)).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Later' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Outside the week' })).not.toBeInTheDocument()
  expect(screen.queryByText('Completed')).not.toBeInTheDocument()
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
  expect(screen.getByRole('heading', { name: 'Welcome, Addison' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Dismiss welcome summary' })).not.toBeInTheDocument()
  await screen.findByRole('heading', { name: "You're all caught up!" })
})

test('load errors never pretend there are zero deadlines and can be retried', async () => {
  clock()
  const load = vi.fn().mockRejectedValueOnce(Error('offline')).mockResolvedValue([])
  render(<DashboardWelcome userId="a" name="Addison" api={{ load } as unknown as AcademicApi} courses={course} onViewCoursework={vi.fn()} />)
  await screen.findByRole('alert')
  expect(screen.queryByRole('heading', { name: "You're all caught up!" })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Retry coursework summary' }))
  await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
  expect(screen.getByRole('button', { name: 'View coursework' })).toBeInTheDocument()
})

test.each([false, true])('successful coursework including empty=%s stays visible during focus and online refreshes', async empty => {
  clock()
  const initial = deferred<AcademicItem[]>(), focus = deferred<AcademicItem[]>(), online = deferred<AcademicItem[]>()
  const load = vi.fn().mockReturnValueOnce(initial.promise).mockReturnValueOnce(focus.promise).mockReturnValueOnce(online.promise)
  const navigate = vi.fn()
  render(<DashboardWelcome userId="a" name="Addison" api={{ load } as unknown as AcademicApi} courses={course} onViewCoursework={navigate} />)
  expect(screen.getByRole('status')).toHaveTextContent('Loading your coursework...')
  await act(async () => initial.resolve(empty ? [] : [item('Original work', '2026-12-03')]))
  const summary = empty ? screen.getByRole('heading', { name: "You're all caught up!" }) : screen.getByRole('button', { name: 'Original work' })
  expect(load).toHaveBeenCalledTimes(1)

  fireEvent.focus(window)
  await waitFor(() => expect(load).toHaveBeenCalledTimes(2))
  expect(summary).toBeVisible()
  expect(screen.queryByText('Loading your coursework...')).not.toBeInTheDocument()
  expect(summary.closest('[aria-busy]')).toHaveAttribute('aria-busy', 'true')
  fireEvent.click(screen.getByRole('button', { name: 'View coursework' }))
  expect(navigate).toHaveBeenCalledOnce()
  await act(async () => focus.resolve([item('Fresh work', '2026-12-02')]))
  const fresh = screen.getByRole('button', { name: 'Fresh work' })
  expect(screen.queryByRole('button', { name: 'Original work' })).not.toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: "You're all caught up!" })).not.toBeInTheDocument()
  expect(fresh.closest('[aria-busy]')).toHaveAttribute('aria-busy', 'false')

  fireEvent.online(window)
  await waitFor(() => expect(load).toHaveBeenCalledTimes(3))
  expect(screen.getByRole('button', { name: 'Fresh work' })).toBe(fresh)
  expect(screen.queryByText('Loading your coursework...')).not.toBeInTheDocument()
  await act(async () => online.resolve([]))
  expect(screen.getByRole('heading', { name: "You're all caught up!" })).toBeVisible()
  expect(fresh).not.toBeInTheDocument()
  expect(load).toHaveBeenCalledTimes(3)
})

test('background refresh failure retains the summary with an accessible error and retry', async () => {
  clock()
  const refresh = deferred<AcademicItem[]>(), retry = deferred<AcademicItem[]>()
  const load = vi.fn().mockResolvedValueOnce([item('Saved work', '2026-12-02')]).mockReturnValueOnce(refresh.promise).mockReturnValueOnce(retry.promise)
  render(<DashboardWelcome userId="a" name="Addison" api={{ load } as unknown as AcademicApi} courses={course} onViewCoursework={vi.fn()} />)
  const saved = await screen.findByRole('button', { name: 'Saved work' })
  fireEvent.focus(window)
  await waitFor(() => expect(load).toHaveBeenCalledTimes(2))
  await act(async () => refresh.reject(Error('Offline')))
  expect(screen.getByRole('alert')).toHaveTextContent("We couldn't load your coursework.")
  expect(saved).toBeVisible()
  expect(screen.queryByRole('heading', { name: "You're all caught up!" })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Retry coursework summary' }))
  await waitFor(() => expect(load).toHaveBeenCalledTimes(3))
  expect(saved).toBeVisible()
  expect(screen.queryByText('Loading your coursework...')).not.toBeInTheDocument()
  await act(async () => retry.resolve([item('Updated work', '2026-12-03')]))
  expect(screen.getByRole('button', { name: 'Updated work' })).toBeVisible()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

test('account-keyed remounts discard cached coursework and ignore late responses from the old account', async () => {
  clock()
  const oldRefresh = deferred<AcademicItem[]>(), nextLoad = deferred<AcademicItem[]>()
  const loadA = vi.fn().mockResolvedValueOnce([item('Private A work', '2026-12-02')]).mockReturnValueOnce(oldRefresh.promise)
  const loadB = vi.fn(() => nextLoad.promise)
  const serviceA = { load: loadA } as unknown as AcademicApi, serviceB = { load: loadB } as unknown as AcademicApi
  const view = render(<DashboardWelcome key="a" userId="a" name="Addison" api={serviceA} courses={course} onViewCoursework={vi.fn()} />)
  await screen.findByRole('button', { name: 'Private A work' })
  fireEvent.focus(window)
  await waitFor(() => expect(loadA).toHaveBeenCalledTimes(2))
  view.rerender(<DashboardWelcome key="b" userId="b" name="Blair" api={serviceB} courses={course} onViewCoursework={vi.fn()} />)
  expect(screen.queryByText('Private A work')).not.toBeInTheDocument()
  expect(screen.getByRole('status')).toHaveTextContent('Loading your coursework...')
  await act(async () => oldRefresh.resolve([item('Late A work', '2026-12-02')]))
  expect(screen.queryByText('Late A work')).not.toBeInTheDocument()
  expect(screen.getByRole('status')).toHaveTextContent('Loading your coursework...')
  await act(async () => nextLoad.resolve([item('Private B work', '2026-12-03')]))
  expect(screen.getByRole('button', { name: 'Private B work' })).toBeVisible()

  view.rerender(<></>) // The signed-out app unmounts the account workspace.
  expect(screen.queryByText('Private B work')).not.toBeInTheDocument()
  const newSession = deferred<AcademicItem[]>()
  loadB.mockReturnValueOnce(newSession.promise)
  view.rerender(<DashboardWelcome key="b" userId="b" name="Blair" api={serviceB} courses={course} onViewCoursework={vi.fn()} />)
  expect(screen.queryByText('Private B work')).not.toBeInTheDocument()
  expect(screen.getByRole('status')).toHaveTextContent('Loading your coursework...')
  await act(async () => newSession.resolve([]))
  expect(screen.getByRole('heading', { name: "You're all caught up!" })).toBeVisible()
})
