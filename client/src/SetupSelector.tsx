import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { ButtonHTMLAttributes, RefObject } from 'react'

/** Select-only combobox: focus stays on the trigger while its active option moves. */
export interface SetupOption {value:string;label:string;detail?:string;description?:string;disabled?:boolean}
export default function SetupSelector({options,value,disabled,onChange,label,id,initialFocus=false,floating=false,hideLabel=false,triggerRef,triggerProps}:{options:SetupOption[];value:string;disabled:boolean;onChange:(id:string)=>void;label:string;id:string;initialFocus?:boolean;floating?:boolean;hideLabel?:boolean;triggerRef?:RefObject<HTMLButtonElement|null>;triggerProps?:ButtonHTMLAttributes<HTMLButtonElement>}) {
  const [open, setOpen] = useState(false), [active, setActive] = useState(0)
  const root = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null)
  const popup=useRef<HTMLUListElement>(null)
  const typed = useRef({ text: '', time: 0 }), listId = useId()
  const selected = Math.max(0, options.findIndex(option => option.value === value))
  const expanded = open && !disabled
  useEffect(() => {
    if (!expanded) return
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', outside)
    const dismiss=()=>setOpen(false)
    const scroll=(event:Event)=>{if(floating&&!popup.current?.contains(event.target as Node))dismiss()}
    window.addEventListener('resize',dismiss);document.addEventListener('scroll',scroll,true)
    return () => {document.removeEventListener('pointerdown', outside);window.removeEventListener('resize',dismiss);document.removeEventListener('scroll',scroll,true)}
  }, [expanded,floating])
  // Measure only on opening, before paint. The hidden fixed popup never
  // participates in the dialog's layout or changes its centered position.
  useLayoutEffect(()=>{
    if(!expanded||!floating||!popup.current||!trigger.current)return
    const box=trigger.current.getBoundingClientRect(),menu=popup.current
    const viewport=window.visualViewport
    const top=viewport?.offsetTop??0,left=viewport?.offsetLeft??0
    const bottom=top+(viewport?.height??innerHeight),right=left+(viewport?.width??innerWidth)
    const below=Math.max(0,bottom-box.bottom-12),above=Math.max(0,box.top-top-12)
    const width=Math.min(Math.max(box.width,180),Math.max(0,right-left-16))
    menu.style.width=`${width}px`
    const desired=Math.min(320,menu.scrollHeight+2)
    const up=below<desired&&above>below
    const height=Math.min(desired,up?above:below)
    Object.assign(menu.style,{width:`${width}px`,maxHeight:`${height}px`,left:`${Math.max(left+8,Math.min(box.left,right-width-8))}px`,top:up?'auto':`${box.bottom+4}px`,bottom:up?`${innerHeight-box.top+4}px`:'auto',visibility:'visible'})
  },[expanded,floating])
  // Scroll only the options, never the modal/document; pointer highlighting
  // must not pull the list under the pointer or recalculate its placement.
  const keyboardNavigation=useRef(true)
  useLayoutEffect(()=>{
    if(!expanded||!popup.current||!keyboardNavigation.current)return
    const menu=popup.current,item=menu.children[active] as HTMLElement|undefined
    if(item){
      const box=item.getBoundingClientRect(),bounds=menu.getBoundingClientRect()
      if(box.top<bounds.top+menu.clientTop)menu.scrollTop+=box.top-bounds.top-menu.clientTop
      else if(box.bottom>bounds.top+menu.clientTop+menu.clientHeight)menu.scrollTop+=box.bottom-bounds.top-menu.clientTop-menu.clientHeight
    }
  },[expanded,active])
  function choose(index: number) {
    if (!options[index] || options[index].disabled || disabled || trigger.current?.matches(':disabled')) return
    onChange(options[index].value); setOpen(false); trigger.current?.focus({preventScroll:true})
  }
  function lines(option:SetupOption) {
    return <><span className="study-course-first"><strong>{option.label}</strong>{option.detail&&<span>{option.detail}</span>}</span>{option.description&&<span className="study-course-professor">{option.description}</span>}</>
  }
  return <div className="study-course-selector" ref={root}>
    {hideLabel?<span id={`${listId}-label`} className="sr-only">{label}</span>:<label id={`${listId}-label`} htmlFor={id}>{label}</label>}
    <button {...triggerProps} id={id} data-initial-focus={initialFocus || undefined} ref={node=>{trigger.current=node;if(triggerRef)triggerRef.current=node}} type="button" role="combobox" aria-labelledby={`${listId}-label`} aria-expanded={expanded} aria-haspopup="listbox" aria-controls={expanded ? listId : undefined} aria-activedescendant={expanded ? `${listId}-${active}` : undefined} disabled={disabled} onClick={() => { keyboardNavigation.current=true; setActive(selected); setOpen(!expanded) }} onKeyDown={event => {
      keyboardNavigation.current=true
      if (event.key === 'Escape' && expanded) { event.preventDefault(); event.stopPropagation(); setOpen(false); return }
      if (event.key === 'Tab') { setOpen(false); return }
      if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
        event.preventDefault()
        let next=event.key==='Home'?0:event.key==='End'?options.length-1:!expanded?selected:(active+(event.key==='ArrowDown'?1:-1)+options.length)%options.length
        const step=event.key==='End'||event.key==='ArrowUp'?-1:1
        for(let count=0;count<options.length&&options[next]?.disabled;count++)next=(next+step+options.length)%options.length
        setActive(next)
        setOpen(true); return
      }
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); if (expanded) choose(active); else { setActive(selected); setOpen(true) } return }
      if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault()
        const time = Date.now(), text = (time - typed.current.time > 700 ? '' : typed.current.text) + event.key.toLowerCase()
        typed.current = { text, time }
        const index = options.findIndex(option => !option.disabled&&`${option.label} ${option.detail ?? ''}`.toLowerCase().startsWith(text))
        if (index >= 0) { setActive(index); setOpen(true) }
      }
    }}><span className="study-course-value">{options[selected] && lines(options[selected])}</span><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d={expanded ? 'm6 15 6-6 6 6' : 'm6 9 6 6 6-6'}/></svg></button>
    {expanded && <ul ref={popup} style={floating?{position:'fixed',top:0,left:0,visibility:'hidden',boxSizing:'border-box',overflowY:'auto',overscrollBehavior:'contain'}:undefined} id={listId} role="listbox" aria-labelledby={`${listId}-label`} className={`study-course-options${floating?' themed-options':''}`}>{options.map((option, index) => <li id={`${listId}-${index}`} key={option.value} role="option" aria-selected={option.value === value} aria-disabled={option.disabled||undefined} className={index === active ? 'is-active' : undefined} onPointerMove={() => {keyboardNavigation.current=false;setActive(index)}} onMouseDown={event => event.preventDefault()} onClick={event => { event.preventDefault(); choose(index) }}><span className="study-course-value">{lines(option)}</span>{option.value === value && <span className="study-course-check" aria-hidden="true">✓</span>}</li>)}</ul>}
  </div>
}
