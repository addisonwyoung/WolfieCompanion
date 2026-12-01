import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import ProfileSkeleton from './ProfileSkeleton'
import DashboardIcon from './DashboardIcon'
import MessageProfileAction from './MessageProfileAction'
import type { MessagingApi, Target } from './messaging'
import { Avatar } from './Profile'
import { StudentBlockAction } from './StudentPrivacyControls'
import type { StudentPrivacyController } from './useStudentPrivacy'
import type { FriendApi, FriendStudent } from './friendshipApi'

function FriendProfileContent({ api, student, onClose, messaging, onMessage, privacy }: { api: FriendApi; student: string; onClose: () => void; messaging?: MessagingApi; onMessage?: (target: Target) => void; privacy?: StudentPrivacyController }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [loadedProfile, setLoadedProfile] = useState<{ key: string; api: FriendApi; value: FriendStudent | null } | null>(null)
  const [failedKey, setFailedKey] = useState<string | null>(null)
  const [loadedPicture, setLoadedPicture] = useState<{ key: string; api: FriendApi; url: string } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const loadKey = `${student}:${attempt}`
  const [loadedApi,setLoadedApi]=useState<FriendApi|null>(null)
  useLayoutEffect(() => {
    const element = dialog.current!
    const origin = document.activeElement as HTMLElement | null
    element.showModal(); element.querySelector<HTMLButtonElement>('button')?.focus()
    return () => { element.close(); if (origin?.isConnected) origin.focus() }
  }, [])
  useEffect(() => {
    const controller = new AbortController(); let active = true; let objectUrl = ''
    void api.profile(student, controller.signal).then(value => {
      if (!active) return
      setLoadedApi(api);setLoadedProfile({ key: loadKey, api, value })
      if (value?.has_shared_avatar) void api.picture(student, controller.signal).then(blob => { if (active) { objectUrl = URL.createObjectURL(blob); setLoadedPicture({ key: loadKey, api, url: objectUrl }) } }).catch(() => {})
    }).catch(() => { if (active) { setLoadedApi(api);setFailedKey(loadKey) } })
    return () => { active = false; controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [api, student, attempt, loadKey])
  const profile = loadedProfile?.api===api && loadedProfile?.key === loadKey ? loadedProfile.value : undefined
  const error = loadedApi===api && failedKey === loadKey
  const picture = loadedPicture?.api===api && loadedPicture?.key === loadKey ? loadedPicture.url : ''
  return <dialog className="peer-dialog student-profile-dialog" ref={dialog} aria-labelledby="friend-profile-heading" onCancel={event => { event.preventDefault(); onClose() }} onKeyDown={event => {
    if (event.key !== 'Tab') return
    const buttons = dialog.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')
    if (!buttons?.length) return
    const first = buttons[0], last = buttons[buttons.length - 1]
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
  }}>
    <div className="section-top"><h2 id="friend-profile-heading">Student profile</h2><button onClick={onClose} className="dashboard-close" aria-label="Close profile"><DashboardIcon kind="close"/></button></div>
    {profile === undefined && !error && <ProfileSkeleton/>}
    {error && <><p role="alert">Unable to load profile. Please retry.</p><button onClick={() => setAttempt(value => value + 1)}>Retry profile</button></>}
    {profile === null && <p role="status">Profile unavailable.</p>}
    {profile && <><div className="student-profile-header"><div className="student-profile-identity"><Avatar name={profile.name} url={profile.has_shared_avatar ? picture || undefined : undefined} /><div><h3>{profile.name}</h3><p>{profile.major || 'Major not added'}</p></div></div><StudentBlockAction menu privacy={privacy} student={student} name={profile.name} onBlocked={onClose} /></div>
      <dl>
        {'year' in profile && <><dt>Year of study</dt><dd>{profile.year || 'Not added'}</dd></>}
        {'residence_status' in profile && <><dt>Residence</dt><dd>{profile.residence_status === 'commuter' ? 'Commuter' : profile.residence_status === 'dormer' ? 'Dormer' : 'Not added'}</dd></>}
      </dl>{'interests' in profile && <><h4>Interests</h4><p className="student-profile-interests">{profile.interests?.length ? profile.interests.join(' \u00b7 ') : 'No interests added yet.'}</p></>}
      <div className="student-profile-footer">{messaging && onMessage && <MessageProfileAction api={messaging} target={{ student }} onMessage={onMessage} />}

      <p className="field-help">Only details this student has chosen to share appear here.</p></div></>}
  </dialog>
}

export default function FriendProfileDialog(props: Parameters<typeof FriendProfileContent>[0]) {
  return <FriendProfileContent key={props.student} {...props}/>
}
