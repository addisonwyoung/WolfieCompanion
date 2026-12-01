import { useEffect, useState } from 'react'
import type { Classmate } from './classmates'
import { privacyChangedEvent } from './studentPrivacy'

export function useInvitationSearch(api:(search:string)=>Promise<Classmate[]>, context:string|null, query:string) {
 const [epoch,setEpoch]=useState(0)
 useEffect(()=>{const invalidate=()=>setEpoch(n=>n+1);window.addEventListener(privacyChangedEvent,invalidate);return()=>window.removeEventListener(privacyChangedEvent,invalidate)},[])
 const key=context?`${context}:${epoch}`:null
 const [result,setResult]=useState<{key:string;api:typeof api;query:string;rows:Classmate[];error:boolean}|null>(null)
 useEffect(()=>{
  if(!key)return
  let active=true
  // Filter the loaded offering immediately, as Add friend does. Server search
  // remains necessary because invitation results are capped at 50 students.
  const load=()=>void api(query).then(rows=>{if(active)setResult({key,api,query,rows,error:false})},()=>{if(active)setResult({key,api,query,rows:[],error:true})})
  const timer=query ? setTimeout(load,300) : undefined
  if(!query)load()
  return()=>{active=false;clearTimeout(timer)}
 },[api,key,query])
 const same=result?.key===key&&result?.api===api
 const pending=!same||result.query!==query
 const status=!key?'idle':!same?'loading':pending?'refreshing':result.error?'error':'success'
 // Extending a confirmed empty query stays empty. Broadening or replacing it
 // must wait for the server rather than claiming that no eligible peers exist.
 const emptyConfirmed=same&&!result.error&&!result.rows.length&&query.trim().toLocaleLowerCase().startsWith(result.query.trim().toLocaleLowerCase())
 return {status,emptyConfirmed,classmates:same?result.rows.filter(row=>row.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())):[],message:'Unable to load classmates. Please retry.',retry:()=>setEpoch(n=>n+1)}
}
