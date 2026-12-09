import { currentView, useAppNavigation } from './useAppNavigation'
import type { AppView } from './useAppNavigation'
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { studentPrivacyApi, privacyChangedEvent } from './studentPrivacy'
import { useStudentPrivacy } from './useStudentPrivacy'
import { BlockedStudentsSection } from './StudentPrivacyControls'
import { supabase, configurationError } from './account'
import type { SupabaseClient } from '@supabase/supabase-js'
import { useAccount } from './useAccount'
import { classmateApi } from './classmates'
import { useClassmates } from './useClassmates'
import { courseRecommendationApi } from './courseRecommendations'
import { useCourseRecommendations } from './useCourseRecommendations'
import { friendApi } from './friendshipApi'
import { useFriendships } from './useFriendships'
import Profile from './Profile'
import DashboardWelcome from './DashboardWelcome'
import Connections from './Connections'
import './Dashboard.css'
import ClassmateProfile from './PeerProfileDialog'
import FriendProfileDialog from './FriendProfileDialog'
import FriendRequests from './FriendRequests'
import Friends from './Friends'
import { peerApi } from './classmateProfile'
import CourseBrowser from './CourseBrowser'
import CrowdMeter from './CrowdMeter'
import CourseEvaluations from './CourseEvaluations'
import { courseReviewApi } from './courseReviews'
import AcademicItems from './AcademicPlanner'
import { academicItemsApi } from './academicItems'
import StudyGroups from './StudyGroups'
import { studyGroupApi } from './studyGroupApi'
import Messages from './Messages'
import { MessagingNotifications } from './MessagingNotifications'
import { messagingApi } from './messaging'
import { professorCatalogApi, useProfessorCatalog } from './courseProfessors'
import type { Target } from './messaging'
import AcademicReminderProvider from './AcademicReminderProvider'
import AppNavigation, { NavigationHeader } from './AppNavigation'
import { createPortal } from 'react-dom'
import { reminderApi } from './academicReminders'
import './App.css'
import { campusLocationsApi } from './campusLocations'
const CampusExplorer = lazy(() => import('./CampusExplorer'))

function AccountWorkspace({ client, navigationHost }: { client: SupabaseClient; navigationHost: HTMLElement | null }) {
  const account = useAccount(client)
  const privacyApi = useMemo(() => studentPrivacyApi(client), [client])
  const privacy = useStudentPrivacy(privacyApi, account.status === 'ready' ? account.userId : null)
  const [privacyEpoch, setPrivacyEpoch] = useState(0)
  const campus = useMemo(() => campusLocationsApi(client), [client])
  const [explorerOpened, setExplorerOpened] = useState(() => currentView() === 'explorer')
  const messaging = useMemo(() => messagingApi(client), [client])
  const [dmTarget, setDmTarget] = useState<Target | null>(null)
  const items = useMemo(() => academicItemsApi(client), [client])
  const reminderService=useMemo(()=>reminderApi(client),[client])
  const [reminderTarget,setReminderTarget]=useState<{id:string;nonce:string;user:string}|null>(null)
  const checkReminderItem=useCallback(async(id:string)=>(await items.load()).some(item=>item.id===id),[items])
  const [plannerOpened, setPlannerOpened] = useState(() => currentView() === 'academic')
  const reviews = useMemo(() => courseReviewApi(client), [client])
  const professorsApi = useMemo(() => professorCatalogApi(client), [client])
  const professorCatalog = useProfessorCatalog(professorsApi, account.status === 'ready' ? account.userId : null)
  const peers = useMemo(() => peerApi(client), [client])
  const [peer, setPeer] = useState<{ id: string; user: string | null; course: string; section: string; professorFirstName: string; professorLastName: string } | null>(null)
  const discover = useMemo(() => classmateApi(client), [client])
  const recommend = useMemo(() => courseRecommendationApi(client), [client])
  const friendsApi = useMemo(() => friendApi(client), [client])
  const groupsApi = useMemo(() => studyGroupApi(client), [client])
  const [friendProfileId, setFriendProfileId] = useState<string | null>(null)
  useEffect(() => {
    const changed = () => { setPeer(null); setFriendProfileId(null); setPrivacyEpoch(value => value + 1) }
    window.addEventListener(privacyChangedEvent, changed)
    return () => window.removeEventListener(privacyChangedEvent, changed)
  }, [])
  const restoreNavigation = useCallback(() => { setReminderTarget(null); setDmTarget(null); setPeer(null); setFriendProfileId(null) }, [])
  const [view, setView] = useAppNavigation(restoreNavigation)
  function openMessage(target: Target) { setPeer(null); setFriendProfileId(null); setDmTarget(target); setView('messages') }
  function navigate(next: AppView) { if(next==='academic')setPlannerOpened(true);if(next==='explorer')setExplorerOpened(true);setReminderTarget(null); setDmTarget(null); setPeer(null); setFriendProfileId(null); setView(next) }
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [actionError, setActionError] = useState('')
  const [signingIn, setSigningIn] = useState(false)
  const [signOutFailed, setSignOutFailed] = useState(false)
  async function signOut() {
    setDmTarget(null); setPeer(null); setFriendProfileId(null); setActionError(''); setSignOutFailed(false)
    try { await account.signOut() } catch (error) { setActionError((error as Error).message); setSignOutFailed(true) }
  }
  const selected = account.courses.some(c => c.id === selectedId) ? selectedId : account.courses[0]?.id ?? null
  const selectedCourse = account.courses.find(c => c.id === selected)
  const verifiedCourseCode = selectedCourse?.verificationStatus === 'verified' ? selectedCourse.code : null
  const verifiedCourseSection = selectedCourse?.verificationStatus === 'verified' ? selectedCourse.section ?? null : null
  const verifiedProfessorFirstName = selectedCourse?.verificationStatus === 'verified' ? selectedCourse.professorFirstName ?? null : null
  const verifiedProfessorLastName = selectedCourse?.verificationStatus === 'verified' ? selectedCourse.professorLastName ?? null : null
  const roster = useClassmates(discover, account.status === 'ready' ? account.userId : null, verifiedCourseCode, verifiedCourseSection, verifiedProfessorFirstName, verifiedProfessorLastName)
  const friendState = useFriendships(friendsApi, client, account.status === 'ready' ? account.userId : null, selectedCourse?.code ?? null, selectedCourse?.section ?? null, selectedCourse?.professorFirstName ?? null, selectedCourse?.professorLastName ?? null)
  const recommendations = useCourseRecommendations(recommend, account.status === 'ready' ? account.userId : null, verifiedCourseCode, verifiedCourseSection, verifiedProfessorFirstName, verifiedProfessorLastName, friendState.refreshVersion)
  const [previousStatus, setPreviousStatus] = useState(account.status)
  if (previousStatus !== account.status) { setPreviousStatus(account.status); if (dmTarget) setDmTarget(null); if (peer) setPeer(null); if (friendProfileId) setFriendProfileId(null) }
  async function signIn() {
    if (signingIn) return
    setSigningIn(true); setActionError('')
    try { await account.signIn() } catch (error) { setActionError((error as Error).message) } finally { setSigningIn(false) }
  }
  const navigation = navigationHost && createPortal(<AppNavigation view={view} onNavigate={navigate} onSignOut={() => void signOut()} checkItem={checkReminderItem} ready={account.status === 'ready'} onViewItem={id=>{navigate('academic');setReminderTarget({id,nonce:crypto.randomUUID(),user:account.userId!})}}/>, navigationHost)
  return <>
    {account.status !== 'ready' && account.status !== 'signed-out' && account.status !== 'ineligible' && navigation}
    {actionError && <div role="alert" className="error"><p>{actionError}</p>{signOutFailed && <button onClick={signOut}>Retry sign out</button>}</div>}
    {account.status === 'loading' && <p className="auth-panel panel" role="status">Loading your account…</p>}
    {(account.status === 'signed-out' || account.status === 'ineligible') && <section className="auth-panel panel" aria-labelledby="signin-heading">
      <p className="eyebrow">YOUR CAMPUS, A LITTLE CLOSER</p><h1 id="signin-heading">Find your people.</h1><p>Sign in with your Stony Brook Google account. Your first sign-in creates your account.</p>
      <p>Profiles start Public. You can enable Private Mode in your profile settings without losing academic features, friendships or existing group memberships.</p>
      <button className="primary" disabled={signingIn} onClick={signIn}>{signingIn ? 'Opening Google…' : 'Continue with Google'}</button>
      {account.message && <p role="alert">{account.message}</p>}<p className="field-help">Use your verified @stonybrook.edu email.</p>
    </section>}
    {account.status === 'error' && <section className="auth-panel panel"><p role="alert">{account.message}</p><button onClick={() => void account.retry()}>Retry loading account</button></section>}
    {account.status === 'ready' && account.profile && <AcademicReminderProvider key={account.userId} api={reminderService}><MessagingNotifications client={client} userId={account.userId!}><div>
      {navigation}
      {!!account.cleanupPaths.length && <div role="status" className="cleanup-notice"><p>An unused picture still needs cleanup. Your saved profile is safe.</p><button onClick={() => void account.retryCleanup()}>Retry picture cleanup</button></div>}
      <div hidden={view !== 'dashboard'}>
        <DashboardWelcome key={account.userId} userId={account.userId!} name={account.profile.name} api={items} courses={account.plannerCourses ?? account.courses} onViewCoursework={id => { navigate('academic'); if (id) setReminderTarget({id,nonce:crypto.randomUUID(),user:account.userId!}) }} />
        <div className="dashboard"><div className="profile-column"><Profile profile={account.profile} onSave={account.saveProfile} pictureUrl={account.api.pictureUrl} />
          <Connections>
          <Friends key={`friends-${account.userId}-${view}-${privacyEpoch}`} friends={friendState.friends} busyIds={friendState.busyIds} onRetry={friendState.retry} onViewProfile={setFriendProfileId} onUnfriend={id => { void friendState.unfriend(id) }} api={friendsApi} refreshVersion={friendState.refreshVersion} onRequestSent={friendState.requestSent} onOpenRequests={() => document.querySelector<HTMLButtonElement>('[aria-label="Friend requests"] .friend-requests-trigger')?.click()} relationshipById={friendState.relationshipById} />
          <FriendRequests key={`friend-requests-${view}`} incoming={friendState.inbox.data} loading={friendState.inbox.status === 'loading'} error={friendState.inbox.status === 'error'} busyIds={friendState.busyIds} onRespond={(id, action) => { void friendState.respond(id, action) }} onViewProfile={setFriendProfileId} onRetry={friendState.retry} />
          <BlockedStudentsSection privacy={privacy} /></Connections>
        </div><CourseBrowser client={client} enrolledCourses={account.courses} onAddClasses={account.saveClasses} onEditCourse={account.editCourse} onRemoveCourse={async enrollmentId => { setPeer(null); await account.removeCourse(enrollmentId) }} professorCatalog={professorCatalog} selectedId={selected} onSelect={id => { setPeer(null); setSelectedId(id) }} onViewProfile={id => { if (selectedCourse?.section && selectedCourse.professorFirstName && selectedCourse.professorLastName) setPeer({ id, user: account.userId, course: selectedCourse.code, section: selectedCourse.section, professorFirstName: selectedCourse.professorFirstName, professorLastName: selectedCourse.professorLastName }) }} roster={roster} onRetry={roster.retry} profile={account.profile} recommendations={recommendations} onRetryRecommendations={recommendations.retry}
          relationshipById={friendState.relationshipById} friendActionBusy={friendState.busyIds} onSendFriend={(id, code, section, firstName, lastName) => friendState.send(code, section, firstName, lastName, id)} onOpenFriendRequests={() => document.querySelector<HTMLButtonElement>('[aria-label="Friend requests"] .friend-requests-trigger')?.click()} />
        </div>
      </div>
      {view === 'dashboard' && peer && peer.user === account.userId && peer.course === selectedCourse?.code && peer.section === selectedCourse?.section && peer.professorFirstName === selectedCourse?.professorFirstName && peer.professorLastName === selectedCourse?.professorLastName && <ClassmateProfile privacy={privacy} key={JSON.stringify([account.userId, selected, peer.id])} messaging={messaging} onMessage={openMessage} api={peers} course={peer.course} section={peer.section} professorFirstName={peer.professorFirstName} professorLastName={peer.professorLastName} student={peer.id} onClose={() => setPeer(null)} />}
      {view === 'dashboard' && friendProfileId && <FriendProfileDialog key={`${account.userId}-${friendProfileId}`} privacy={privacy} messaging={messaging} onMessage={openMessage} api={friendsApi} student={friendProfileId} onClose={() => setFriendProfileId(null)} />}
      {friendState.actionError && <div className="friend-action-error" role="alert">{friendState.actionError}<button type="button" onClick={() => friendState.retryAction?.()}>Retry action</button><button type="button" onClick={friendState.clearError}>Dismiss</button></div>}
      {(plannerOpened || view === 'academic') && <div hidden={view !== 'academic'}><AcademicItems reminderTarget={reminderTarget?.user===account.userId?reminderTarget:null} active={view === 'academic'} api={items} courses={account.plannerCourses ?? account.courses} onAddCourses={() => navigate('dashboard')} /></div>}
      {view === 'messages' && <Messages key={account.userId} privacy={privacy} privacyApi={privacyApi} api={messaging} client={client} userId={account.userId!} initialTarget={dmTarget} />}
      {view === 'spaces' && <CrowdMeter />}{view === 'study-groups' && <StudyGroups key={account.userId} privacyApi={privacyApi} userId={account.userId!} courses={account.courses} classmatesApi={discover} api={groupsApi} onGoToCourses={() => navigate('dashboard')} />}{view === 'evaluations' && <CourseEvaluations api={reviews} />}
      {(explorerOpened || view === 'explorer') && (
        <div hidden={view !== 'explorer'}>
          <Suspense fallback={<p role="status">Loading Campus Map…</p>}>
            <CampusExplorer
              api={campus}
              userId={account.userId!}
              active={view === 'explorer'}
            />
          </Suspense>
        </div>
      )}
    </div></MessagingNotifications></AcademicReminderProvider>}
  </>
}
export default function App({ client = supabase }: { client?: SupabaseClient | null }) {
  const [navigationHost, setNavigationHost] = useState<HTMLElement | null>(null)
  return <>
    <NavigationHeader><div className="header-navigation" ref={setNavigationHost}/></NavigationHeader>
    <main id="main">{client ? <AccountWorkspace client={client} navigationHost={navigationHost} /> : <section className="auth-panel panel"><h1>Account setup needed</h1><p role="alert">{configurationError}</p></section>}</main>
    <footer><span>Wolfie Companion</span><span>A small step toward a more connected campus.</span></footer>
  </>
}
