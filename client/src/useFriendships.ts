import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { FriendApi, FriendRelationship, FriendRequest, FriendStudent } from './friendshipApi'

export type LoadState<T> = { status: 'idle' | 'loading' | 'success' | 'error'; data: T[] }
type Owner = { key: string; api: FriendApi } | null
const empty = <T,>(): LoadState<T> => ({ status: 'idle', data: [] })
export function useFriendships(api: FriendApi, client: SupabaseClient, userId: string | null, course: string | null, section: string | null, professorFirstName: string | null = null, professorLastName: string | null = null) {
  const [attempt, setAttempt] = useState(0)
  const [refreshVersion, setRefreshVersion] = useState(0)
  const [privacyEpoch, setPrivacyEpoch] = useState(0)
  const [inbox, setInbox] = useState<LoadState<FriendRequest>>(empty())
  const [relationships, setRelationships] = useState<LoadState<FriendRelationship>>(empty())
  const [friends, setFriends] = useState<LoadState<FriendStudent>>(empty())
  const [inboxOwner, setInboxOwner] = useState<Owner>(null)
  const [peopleOwner, setPeopleOwner] = useState<Owner>(null)
  const [friendsOwner, setFriendsOwner] = useState<Owner>(null)
  const inboxOwnerRef = useRef<Owner>(null)
  const peopleOwnerRef = useRef<Owner>(null)
  const friendsOwnerRef = useRef<Owner>(null)
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set())
  const [busyOwner, setBusyOwner] = useState('')
  const [actionError, setActionError] = useState('')
  const [actionOwner, setActionOwner] = useState('')
  const [retryAction, setRetryAction] = useState<(() => void) | null>(null)
  const currentUserRef = useRef(userId)
  const confirmedRevision = useRef(0)
  currentUserRef.current = userId
  const refresh = useCallback(() => setAttempt(value => value + 1), [])
  const inboxKey = userId ? JSON.stringify([userId, privacyEpoch]) : ''
  const peopleKey = userId && course && section && professorFirstName && professorLastName ? `${userId}:${course}:${section}:${professorFirstName.toLowerCase()}:${professorLastName.toLowerCase()}:${privacyEpoch}` : ''
  const friendsKey = userId ? JSON.stringify([userId, privacyEpoch]) : ''
  const visibleInbox = inboxOwner?.key === inboxKey && inboxOwner.api === api ? inbox : userId ? { status: 'loading' as const, data: [] } : empty<FriendRequest>()
  const visibleRelationships = peopleOwner?.key === peopleKey && peopleOwner.api === api ? relationships : peopleKey ? { status: 'loading' as const, data: [] } : empty<FriendRelationship>()
  const visibleFriends = friendsOwner?.key === friendsKey && friendsOwner.api === api ? friends : userId ? { status: 'loading' as const, data: [] } : empty<FriendStudent>()
  useEffect(() => {
    if (!userId) { inboxOwnerRef.current = null; peopleOwnerRef.current = null; friendsOwnerRef.current = null; return }
    const controller = new AbortController()
    const revision = confirmedRevision.current
    const sameInbox = inboxOwnerRef.current?.key === inboxKey && inboxOwnerRef.current.api === api
    const nextPeopleOwner = course && section && professorFirstName && professorLastName ? `${userId}:${course}:${section}:${professorFirstName.toLowerCase()}:${professorLastName.toLowerCase()}:${privacyEpoch}` : ''
    const samePeople = peopleOwnerRef.current?.key === nextPeopleOwner && peopleOwnerRef.current.api === api
    inboxOwnerRef.current = { key: inboxKey, api }; peopleOwnerRef.current = { key: nextPeopleOwner, api }
    // Only a successful snapshot for this API/user/privacy scope can refresh quietly.
    setInbox(previous => ({ status: sameInbox && previous.status === 'success' ? 'success' : 'loading', data: sameInbox ? previous.data : [] }))
    void api.inbox(controller.signal).then(data => { if (!controller.signal.aborted && revision === confirmedRevision.current) { setInbox({ status: 'success', data }); setInboxOwner({ key: inboxKey, api }) } }, () => { if (!controller.signal.aborted && revision === confirmedRevision.current) { setInbox({ status: 'error', data: [] }); setInboxOwner({ key: inboxKey, api }) } })
    if (course && section && professorFirstName && professorLastName) {
      setRelationships(previous => ({ status: samePeople && previous.status === 'success' ? 'success' : 'loading', data: samePeople ? previous.data : [] }))
      void api.relationships(course, section, professorFirstName, professorLastName, controller.signal).then(data => { if (!controller.signal.aborted && revision === confirmedRevision.current) { setRelationships({ status: 'success', data }); setPeopleOwner({ key: nextPeopleOwner, api }) } }, () => { if (!controller.signal.aborted && revision === confirmedRevision.current) { setRelationships({ status: 'error', data: [] }); setPeopleOwner({ key: nextPeopleOwner, api }) } })
    } else setRelationships(empty())
    return () => controller.abort()
  }, [api, userId, course, section, professorFirstName, professorLastName, inboxKey, privacyEpoch, attempt])
  useEffect(() => {
    if (!userId) return
    const controller = new AbortController()
    const revision = confirmedRevision.current
    const sameOwner = friendsOwnerRef.current?.key === friendsKey && friendsOwnerRef.current.api === api
    friendsOwnerRef.current = { key: friendsKey, api }
    setFriends(previous => ({ status: sameOwner && previous.status === 'success' ? 'success' : 'loading', data: sameOwner ? previous.data : [] }))
    void api.friends(controller.signal).then(data => {
      if (!controller.signal.aborted && revision === confirmedRevision.current) { setFriends({ status: 'success', data }); setFriendsOwner({ key: friendsKey, api }) }
    }, () => {
      if (!controller.signal.aborted && revision === confirmedRevision.current) { setFriends({ status: 'error', data: [] }); setFriendsOwner({ key: friendsKey, api }) }
    })
    return () => controller.abort()
  }, [api, userId, friendsKey, attempt])
  useEffect(() => {
    if (!userId) return
    const refreshOnFocus = () => refresh()
    const invalidate = () => { confirmedRevision.current++; setPrivacyEpoch(value => value + 1); setRefreshVersion(value => value + 1) }
    // Friendship events refresh the current scope; privacy changes must clear it.
    const refreshRelationships = () => { confirmedRevision.current++; setRefreshVersion(value => value + 1); refresh() }
    window.addEventListener('focus', refreshOnFocus)
    window.addEventListener('student-communication-settings-changed', invalidate)
    if (typeof client.channel !== 'function') return () => { window.removeEventListener('focus', refreshOnFocus); window.removeEventListener('student-communication-settings-changed', invalidate) }
    const channel = client.channel(`friend-state-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'friend_requests' }, payload => {
        if ([payload.new, payload.old].some(value => {
          const row = value as Record<string, unknown> | null
          return row?.sender_id === userId || row?.recipient_id === userId
        })) refreshRelationships()
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'friendships' }, payload => {
        if ([payload.new, payload.old].some(value => {
          const row = value as Record<string, unknown> | null
          return row?.user_id === userId || row?.friend_id === userId
        })) refreshRelationships()
      }).subscribe()
    return () => { window.removeEventListener('focus', refreshOnFocus); window.removeEventListener('student-communication-settings-changed', invalidate); void client.removeChannel(channel) }
  }, [client, userId, refresh])
  const incomingCount = visibleInbox.data.length
  async function act(id: string, operation: () => Promise<void>, confirmed?: () => void) {
    const actor = userId
    if (!actor || (busyOwner === actor && busyIds.has(id))) return
    setActionError(''); setActionOwner(actor); setBusyOwner(actor); setRetryAction(null); setBusyIds(previous => busyOwner === actor ? new Set(previous).add(id) : new Set([id]))
    try { await operation(); if (currentUserRef.current !== actor) return; confirmedRevision.current++; confirmed?.(); setRetryAction(null); setRefreshVersion(value => value + 1); refresh() }
    catch (error) { if (currentUserRef.current !== actor) return; setActionError(error instanceof Error ? error.message : 'Friend action failed. Please retry.'); setRetryAction(() => () => { void act(id, operation, confirmed) }) }
    finally { if (currentUserRef.current === actor) setBusyIds(previous => { const next = new Set(previous); next.delete(id); return next }) }
  }
  const relationshipById = useMemo(() => new Map(visibleRelationships.data.map(row => [row.student_id, row])), [visibleRelationships.data])
  function send(courseCode: string, sectionCode: string, firstName: string, lastName: string, student: string) {
    const actor = userId
    return act(student, async () => { const requestId = await api.send(courseCode, sectionCode, firstName, lastName, student); if (actor && currentUserRef.current === actor) { confirmedRevision.current++; setRelationships(previous => ({ ...previous, data: previous.data.map(row => row.student_id === student ? { ...row, relationship: 'outgoing_pending', request_id: requestId } : row) })) } })
  }
  function respond(request: string, action: 'accept' | 'decline') {
    const incoming = visibleInbox.data.find(item => item.request_id === request)
    return act(request, () => api.respond(request, action), () => {
      setInbox(previous => ({ ...previous, data: previous.data.filter(item => item.request_id !== request) }))
      if (incoming) setRelationships(previous => ({ ...previous, data: previous.data.map(row => row.student_id === incoming.sender_id ? { ...row, relationship: action === 'accept' ? 'accepted' : 'declined', request_id: request } : row) }))
    })
  }
  function unfriend(student: string) {
    return act(student, () => api.unfriend(student), () => {
      setFriends(previous => ({ ...previous, data: previous.data.filter(friend => friend.student_id !== student) }))
      setRelationships(previous => ({ ...previous, data: previous.data.map(row => row.student_id === student ? { ...row, relationship: 'none', request_id: null } : row) }))
    })
  }
  function requestSent(student: string, requestId: string) {
    confirmedRevision.current++
    setRelationships(previous => ({ ...previous, data: previous.data.map(row => row.student_id === student ? { ...row, relationship: 'outgoing_pending', request_id: requestId } : row) }))
    setRefreshVersion(value => value + 1)
    refresh()
  }
  const visibleBusyIds = busyOwner === userId ? busyIds : new Set<string>()
  const visibleActionError = actionOwner === userId ? actionError : ''
  return { inbox: visibleInbox, relationships: visibleRelationships, friends: visibleFriends, incomingCount, relationshipById, busyIds: visibleBusyIds, actionError: visibleActionError, clearError: () => setActionError(''), retryAction: actionOwner === userId ? retryAction : null, send, respond, unfriend, requestSent, refreshVersion, retry: refresh }
}
