import type { ReactNode } from 'react'
import { useAcademicDialog } from './useAcademicDialog'
import DashboardIcon from './DashboardIcon'

export default function GroupSetupDialog({busy,close,children,title,subtitle,headingId,className='',closeLabel='Close creation'}:{busy:boolean;close:()=>void;children:ReactNode;title:string;subtitle:string;headingId:string;className?:string;closeLabel?:string}) {
  const dialog = useAcademicDialog(true,true)
  return <dialog ref={dialog} className={`study-creation-dialog ${className}`} aria-labelledby={headingId} aria-describedby={`${headingId}-subtitle`} onCancel={event => { event.preventDefault(); if (!busy) close() }} onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); if (!busy) close() } }}><header className="study-create-header"><span className="study-create-symbol" aria-hidden="true"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><circle cx="9" cy="7" r="3"/><path d="M3 21v-2a6 6 0 0 1 12 0v2M16 4a3 3 0 0 1 0 6M21 21v-2a6 6 0 0 0-4-5.7"/></svg></span><div><h2 id={headingId}>{title}</h2><p id={`${headingId}-subtitle`}>{subtitle}</p></div><button className="dashboard-close" type="button" aria-label={closeLabel} disabled={busy} onClick={close}><DashboardIcon kind="close"/></button></header>{children}</dialog>
}
