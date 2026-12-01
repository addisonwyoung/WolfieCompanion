import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import DashboardIcon from './DashboardIcon'
import type { DashboardIconKind } from './DashboardIcon'

export default function DashboardMenu({ label, disabled = false, actions }: { label: string; disabled?: boolean; actions: { label: string; icon?: DashboardIconKind; destructive?: boolean; run: (trigger: HTMLButtonElement) => void }[] }) {
  const [open, setOpen] = useState(false), id = useId()
  const trigger = useRef<HTMLButtonElement>(null), menu = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!open || !menu.current || !trigger.current) return
    const box = trigger.current.getBoundingClientRect(), size = menu.current.getBoundingClientRect()
    Object.assign(menu.current.style, { left: `${Math.max(8, Math.min(box.right - size.width, innerWidth - size.width - 8))}px`, top: `${Math.max(8, Math.min(box.bottom + 4, innerHeight - size.height - 8))}px` })
    menu.current.querySelector<HTMLButtonElement>('button')?.focus()
  }, [open])
  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent) => { if (!menu.current?.contains(event.target as Node) && !trigger.current?.contains(event.target as Node)) setOpen(false) }
    const dismiss = () => setOpen(false)
    document.addEventListener('pointerdown', outside); document.addEventListener('scroll', dismiss, true); window.addEventListener('resize', dismiss)
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('scroll', dismiss, true); window.removeEventListener('resize', dismiss) }
  }, [open])
  return <div className="dashboard-menu"><button ref={trigger} type="button" className="dashboard-menu-trigger" disabled={disabled} aria-label={label} aria-expanded={open} aria-haspopup="menu" aria-controls={open ? id : undefined} onClick={() => setOpen(!open)} onKeyDown={event => { if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); setOpen(true) } }}><span aria-hidden="true">⋯</span></button>
    {open && <div ref={menu} id={id} className="dashboard-menu-popover" role="menu" aria-label={label} onKeyDown={event => {
      const items = Array.from(menu.current!.querySelectorAll<HTMLButtonElement>('button')), index = items.indexOf(document.activeElement as HTMLButtonElement)
      if (['ArrowDown','ArrowUp','Home','End'].includes(event.key)) { event.preventDefault(); items[event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus() }
      if (event.key === 'Escape' || event.key === 'Tab') { if (event.key === 'Escape') event.preventDefault(); event.stopPropagation(); setOpen(false); trigger.current?.focus() }
    }}>{actions.map(action => <button key={action.label} type="button" role="menuitem" tabIndex={-1} className={action.destructive ? 'dashboard-menu-danger' : undefined} onClick={() => { setOpen(false); trigger.current?.focus(); action.run(trigger.current!) }}>{action.icon && <DashboardIcon kind={action.icon}/>} {action.label}</button>)}</div>}
  </div>
}
