import { Children, isValidElement, useEffect, useId, useRef, useState } from 'react'
import type { ReactNode, SelectHTMLAttributes } from 'react'
import SetupSelector from './SetupSelector'
import type { SetupOption } from './SetupSelector'
import './ThemedSelect.css'

type Props=SelectHTMLAttributes<HTMLSelectElement>&{'data-initial-focus'?:boolean}
function text(node:ReactNode):string {
 return Children.toArray(node).map(child=>isValidElement<{children?:ReactNode}>(child)?text(child.props.children):String(child)).join('')
}
function choices(children:ReactNode, disabled=false):SetupOption[] {
 return Children.toArray(children).flatMap(child=>{
  if(!isValidElement<{children?:ReactNode;value?:string|number;disabled?:boolean}>(child))return []
  if(child.type!=='option')return choices(child.props.children,disabled||!!child.props.disabled)
  const label=text(child.props.children)
  return [{value:String(child.props.value??label),label,disabled:disabled||child.props.disabled}]
 })
}

/** The shared picker supplies the UI; a non-focusable native control retains
 * form serialization, required validation and existing React change handlers. */
export default function ThemedSelect(props:Props) {
 const {children,value,defaultValue,onChange,onInvalid,id:providedId,disabled,required,className,...rest}=props
 const generatedId=useId(),id=providedId??`select-${generatedId}`,options=choices(children)
 const initial=useRef(String(defaultValue??options[0]?.value??''))
 const [local,setLocal]=useState(()=>String(defaultValue??options[0]?.value??'')),[invalid,setInvalid]=useState('')
 const native=useRef<HTMLSelectElement>(null),trigger=useRef<HTMLButtonElement>(null)
 const selected=value===undefined?local:String(value)
 useEffect(()=>{
  const form=native.current?.form
  const reset=()=>{if(value===undefined){setLocal(initial.current);setInvalid('')}}
  form?.addEventListener('reset',reset)
  return()=>form?.removeEventListener('reset',reset)
 },[value])
 return <div className={`themed-select ${className??''}`} data-select-id={providedId}>
  <SetupSelector id={id} label={props['aria-label']??'Select option'} hideLabel floating initialFocus={props['data-initial-focus']} triggerRef={trigger} triggerProps={{'aria-describedby':props['aria-describedby'],'aria-invalid':invalid?true:props['aria-invalid'],'aria-required':required,'aria-label':props['aria-label']}} options={options} value={selected} disabled={!!disabled} onChange={next=>{
   const element=native.current
   if(!element||element.matches(':disabled'))return
   element.value=next
   element.dispatchEvent(new Event('change',{bubbles:true}))
  }}/>
  <select {...rest} id={`${id}-native`} ref={native} className="themed-native-select" aria-hidden="true" tabIndex={-1} disabled={disabled} required={required} value={selected} onChange={event=>{if(value===undefined)setLocal(event.target.value);setInvalid('');onChange?.(event)}} onInvalid={event=>{event.preventDefault();setInvalid(event.currentTarget.validationMessage);trigger.current?.focus();onInvalid?.(event)}}>{children}</select>
  {invalid&&<span className="themed-select-error" role="alert">{invalid}</span>}
 </div>
}
