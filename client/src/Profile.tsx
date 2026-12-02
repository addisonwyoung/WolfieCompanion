import ThemedSelect from './ThemedSelect'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { useAcademicDialog } from './useAcademicDialog'
import { RoseWaves } from './DashboardArtwork'
import DashboardIcon from './DashboardIcon'
import type { DashboardIconKind } from './DashboardIcon'
import './Dashboard.css'
import { normalizeProfile, years } from './account'
import type { StudentProfile, PictureChange, DmPermission } from './account'

export function Interests({ interests }: { interests: string[] }) {
  return interests.length ? <ul className="tags">{interests.map((interest, index) => <li key={`${index}-${interest}`}>{interest}</li>)}</ul> : <p className="muted">No interests added yet.</p>
}
export function Avatar({ name, url }: { name: string; url?: string }) {
  const [failedUrl, setFailedUrl] = useState('')
  return url && url !== failedUrl ? <img className="avatar" src={url} alt={`${name}'s profile picture`} onError={() => setFailedUrl(url)} /> : <span className="avatar" aria-hidden="true">{name.split(' ').map(part => part[0]).join('').slice(0, 2)}</span>
}

const interestCategories = [
  { name: 'sports & fitness', interests: ['Volleyball', 'Basketball', 'Soccer', 'Working Out', 'Running', 'Hiking', 'Yoga', 'Walking', 'Baseball', 'Tennis', 'Swimming', 'Rock Climbing', 'Dance', 'Badminton', 'Pickleball', 'Cycling', 'Golf', 'Pilates', 'Lacrosse', 'Football', 'Fishing'] },
  { name: 'games & entertainment', interests: ['Video Games', 'Board Games', 'Anime & Manga', 'Movies', 'TV Shows', 'Listening to Music', 'Reading', 'Comic Books', 'Watching Sports', 'Going to Concerts', 'Listening to Podcasts', 'LEGOs'] },
  { name: 'technology & business', interests: ['Web Development', 'Game Development', 'Robotics', 'Engineering', 'Trading & Investing', 'Web Design', '3D Printing', 'Entrepreneurship'] },
  { name: 'arts', interests: ['Crafting', 'Drawing', 'Painting', 'Graphic Design', 'Photography', 'Video Editing', 'Creative Writing', 'Knitting & Crocheting', 'Playing an Instrument', 'Singing', 'Pottery', 'Acting', 'Vlogging', 'Streaming', 'Songwriting', 'Musical Theater', 'DJing'] },
  { name: 'food', interests: ['Cooking', 'Baking', 'Trying New Foods', 'Trying New Cafes'] },
  { name: 'other', interests: ['Traveling', 'Shopping', 'Thrifting', 'Gardening', 'Volunteering', 'Learning Languages', 'Pets', 'Collecting', 'Fashion/Makeup', 'Journaling', 'Astronomy'] },
] as const
const catalogInterests = new Set(interestCategories.flatMap(category => category.interests.map(interest => interest.toLowerCase())))
function cleanInterestDraft(interests: string[]) {
  return [...new Map(interests.map(interest => interest.trim()).filter(interest => interest && catalogInterests.has(interest.toLowerCase())).map(interest => [interest.toLowerCase(), interest])).values()]
}

function ProfileToggle({ label, checked, onChange, disabled, describedBy }: { label: string; checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean; describedBy?: string }) {
  return <label className="profile-toggle"><span>{label}</span><span className="profile-toggle-control"><span aria-hidden="true" className="profile-toggle-state">{checked ? 'On' : 'Off'}</span><input type="checkbox" role="switch" checked={checked} disabled={disabled} aria-describedby={describedBy} onChange={event => onChange(event.target.checked)} /><span className="profile-toggle-track" aria-hidden="true" /></span></label>
}

const profileTabs = ['About me', 'Interests', 'Privacy & messaging'] as const
function ProfileModal({ busy, dirty, close, children }: { busy: boolean; dirty: boolean; close: () => void; children: (dismiss: () => void) => ReactNode }) {
  const dialog = useAcademicDialog(), [confirming, setConfirming] = useState(false)
  function dismiss() { if (!busy) { if (dirty) setConfirming(true); else close() } }
  function keepEditing() { setConfirming(false); requestAnimationFrame(() => dialog.current?.querySelector<HTMLButtonElement>('[role=tab][aria-selected=true]')?.focus()) }
  useLayoutEffect(() => { if (confirming) dialog.current?.querySelector<HTMLButtonElement>('[data-keep-editing]')?.focus() }, [confirming, dialog])
  return <dialog ref={dialog} className="profile-editor-dialog" role={confirming ? 'alertdialog' : 'dialog'} aria-labelledby="profile-editor-heading" aria-describedby={confirming ? 'profile-discard-description' : undefined} onCancel={event => { event.preventDefault(); if (confirming) keepEditing(); else dismiss() }} onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); if (confirming) keepEditing(); else dismiss() } }}>
    <header className="profile-editor-header"><h2 id="profile-editor-heading">{confirming ? 'Discard unsaved changes?' : 'Edit profile'}</h2><button className="dashboard-close" type="button" aria-label="Close edit profile" disabled={busy} onClick={dismiss}><DashboardIcon kind="close"/></button></header>
    <div hidden={confirming}>{children(dismiss)}</div>
    {confirming && <div className="profile-discard"><p id="profile-discard-description">Your profile changes have not been saved. Keep editing or discard them to close.</p><div className="profile-editor-actions"><button type="button" data-keep-editing onClick={keepEditing}>Keep editing</button><button type="button" onClick={close}>Discard changes</button></div></div>}
  </dialog>
}
export default function Profile({ profile, onSave, pictureUrl }: { profile: StudentProfile; onSave: (profile: StudentProfile, picture?: PictureChange) => Promise<void>; pictureUrl?: (path: string) => Promise<string> }) {
  const [editing, setEditing] = useState(false)
  const [tab, setTab] = useState(0)
  const [initialDraft, setInitialDraft] = useState(profile)
  const [draft, setDraft] = useState(profile)
  const [interestSearch, setInterestSearch] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [remove, setRemove] = useState(false)
  const [preview, setPreview] = useState('')
  const [savedPicture, setSavedPicture] = useState<{ path: string; url: string } | null>(null)
  const editButton = useRef<HTMLButtonElement>(null)
  const nameInput = useRef<HTMLInputElement>(null)
  const pictureInput = useRef<HTMLInputElement>(null)
  const saving = useRef(false)
  useEffect(() => {
    if (!profile.avatar_path || !pictureUrl) return
    const path = profile.avatar_path
    let active = true
    const load = () => { void pictureUrl(path).then(url => { if (active) setSavedPicture({ path, url }) }).catch(() => { if (active) setSavedPicture(null) }) }
    load(); const timer = setInterval(load, 240_000)
    return () => { active = false; clearInterval(timer) }
  }, [profile.avatar_path, pictureUrl])
  useEffect(() => {
    if (!file) return
    const url = URL.createObjectURL(file); const timer = setTimeout(() => setPreview(url), 0)
    return () => { clearTimeout(timer); URL.revokeObjectURL(url) }
  }, [file])
  function beginEdit() {
    const next = { ...profile, interests: cleanInterestDraft(profile.interests) }; setInitialDraft(next); setDraft(next); setTab(0); setInterestSearch(''); setFile(null); setRemove(false); setError(''); setSaved(false); setEditing(true)
  }
  function closeEditor() { setEditing(false); setInterestSearch(''); setFile(null); setRemove(false); requestAnimationFrame(() => editButton.current?.focus()) }
  function toggleInterest(interest: string) {
    const selected = draft.interests.some(value => value.trim().toLowerCase() === interest.toLowerCase())
    if (selected) {
      setDraft(previous => ({ ...previous, interests: previous.interests.filter(value => value.trim().toLowerCase() !== interest.toLowerCase()) }))
    } else if (draft.interests.length < 5) {
      setDraft(previous => ({ ...previous, interests: [...previous.interests, interest] }))
    }
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving.current) return
    setError('')
    let next: StudentProfile
    try { next = normalizeProfile(draft) } catch (error) { const message = (error as Error).message; setError(message); const next = /interest/i.test(message) ? 1 : 0; setTab(next); requestAnimationFrame(() => { if (next === 0) nameInput.current?.focus(); else document.getElementById('interests-search')?.focus() }); return }
    saving.current = true; setBusy(true)
    try { await onSave(next, { file: file ?? undefined, remove }); setSaved(true); closeEditor() }
    catch (error) { setError(error instanceof Error ? error.message : 'Unable to save. Please retry.') }
    finally { saving.current = false; setBusy(false) }
  }
  const avatarUrl = savedPicture?.path === profile.avatar_path ? savedPicture?.url : undefined
  const selectedCount = draft.interests.length
  const normalizedSearch = interestSearch.trim().toLowerCase()
  const residence = profile.residence_status === 'commuter' ? 'Commuter' : profile.residence_status === 'dormer' ? 'Dormer' : null
  return <section className="panel profile profile-summary" aria-label="Your profile">
    <RoseWaves className="profile-banner"/>
    <div className="profile-summary-content">
      <div className="profile-identity"><Avatar name={profile.name} url={avatarUrl}/><h2>{profile.name}</h2>{profile.major && <p>{profile.major}</p>}{(profile.year || residence) && <p className="muted">{[profile.year, residence].filter(Boolean).join(' · ')}</p>}</div>
      <div className="profile-summary-interests"><h3>Interests</h3><p>{profile.interests.length ? profile.interests.join(' · ') : 'No interests added yet.'}</p></div>
      <button ref={editButton} className="edit-button" onClick={beginEdit}><DashboardIcon kind="edit"/>Edit profile</button>
      <p className="profile-visibility" role="status" aria-label="Profile visibility"><DashboardIcon kind={profile.is_private ? 'shield' : 'public'}/>{typeof profile.is_private !== 'boolean' ? 'Visibility unavailable' : profile.is_private ? 'Private profile' : 'Public profile'}</p>
      <p className="profile-save-status" role="status" aria-label="Profile save status">{saved ? 'Profile saved.' : ''}</p>
    </div>
    {editing && <ProfileModal busy={busy} dirty={JSON.stringify(draft) !== JSON.stringify(initialDraft) || !!file || remove} close={closeEditor}>{dismiss =>
      <form noValidate onSubmit={save} aria-busy={busy}>
        <div className="profile-editor-tabs" role="tablist" aria-label="Profile sections">{profileTabs.map((label, index) => <button key={label} type="button" id={`profile-tab-${index}`} role="tab" aria-selected={tab === index} aria-controls={`profile-panel-${index}`} tabIndex={tab === index ? 0 : -1} disabled={busy} onClick={() => setTab(index)} onKeyDown={event => { if (['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) { event.preventDefault(); const next = event.key === 'Home' ? 0 : event.key === 'End' ? 2 : (tab + (event.key === 'ArrowRight' ? 1 : -1) + 3) % 3; setTab(next); document.getElementById(`profile-tab-${next}`)?.focus() } }}>{label}</button>)}</div>
        <div className="profile-editor-body"><fieldset disabled={busy}><legend className="sr-only">Edit your profile</legend>
          <div id="profile-panel-0" role="tabpanel" aria-labelledby="profile-tab-0" hidden={tab !== 0}>
        <div className="profile-picture-upload"><div className="profile-picture-current">{file && preview ? <img className="avatar" src={preview} alt="New profile picture preview" onError={() => { setFile(null); setError('This picture could not be opened. Choose a readable PNG or JPEG.') }}/> : <Avatar name={draft.name} url={!remove ? avatarUrl : undefined}/>}</div><div className="profile-picture-controls"><label id="picture-label" htmlFor="picture">Profile picture</label><div className="profile-picture-actions"><button type="button" aria-describedby="picture-format picture-help" onClick={() => pictureInput.current?.click()}><DashboardIcon kind="camera"/>{file || (profile.avatar_path && !remove) ? 'Change photo' : 'Upload photo'}</button>{(file || (profile.avatar_path && !remove)) && <button className="profile-picture-remove" type="button" aria-label="Remove profile picture" onClick={() => { setFile(null); setRemove(true); if (pictureInput.current) pictureInput.current.value = '' }}>Remove</button>}</div><p id="picture-format" className="field-help">PNG or JPEG, up to 5 MiB.</p>{file && <p className="profile-picture-filename" role="status">Selected: {file.name}</p>}</div></div>
        <input ref={pictureInput} id="picture" type="file" hidden tabIndex={-1} aria-label="Profile picture (optional)" accept="image/png,image/jpeg" aria-describedby="picture-format picture-help profile-error" onChange={e => {
          const next = e.target.files?.[0]; if (!next) return
          if (!['image/png','image/jpeg'].includes(next.type) || !next.size || next.size > 5 * 1024 * 1024) { setError('Choose a nonempty PNG or JPEG up to 5 MiB.'); e.target.value = ''; return }
          setFile(next); setRemove(false); setError(''); e.target.value = ''
        }} />
        <p id="picture-help" className="field-help">Active group-chat members can see your picture within that group. Your optional sharing controls apply to other authorized profile views.</p>

        {remove && <p className="field-help">Your picture will be removed when you save.</p>}

            <div className="profile-about-fields">
        <label htmlFor="name">Name</label><input id="name" ref={nameInput} data-initial-focus maxLength={100} value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} aria-describedby="profile-error" />
        <label htmlFor="major">Major (optional)</label><input id="major" aria-describedby="profile-error" maxLength={120} value={draft.major ?? ''} onChange={e => setDraft({ ...draft, major: e.target.value })} />
        <label htmlFor="year">Year of study (optional)</label><ThemedSelect aria-label="Year of study (optional)" id="year" aria-describedby="profile-error" value={draft.year ?? ''} onChange={e => setDraft({ ...draft, year: e.target.value || null })}><option value="">Not set</option>{years.map(value => <option key={value}>{value}</option>)}</ThemedSelect>
        <label htmlFor="residence">Residence status (optional)</label><ThemedSelect aria-label="Residence status (optional)" id="residence" aria-describedby="profile-error" value={draft.residence_status ?? ''} onChange={e => setDraft({ ...draft, residence_status: (e.target.value || null) as StudentProfile['residence_status'] })}><option value="">Not set</option><option value="commuter">Commuter</option><option value="dormer">Dormer</option></ThemedSelect>

            </div>
          </div>
          <div id="profile-panel-1" role="tabpanel" aria-labelledby="profile-tab-1" hidden={tab !== 1}>
        <h3>What are you into?</h3><p className="field-help">Choose up to five interests to help find students with things in common.</p><div className="interests-heading"><label htmlFor="interests-search">Interests (optional)</label><span className="interest-count" aria-live="polite">{selectedCount}/5 selected</span></div>
        <input id="interests-search" type="search" value={interestSearch} onChange={event => setInterestSearch(event.target.value)} aria-describedby="interests-help profile-error" placeholder="Search interests" />
        <p id="interests-help" className="sr-only">Search the categories and select up to five interests total.</p>
        <div className="selected-interests" aria-label="Selected interests">
          {draft.interests.length ? <ul className="interest-chips">{draft.interests.map((interest, index) => <li key={`${index}-${interest}`}><button type="button" className="interest-chip" onClick={() => toggleInterest(interest)} aria-label={`Remove ${interest} interest`}>{interest}<span aria-hidden="true"> ×</span></button></li>)}</ul> : <p className="field-help">No interests selected.</p>}
        </div>
        <div className="interest-categories">
          {interestCategories.map((category, categoryIndex) => {
            const options = category.interests.filter(interest => interest.toLowerCase().includes(normalizedSearch))
            if (!options.length) return null
            const count = category.interests.filter(interest => draft.interests.some(value => value.trim().toLowerCase() === interest.toLowerCase())).length
            const kinds: DashboardIconKind[] = ['sports','games','technology','arts','food','other']
            return <details className="interest-category" key={category.name} open={normalizedSearch ? true : undefined}>
              <summary><span className={`interest-category-icon interest-category-${kinds[categoryIndex]}`}><DashboardIcon kind={kinds[categoryIndex]}/></span><span className="interest-category-name">{category.name}</span>{count > 0 && <span className="interest-category-count">{count} selected</span>}<span className="interest-chevron" aria-hidden="true">⌄</span></summary>
              <div className="interest-options">{options.map(interest => {
                const selected = draft.interests.some(value => value.trim().toLowerCase() === interest.toLowerCase())
                return <button key={interest} type="button" className="interest-option" aria-pressed={selected} disabled={!selected && selectedCount >= 5} onClick={() => toggleInterest(interest)}>{selected && <span aria-hidden="true">✓ </span>}{interest}</button>
              })}</div>
            </details>
          })}
          {normalizedSearch && interestCategories.every(category => category.interests.every(interest => !interest.toLowerCase().includes(normalizedSearch))) && <p className="field-help">No listed interests match your search. Clear the search to browse categories.</p>}
        </div>

          </div>
          <div id="profile-panel-2" role="tabpanel" aria-labelledby="profile-tab-2" hidden={tab !== 2}>
        <h3>Profile visibility</h3><p className="field-help">Profile visibility controls general discovery. Choose which additional details to share with authorized students.</p>
        {([['share_year', 'year of study'], ['share_interests', 'interests'], ['share_residence_status', 'residence status'], ['share_avatar', 'profile picture']] as const).map(([key, label]) => <ProfileToggle key={key} label={`Share my ${label} with classmates`} checked={draft[key] === true} onChange={checked => setDraft({ ...draft, [key]: checked })} />)}
        <ProfileToggle label="Private Mode" checked={draft.is_private === true} disabled={typeof draft.is_private !== 'boolean'} onChange={checked => setDraft({ ...draft, is_private: checked })} describedBy="private-mode-help" />
        <details className="profile-disclosure"><summary>How Private Mode affects discovery</summary><p id="private-mode-help" className="field-help">Private Mode hides you from general student search and non-friend classmate discovery. Existing friends and authorized group members may still see your identity. It does not remove friendships, group memberships, past messages or academic features. You can switch back to Public at any time.</p></details>
        <h3 className="profile-privacy-section">Messaging preferences</h3><label htmlFor="dm-permission">Direct messaging</label>
        <ThemedSelect aria-label="Direct messaging" id="dm-permission" value={draft.dm_permission ?? 'eligible_students'} aria-describedby="dm-permission-help" onChange={event => setDraft({ ...draft, dm_permission: event.target.value as DmPermission })}>
          <option value="eligible_students">Eligible students</option><option value="friends_only">Friends only</option><option value="no_one">No one</option>
        </ThemedSelect>
        <details className="profile-disclosure"><summary>Who can exchange direct messages</summary><p id="dm-permission-help" className="field-help">Both students must permit a DM exchange, including in existing conversations. Eligible students includes authorized classmates, friends, pending-request contacts and established conversations. Friends only requires an accepted friendship. No one prevents sending and receiving new DMs; saved messages remain readable. Blocking overrides these choices.</p></details>
        <ProfileToggle label="Allow group additions" checked={draft.allow_group_additions !== false} onChange={checked => setDraft({ ...draft, allow_group_additions: checked })} describedBy="group-additions-help" />
        <details className="profile-disclosure"><summary>Group additions and existing conversations</summary><p id="group-additions-help" className="field-help">Group additions are enabled independently by default. Turning them off prevents future additions without removing existing membership. DM choices do not restrict existing group participation. Previous DM opt-outs now apply to existing DMs too; review both settings.</p></details>

          </div>
        </fieldset></div>
        <div className="profile-editor-footer"><p id="profile-error" className="error" role="alert">{error}</p><p role="status">{busy ? 'Saving your profile…' : ''}</p><div className="profile-editor-actions"><button type="button" disabled={busy} onClick={dismiss}>Cancel</button><button className="primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button></div></div>
      </form>}
    </ProfileModal>}
  </section>
}
