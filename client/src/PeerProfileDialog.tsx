import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import ProfileSkeleton from './ProfileSkeleton'
import DashboardIcon from './DashboardIcon'
import MessageProfileAction from './MessageProfileAction'
import type { MessagingApi, Target } from './messaging'
import { Avatar } from './Profile'
import { StudentBlockAction } from './StudentPrivacyControls'
import type { StudentPrivacyController } from './useStudentPrivacy'
import type { ClassmateProfile as Peer, PeerApi } from './classmateProfile'

type Props = { api: PeerApi; course: string; section: string; professorFirstName: string; professorLastName: string; student: string; onClose: () => void; messaging?: MessagingApi; onMessage?: (target: Target) => void; privacy?: StudentPrivacyController }
function ProfileDialog({ api, course, section, professorFirstName, professorLastName, student, onClose, messaging, onMessage, privacy }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{ api: PeerApi; status: 'success' | 'error' | 'unavailable'; profile?: Peer } | null>(null)
  const [picture, setPicture] = useState<{api:PeerApi;url:string}|null>(null)
  useLayoutEffect(() => {
    const element = dialog.current!
    const origin = document.activeElement as HTMLElement | null
    element.showModal()
    element.querySelector<HTMLButtonElement>('button')?.focus()
    return () => { element.close(); if (origin?.isConnected) origin.focus() }
  }, [])
  useEffect(() => {
    const controller = new AbortController()
    let active = true
    let objectUrl = ''
    void api.detail(course, section, professorFirstName, professorLastName, student, controller.signal).then(profile => {
      if (!active) return
      setResult(profile ? { api, status: 'success', profile } : { api, status: 'unavailable' })
      if (profile?.has_shared_avatar) void api.picture(course, section, professorFirstName, professorLastName, student, controller.signal).then(blob => {
        if (!active) return
        objectUrl = URL.createObjectURL(blob); setPicture({api,url:objectUrl})
      }).catch(() => { /* Initials remain when a shared picture cannot load. */ })
    }).catch(() => { if (active) setResult({ api, status: 'error' }) })
    return () => { active = false; controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [api, course, section, professorFirstName, professorLastName, student, attempt])
  const visibleResult = result?.api === api ? result : null
  const peer = visibleResult?.profile
  return <dialog className="peer-dialog student-profile-dialog" ref={dialog} aria-labelledby="peer-heading" onCancel={event => { event.preventDefault(); onClose() }} onKeyDown={event => {
    if (event.key !== 'Tab') return
    const buttons = dialog.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')
    if (!buttons?.length) return
    const first = buttons[0], last = buttons[buttons.length - 1]
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
  }}>
    <div className="section-top"><h2 id="peer-heading">Classmate profile</h2><button onClick={onClose} className="dashboard-close" aria-label="Close profile"><DashboardIcon kind="close"/></button></div>
    <p className="student-profile-subtitle">{course}{' \u00b7 '}Section {section}</p>
    {!visibleResult && <ProfileSkeleton/>}
    {visibleResult?.status === 'error' && <><p role="alert">Unable to load profile. Please retry.</p><button onClick={() => { setResult(null); setPicture(null); setAttempt(value => value + 1) }}>Retry profile</button></>}
    {visibleResult?.status === 'unavailable' && <p role="status">Profile unavailable.</p>}
    {peer && <><div className="student-profile-header"><div className="student-profile-identity"><Avatar name={peer.name} url={peer.has_shared_avatar && picture?.api===api ? picture.url : undefined} /><div><h3>{peer.name}</h3><p>{peer.major || 'Major not added'}</p></div></div><StudentBlockAction menu privacy={privacy} student={student} name={peer.name} onBlocked={onClose} /></div>
      <dl>
        {'year' in peer && <><dt>Year of study</dt><dd>{peer.year || 'Not added'}</dd></>}
        {'residence_status' in peer && <><dt>Residence</dt><dd>{peer.residence_status === 'commuter' ? 'Commuter' : peer.residence_status === 'dormer' ? 'Dormer' : 'Not added'}</dd></>}
      </dl>
      {'interests' in peer && <><h4>Interests</h4><p className="student-profile-interests">{peer.interests?.length ? peer.interests.join(' \u00b7 ') : 'No interests added yet.'}</p></>}
      <div className="student-profile-footer">{messaging && onMessage && <MessageProfileAction api={messaging} target={{ student, course }} onMessage={onMessage} />}

      <p className="field-help">Only details this student has chosen to share appear here.</p></div>
    </>}
  </dialog>
}

// Remount on a peer/course change to mask old details before effects run.
export default function ClassmateProfile(props: Props) {
  return <ProfileDialog key={JSON.stringify([props.course, props.section, props.professorFirstName, props.professorLastName, props.student])} {...props} />
}
