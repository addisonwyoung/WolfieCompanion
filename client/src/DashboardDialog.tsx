import { useLayoutEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { useAcademicDialog } from './useAcademicDialog'

export default function DashboardDialog({ children, labelledBy, describedBy, busy, onClose, alert = false }: { children: ReactNode; labelledBy: string; describedBy?: string; busy: boolean; onClose: () => void; alert?: boolean }) {
  const origin = useRef(document.activeElement as HTMLElement | null)
  const dialog = useAcademicDialog()
  useLayoutEffect(() => () => { const element = origin.current; requestAnimationFrame(() => { if (element?.isConnected) element.focus(); else document.querySelector<HTMLButtonElement>('.course-control-row-selected button')?.focus() }) }, [])
  return <dialog ref={dialog} className="dashboard-course-dialog" role={alert ? 'alertdialog' : 'dialog'} aria-labelledby={labelledBy} aria-describedby={describedBy} onCancel={event => { event.preventDefault(); if (!busy) onClose() }} onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); if (!busy) onClose() } }}>{children}</dialog>
}
