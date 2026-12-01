import { useEffect, useId, useRef, useState } from 'react'

/** Select-only combobox: focus stays on the trigger while its active option moves. */
export interface SetupOption {value:string;label:string;detail?:string;description?:string}
export default function SetupSelector({options,value,disabled,onChange,label,id,initialFocus=false}:{options:SetupOption[];value:string;disabled:boolean;onChange:(id:string)=>void;label:string;id:string;initialFocus?:boolean}) {
  const [open, setOpen] = useState(false), [active, setActive] = useState(0)
  const root = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null)
  const typed = useRef({ text: '', time: 0 }), listId = useId()
  const selected = Math.max(0, options.findIndex(option => option.value === value))
  const expanded = open && !disabled
  useEffect(() => {
    if (!expanded) return
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [expanded])
  useEffect(() => {
    if (expanded) document.getElementById(`${listId}-${active}`)?.scrollIntoView?.({ block: 'nearest' })
  }, [expanded, active, listId])
  function choose(index: number) {
    if (!options[index] || disabled) return
    onChange(options[index].value); setOpen(false); trigger.current?.focus()
  }
  function lines(option:SetupOption) {
    return <><span className="study-course-first"><strong>{option.label}</strong>{option.detail&&<span>{option.detail}</span>}</span>{option.description&&<span className="study-course-professor">{option.description}</span>}</>
  }
  return <div className="study-course-selector" ref={root}>
    <label id={`${listId}-label`} htmlFor={id}>{label}</label>
    <button id={id} data-initial-focus={initialFocus || undefined} ref={trigger} type="button" role="combobox" aria-labelledby={`${listId}-label`} aria-expanded={expanded} aria-haspopup="listbox" aria-controls={expanded ? listId : undefined} aria-activedescendant={expanded ? `${listId}-${active}` : undefined} disabled={disabled} onClick={() => { setActive(selected); setOpen(!expanded) }} onKeyDown={event => {
      if (event.key === 'Escape' && expanded) { event.preventDefault(); event.stopPropagation(); setOpen(false); return }
      if (event.key === 'Tab') { setOpen(false); return }
      if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
        event.preventDefault()
        setActive(event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1 : !expanded ? selected : (active + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length)
        setOpen(true); return
      }
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); if (expanded) choose(active); else { setActive(selected); setOpen(true) } return }
      if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault()
        const time = Date.now(), text = (time - typed.current.time > 700 ? '' : typed.current.text) + event.key.toLowerCase()
        typed.current = { text, time }
        const index = options.findIndex(option => `${option.label} ${option.detail ?? ''}`.toLowerCase().startsWith(text))
        if (index >= 0) { setActive(index); setOpen(true) }
      }
    }}><span className="study-course-value">{options[selected] && lines(options[selected])}</span><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d={expanded ? 'm6 15 6-6 6 6' : 'm6 9 6 6 6-6'}/></svg></button>
    {expanded && <ul id={listId} role="listbox" aria-labelledby={`${listId}-label`} className="study-course-options">{options.map((option, index) => <li id={`${listId}-${index}`} key={option.value} role="option" aria-selected={option.value === value} className={index === active ? 'is-active' : undefined} onPointerMove={() => setActive(index)} onMouseDown={event => event.preventDefault()} onClick={() => choose(index)}><span className="study-course-value">{lines(option)}</span>{option.value === value && <span className="study-course-check" aria-hidden="true">✓</span>}</li>)}</ul>}
  </div>
}
