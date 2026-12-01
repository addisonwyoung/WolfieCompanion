import type { ReactNode } from 'react'
import GroupSetupDialog from './GroupSetupDialog'
export default function StudyCreationDialog({busy,close,children}:{busy:boolean;close:()=>void;children:ReactNode}) {
 return <GroupSetupDialog busy={busy} close={close} title="Create a group" subtitle="Find time to study together." headingId="study-setup-heading">{children}</GroupSetupDialog>
}
