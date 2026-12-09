import './academicDialogSupport'
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import Friends from '../src/Friends'
import { useFriendships } from '../src/useFriendships'
import { useCourseRecommendations } from '../src/useCourseRecommendations'
import type { DiscoverableStudent, FriendApi, FriendRelationship } from '../src/friendshipApi'
import type { CourseRecommendation, RecommendationApi } from '../src/courseRecommendations'

const peer = { student_id: 'peer', name: 'Peer', major: null, has_shared_avatar: false }
const candidate: CourseRecommendation = { ...peer, year: null, interests: null, residence_status: null, shared_courses: ['CSE 310'] }
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>(yes => { resolve = yes })
  return { promise, resolve }
}
function fixture(initial: FriendRelationship['relationship'] = 'accepted') {
  let relationship = initial
  const callbacks: Array<(payload: { new: object; old: object }) => void> = []
  const channel = { on: vi.fn((_event, _filter, callback) => { callbacks.push(callback); return channel }), subscribe: vi.fn(() => channel) }
  const client = { channel: () => channel, removeChannel: vi.fn() } as unknown as SupabaseClient
  const api: FriendApi = {
    inbox: vi.fn(async () => relationship === 'incoming_pending' ? [{ request_id: 'request', sender_id: 'peer', sender_name: 'Peer', sender_major: null, created_at: '' }] : []),
    friends: vi.fn(async () => relationship === 'accepted' ? [peer] : []),
    relationships: vi.fn(async () => [{ student_id: 'peer', relationship, request_id: 'request' }]),
    directory: vi.fn(async () => [{ ...peer, relationship }]),
    unfriend: vi.fn(async () => { relationship = 'none' }),
    send: vi.fn(async () => { relationship = 'outgoing_pending'; return 'request' }),
    sendToStudent: vi.fn(async () => { relationship = 'outgoing_pending'; return 'request' }),
    respond: vi.fn(async (_id, action) => { relationship = action === 'accept' ? 'accepted' : 'declined' }),
    profile: vi.fn(async () => null), picture: vi.fn(async () => new Blob()),
  }
  const recommend: RecommendationApi = vi.fn(async () => relationship === 'accepted' ? [] : [candidate])
  function View({ actor = 'self' }: { actor?: string }) {
    const state = useFriendships(api, client, actor, 'CSE 310', '01', 'Ada', 'Lovelace')
    const recommendations = useCourseRecommendations(recommend, actor, 'CSE 310', '01', 'Ada', 'Lovelace', state.refreshVersion)
    return <>
      <output data-testid="recommendations">{recommendations.status}:{recommendations.candidates.map(row => row.student_id).join()}</output>
      <output data-testid="inbox">{state.inbox.status}:{state.incomingCount}</output>
      <button onClick={() => void state.unfriend('peer')}>Unfriend</button>
      <button onClick={() => void state.send('CSE 310', '01', 'Ada', 'Lovelace', 'peer')}>Course send</button>
      <button onClick={() => void state.respond('request', 'accept')}>Accept</button>
      <button onClick={() => void state.respond('request', 'decline')}>Decline</button>
      <Friends key={actor} api={api} friends={state.friends} busyIds={state.busyIds} onRetry={state.retry} onViewProfile={vi.fn()} onUnfriend={state.unfriend} onOpenRequests={vi.fn()} relationshipById={state.relationshipById} refreshVersion={state.refreshVersion} onRequestSent={state.requestSent} />
    </>
  }
  return { api, recommend, View, callbacks, setRelationship: (value: typeof relationship) => { relationship = value } }
}
function openDirectory() {
  fireEvent.click(screen.getByRole('button', { name: 'Friends' }))
  fireEvent.click(screen.getByRole('button', { name: 'Add a Friend' }))
}

test('unfriend and its realtime echo retain remaining friends, search, and the open modal while rejecting older reads', async () => {
  const f = fixture()
  const remaining = { ...peer, student_id: 'remaining', name: 'Remaining Peer' }
  vi.mocked(f.api.friends).mockResolvedValueOnce([peer, remaining])
  render(<f.View />)
  fireEvent.click(screen.getByRole('button', { name: 'Friends' }))
  await screen.findByText('Remaining Peer')
  const dialog = screen.getByRole('dialog', { name: 'Friends' })
  const row = screen.getByText('Remaining Peer').closest('li')
  const search = screen.getByRole('searchbox', { name: 'Search friends' })
  fireEvent.change(search, { target: { value: 'Peer' } })
  const older = deferred<typeof peer[]>(), current = deferred<typeof peer[]>()
  vi.mocked(f.api.friends).mockImplementationOnce(() => older.promise).mockImplementationOnce(() => current.promise)
  fireEvent.click(screen.getByText('Unfriend'))
  await waitFor(() => expect(f.api.friends).toHaveBeenCalledTimes(2))
  expect(screen.queryByText('Peer')).not.toBeInTheDocument()
  act(() => f.callbacks[1]({ new: {}, old: { user_id: 'self', friend_id: 'peer' } }))
  await waitFor(() => expect(f.api.friends).toHaveBeenCalledTimes(3))
  expect(screen.getByRole('dialog', { name: 'Friends' })).toBe(dialog)
  expect(dialog).toHaveAttribute('open')
  expect(row).toBeInTheDocument()
  expect(screen.getByRole('searchbox', { name: 'Search friends' })).toBe(search)
  expect(search).toHaveValue('Peer')
  expect(screen.queryByText('Loading friends…')).not.toBeInTheDocument()
  await act(async () => older.resolve([peer, remaining]))
  expect(screen.queryByText('Peer')).not.toBeInTheDocument()
  expect(row).toBeInTheDocument()
  await act(async () => current.resolve([remaining]))
  expect(row).toBeInTheDocument()
  expect(search).toHaveValue('Peer')
  expect(f.recommend).toHaveBeenCalledTimes(3)
})

test.each([false, true])('unfriend updates recommendations and a cached directory, closed=%s', async closed => {
  const f = fixture()
  render(<f.View />)
  await waitFor(() => expect(screen.getByTestId('recommendations')).toHaveTextContent('success:'))
  openDirectory()
  await screen.findByText('No students available to add.')
  if (closed) fireEvent.click(screen.getByRole('button', { name: 'Back to Friends' }))
  const next = deferred<CourseRecommendation[]>()
  vi.mocked(f.recommend).mockImplementationOnce(() => next.promise)
  fireEvent.click(screen.getByText('Unfriend'))
  await waitFor(() => expect(f.recommend).toHaveBeenCalledTimes(2))
  expect(screen.getByTestId('recommendations')).toHaveTextContent('success:')
  if (closed) {
    expect(f.api.directory).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Add a Friend' }))
  }
  await screen.findByRole('button', { name: 'Add Peer as a friend' })
  await act(async () => next.resolve([candidate]))
  expect(screen.getByTestId('recommendations')).toHaveTextContent('success:peer')
  expect(f.api.friends).toHaveBeenCalledTimes(2)
  expect(f.api.directory).toHaveBeenCalledTimes(2)
})

test.each(['Course send', 'directory', 'Accept', 'Decline'] as const)('%s synchronizes all mounted sections', async action => {
  const f = fixture(action === 'Accept' || action === 'Decline' ? 'incoming_pending' : 'none')
  render(<f.View />)
  openDirectory()
  await waitFor(() => expect(f.api.directory).toHaveBeenCalledTimes(1))
  if (action === 'directory') fireEvent.click(await screen.findByRole('button', { name: 'Add Peer as a friend' }))
  else fireEvent.click(screen.getByText(action))
  await waitFor(() => expect(f.recommend).toHaveBeenCalledTimes(2))
  await waitFor(() => expect(f.api.directory).toHaveBeenCalledTimes(2))
  expect(f.api.inbox).toHaveBeenCalledTimes(2)
  expect(f.api.friends).toHaveBeenCalledTimes(2)
  expect(screen.getByTestId('inbox')).toHaveTextContent('success:0')
  if (action === 'Accept') expect(screen.queryByRole('button', { name: 'Add Peer as a friend' })).not.toBeInTheDocument()
  if (action === 'directory' || action === 'Course send') await screen.findByRole('status', { name: 'Friend request sent to Peer' })
})

test('failed mutations do not invalidate other sections', async () => {
  const f = fixture()
  vi.mocked(f.api.unfriend).mockRejectedValueOnce(Error('Offline'))
  render(<f.View />)
  openDirectory()
  await screen.findByText('No students available to add.')
  await act(async () => fireEvent.click(screen.getByText('Unfriend')))
  expect(f.recommend).toHaveBeenCalledTimes(1)
  expect(f.api.directory).toHaveBeenCalledTimes(1)
  expect(f.api.friends).toHaveBeenCalledTimes(1)
})

test('a failed directory send does not refresh other sections and can be retried', async () => {
  const f = fixture('none')
  vi.mocked(f.api.sendToStudent).mockRejectedValueOnce(Error('Offline'))
  render(<f.View />)
  openDirectory()
  fireEvent.click(await screen.findByRole('button', { name: 'Add Peer as a friend' }))
  await screen.findByText('Offline')
  expect(f.recommend).toHaveBeenCalledTimes(1)
  expect(f.api.directory).toHaveBeenCalledTimes(1)
  fireEvent.click(screen.getByRole('button', { name: 'Add Peer as a friend' }))
  await screen.findByRole('status', { name: 'Friend request sent to Peer' })
  await waitFor(() => expect(f.recommend).toHaveBeenCalledTimes(2))
})

test('loaded Add Friend rows and search stay stable during a background refresh', async () => {
  const f = fixture('none')
  render(<f.View />)
  openDirectory()
  const button = await screen.findByRole('button', { name: 'Add Peer as a friend' })
  const row = button.closest('li')
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Peer' } })
  const read = deferred<DiscoverableStudent[]>()
  vi.mocked(f.api.directory).mockImplementationOnce(() => read.promise)
  fireEvent.click(screen.getByText('Course send'))
  await waitFor(() => expect(f.api.directory).toHaveBeenCalledTimes(2))
  expect(screen.getByRole('searchbox')).toHaveValue('Peer')
  expect(screen.getByText('Peer')).toBeInTheDocument()
  expect(screen.queryByText('Loading students…')).not.toBeInTheDocument()
  expect(row).toBeInTheDocument()
  await act(async () => read.resolve([{ ...peer, relationship: 'outgoing_pending' }]))
})

test('directory retry succeeds and reopening a current cache avoids refetching', async () => {
  const f = fixture('none')
  vi.mocked(f.api.directory).mockRejectedValueOnce(Error('Offline'))
  render(<f.View />)
  openDirectory()
  fireEvent.click(await screen.findByRole('button', { name: 'Retry' }))
  await screen.findByRole('button', { name: 'Add Peer as a friend' })
  fireEvent.click(screen.getByRole('button', { name: 'Back to Friends' }))
  fireEvent.click(screen.getByRole('button', { name: 'Add a Friend' }))
  expect(f.api.directory).toHaveBeenCalledTimes(2)
})

test('an old account directory send cannot refresh or overwrite the new account', async () => {
  const f = fixture('none')
  const send = deferred<string>()
  vi.mocked(f.api.sendToStudent).mockImplementationOnce(() => send.promise)
  const { rerender } = render(<f.View />)
  openDirectory()
  fireEvent.click(await screen.findByRole('button', { name: 'Add Peer as a friend' }))
  rerender(<f.View actor="other" />)
  await waitFor(() => expect(f.recommend).toHaveBeenCalledTimes(2))
  openDirectory()
  await screen.findByRole('button', { name: 'Add Peer as a friend' })
  await act(async () => send.resolve('old-account-request'))
  expect(f.recommend).toHaveBeenCalledTimes(2)
  expect(f.api.directory).toHaveBeenCalledTimes(2)
  expect(screen.getByRole('button', { name: 'Add Peer as a friend' })).toBeEnabled()
})

test.each([0, 1])('participant realtime events refresh every section, table index=%s', async table => {
  const f = fixture()
  render(<f.View />)
  openDirectory()
  await screen.findByText('No students available to add.')
  act(() => f.callbacks[table]({ new: { sender_id: 'other', recipient_id: 'other', user_id: 'other', friend_id: 'other' }, old: {} }))
  expect(f.recommend).toHaveBeenCalledTimes(1)
  f.setRelationship('none')
  act(() => f.callbacks[table]({ new: {}, old: table === 0 ? { sender_id: 'self', recipient_id: 'peer' } : { user_id: 'self', friend_id: 'peer' } }))
  await screen.findByRole('button', { name: 'Add Peer as a friend' })
  await waitFor(() => expect(screen.getByTestId('recommendations')).toHaveTextContent('success:peer'))
  expect(f.api.friends).toHaveBeenCalledTimes(2)
})

test('directory ignores superseded responses, retains search during background refresh, and uses only eligible API rows', async () => {
  const f = fixture('none')
  const older = deferred<DiscoverableStudent[]>(), newer = deferred<DiscoverableStudent[]>()
  vi.mocked(f.api.directory).mockImplementationOnce(() => older.promise).mockImplementationOnce(() => newer.promise)
  render(<f.View />)
  openDirectory()
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Peer' } })
  act(() => f.callbacks[1]({ new: {}, old: { user_id: 'self' } }))
  await act(async () => newer.resolve([]))
  await act(async () => older.resolve([{ ...peer, relationship: 'none' }]))
  expect(screen.getByRole('searchbox')).toHaveValue('Peer')
  expect(screen.queryByRole('button', { name: 'Add Peer as a friend' })).not.toBeInTheDocument()
})

test('recommendation background responses cannot overwrite a new revision or account', async () => {
  const reads = Array.from({ length: 4 }, () => deferred<CourseRecommendation[]>())
  let index = 0
  const api: RecommendationApi = vi.fn(() => reads[index++].promise)
  const { result, rerender } = renderHook(({ actor, version }) => useCourseRecommendations(api, actor, 'CSE 310', '01', 'Ada', 'Lovelace', version), { initialProps: { actor: 'self', version: 0 } })
  await act(async () => reads[0].resolve([candidate]))
  rerender({ actor: 'self', version: 1 })
  expect(result.current.status).toBe('success')
  rerender({ actor: 'self', version: 2 })
  await act(async () => reads[2].resolve([]))
  await act(async () => reads[1].resolve([candidate]))
  expect(result.current.candidates).toEqual([])
  rerender({ actor: 'other', version: 2 })
  expect(result.current).toMatchObject({ status: 'loading', candidates: [] })
  await act(async () => reads[3].resolve([]))
  expect(result.current.candidates).toEqual([])
})
