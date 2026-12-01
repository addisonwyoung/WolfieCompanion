import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import NavigationIcon from './NavigationIcon'
import { UnreadContext, unreadApi, useMessageNotifications } from './messagingUnread'
import type { UnreadApi, UnreadCounts } from './messagingUnread'
import { useMessagingRefresh } from './useMessaging'
export function MessagingNotifications({client,userId,children,api:provided}:{client?:SupabaseClient;userId:string;children:ReactNode;api?:UnreadApi}){
 const api=useMemo(()=>provided??(client?unreadApi(client):null),[provided,client])
 return <UnreadSession key={userId} client={client} api={api}>{children}</UnreadSession>
}
function UnreadSession({client,api,children}:{client?:SupabaseClient;api:UnreadApi|null;children:ReactNode}){
 const {epoch,refresh}=useMessagingRefresh(client),[snapshot,setSnapshot]=useState<{api:UnreadApi;counts:UnreadCounts}|null>(null)
 const reads=useRef<{api:UnreadApi|null;active:boolean;acknowledged:Map<string,number>;pending:Map<string,number>}|null>(null)
 useEffect(()=>{const scope={api,active:true,acknowledged:new Map<string,number>(),pending:new Map<string,number>()};reads.current=scope;return()=>{scope.active=false}},[api])
 useEffect(()=>{if(!api)return;const controller=new AbortController();void api.load(controller.signal).then(rows=>{if(!controller.signal.aborted)setSnapshot({api,counts:rows})},()=>{/* Existing counts remain until a confirmed refresh; no extra notification subscriptions. */});return()=>controller.abort()},[api,epoch])
 const markRead=useCallback((id:string,sequence:number)=>{const scope=reads.current;if(!api||!scope?.active||scope.api!==api||sequence<=(scope.acknowledged.get(id)??0)||sequence<=(scope.pending.get(id)??0))return;scope.pending.set(id,sequence);void api.read(id,sequence).then(()=>{if(scope.active){scope.acknowledged.set(id,Math.max(sequence,scope.acknowledged.get(id)??0));refresh()}},()=>{/* Visible refresh retries failed read positions. */}).finally(()=>{if(scope.pending.get(id)===sequence)scope.pending.delete(id)})},[api,refresh])
 return <UnreadContext.Provider value={{counts:snapshot?.api===api?snapshot.counts:{},markRead}}>{children}</UnreadContext.Provider>
}
export function MessagesNavigation({active,onClick}:{active:boolean;onClick:()=>void}){
 const {counts}=useMessageNotifications(),total=Object.values(counts).reduce((sum,n)=>sum+n,0)
 return <button className={`header-nav-button${total?' dm-nav-unread':''}`} aria-pressed={active} aria-current={active?'page':undefined} onClick={onClick}><span className="nav-message-icon"><NavigationIcon kind="messages"/>{total>0&&<span className="nav-unread-dot" aria-hidden="true"/>}</span>Messages{total>0&&<span className="sr-only" aria-label={`${total} unread messages`}>{total} unread messages</span>}</button>
}
