import StudentInitials from './StudentInitials'
import { SharedGroupWarningBanner, StudentBlockAction } from './StudentPrivacyControls'
import type { StudentPrivacyApi } from './studentPrivacy'
import type { StudentPrivacyController } from './useStudentPrivacy'
import type { ReactNode } from 'react'
import { readableTimestampTime } from './dateTime'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import GroupPicker from './GroupPicker'
import GroupMembershipControls from './GroupMembershipControls'
import { useGroupChat } from './useGroupChat'
import { conversationKey } from './groupMessaging'
import type { GroupApi, GroupDetail } from './groupMessaging'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { MessagingApi, Target } from './messaging'
import { unreadCount, useMessageNotifications } from './messagingUnread'
import { useDirectChat, useMessageInbox, useMessagingRefresh } from './useMessaging'
import './Messages.css'

function MessageIcon({kind='message'}:{kind?:'message'|'group'|'settings'|'back'|'close'|'plus'|'add'}){
 const paths={message:'M4 4h16v12H9l-5 4V4Z',group:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M16 3a4 4 0 0 1 0 8M22 21v-2a4 4 0 0 0-3-3.87M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0',settings:'M4 7h16M4 17h16M8 4v6M16 14v6',back:'m14 6-6 6 6 6',close:'m6 6 12 12M6 18 18 6',plus:'M12 5v14M5 12h14',add:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M20 6v6M17 9h6'}
 return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[kind]}/></svg>
}
function ChatAvatar({name,group=false,identity}:{name:string;group?:boolean;identity?:string}){
 return group?<span className="avatar dm-avatar dm-group-avatar" aria-hidden="true"><MessageIcon kind="group"/></span>:<StudentInitials className="dm-avatar" name={name} identity={identity??name}/>
}
function dayKey(value:string){return new Date(value).toLocaleDateString()}
function dayLabel(value:string){const today=new Date(),yesterday=new Date();yesterday.setDate(today.getDate()-1);return dayKey(value)===dayKey(today.toISOString())?'Today':dayKey(value)===dayKey(yesterday.toISOString())?'Yesterday':new Date(value).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})}
function ChatEmpty({inbox=false}:{inbox?:boolean}){
 return <div className="dm-empty-content"><span className="dm-empty-icon"><MessageIcon/></span><h2>{inbox?'No conversations yet':'Your messages'}</h2><p>{inbox?"Visit a student's profile to start a conversation. Your conversations will appear here.":"Select a conversation to start chatting, or visit a student's profile to start a new conversation."}</p></div>
}

function ChatView({chat,userId,onClose,group,headerActions,privacyNotice,settingsPanel}:{chat:ReturnType<typeof useDirectChat>;userId:string;onClose:()=>void;group?:GroupDetail|null;headerActions?:ReactNode;privacyNotice?:ReactNode;settingsPanel?:ReactNode}){
 const {markRead}=useMessageNotifications()
 const heading=useRef<HTMLHeadingElement>(null),history=useRef<HTMLDivElement>(null),nearBottom=useRef(true),oldHeight=useRef<{height:number;top:number}|null>(null),lastSequence=useRef(0)
 const [newMessages,setNewMessages]=useState(false)
 const composer=useRef<HTMLTextAreaElement>(null)
 useLayoutEffect(()=>{const node=composer.current;if(node){node.style.height='auto';node.style.height=`${Math.min(node.scrollHeight+2,128)}px`}},[chat.draft,chat.contact])
 useEffect(()=>{const timer=setTimeout(()=>heading.current?.focus(),0);return()=>clearTimeout(timer)},[])
 const markVisible=useCallback(()=>{const last=chat.messages.at(-1);if(last&&nearBottom.current&&document.visibilityState!=='hidden'&&!document.querySelector('dialog[open]'))markRead(group?'group:'+last.conversation_id:last.conversation_id,last.sequence)},[chat.messages,markRead,group])
 useEffect(()=>{const read=()=>markVisible();read();window.addEventListener('focus',read);document.addEventListener('visibilitychange',read);document.addEventListener('focusin',read);return()=>{window.removeEventListener('focus',read);document.removeEventListener('visibilitychange',read);document.removeEventListener('focusin',read)}} , [markVisible])
 function bottom(){const node=history.current;if(node){node.scrollTop=node.scrollHeight;nearBottom.current=true;setNewMessages(false);markVisible()}}
 useLayoutEffect(()=>{const node=history.current;if(!node)return;const sequence=chat.messages.at(-1)?.sequence??0
  if(oldHeight.current){node.scrollTop=oldHeight.current.top+node.scrollHeight-oldHeight.current.height;oldHeight.current=null}
  else if(nearBottom.current){node.scrollTop=node.scrollHeight;setNewMessages(false)}else if(sequence>lastSequence.current)setNewMessages(true)
  lastSequence.current=sequence
 },[chat.messages])
 return <section className="dm-chat" aria-labelledby="dm-chat-heading"><header className="dm-chat-header"><button className="dm-icon-button dm-back" aria-label="Back to conversations" title="Back to conversations" onClick={onClose}><MessageIcon kind="back"/></button><ChatAvatar name={chat.contact?.name??'Conversation'} identity={chat.contact?.student_id} group={!!group}/><div className="dm-chat-identity"><h2 id="dm-chat-heading" tabIndex={-1} ref={heading} title={chat.contact?.name}>{chat.contact?.name??'Conversation'}</h2>{group&&<span className="group-member-count">{group.members.length} members</span>}</div>{headerActions}</header>
  {privacyNotice}
  {settingsPanel}
  {chat.loading&&<p role="status">Loading chat…</p>}
  {chat.contact===null&&<p role="status">This contact is unavailable.</p>}
  {chat.error&&<div role="alert"><p>{chat.error}</p>{chat.attempt?.status!=='failed'&&<button onClick={chat.retry}>Retry chat</button>}</div>}
  <div ref={history} className="dm-history" role="region" aria-label="Message history" tabIndex={0} onScroll={()=>{const node=history.current!;nearBottom.current=node.scrollHeight-node.scrollTop-node.clientHeight<60;if(nearBottom.current){setNewMessages(false);markVisible()}}}>
   {chat.more&&<button disabled={chat.paging} onClick={()=>{const node=history.current!;oldHeight.current={height:node.scrollHeight,top:node.scrollTop};void chat.loadOlder().then(loaded=>{if(!loaded)oldHeight.current=null})}}>{chat.paging?'Loading older…':'Load older messages'}</button>}
   {!chat.loading&&chat.contact&&chat.messages.length===0&&(group?<div className="dm-group-empty"><svg aria-hidden="true" viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M5 4h14v12H9l-4 4V4Z"/></svg><p>{group.joined_after_sequence>0?'No messages since you joined. Earlier messages are private.':'No messages yet.'}</p><span>Messages shared here will appear in this conversation.</span></div>:<div className="dm-group-empty"><MessageIcon/><p>No messages yet.</p><span>Say hello to start the conversation.</span></div>)}
   <ol className="dm-message-list">{chat.messages.map((row,index)=>{
    const previous=chat.messages[index-1],next=chat.messages[index+1],sent=row.sender_id===userId,name=row.sender_name??chat.contact?.name??'Other participant'
    const sameGroup=(other:typeof row|undefined)=>!!other&&other.sender_id===row.sender_id&&(row.sender_id!==null||other.sender_name===row.sender_name)&&dayKey(other.created_at)===dayKey(row.created_at)&&Math.abs(Date.parse(row.created_at)-Date.parse(other.created_at))<=5*60*1000
    const first=!sameGroup(previous),last=!sameGroup(next),newDay=!previous||dayKey(previous.created_at)!==dayKey(row.created_at)
    return <li key={row.id} className="dm-history-item">{newDay&&<div className="dm-date-separator"><span>{dayLabel(row.created_at)}</span></div>}<div className={`dm-message-row ${sent?'dm-outgoing':'dm-incoming'} ${first?'dm-group-start':''}`}>{!sent&&<span className="dm-message-avatar">{first&&<ChatAvatar name={name} identity={row.sender_id??name}/>}</span>}<div className="dm-message-content">{group&&!sent&&first&&<span className="dm-author">{name}</span>}<div className={`dm-message ${sent?'dm-sent':'dm-received'}`} tabIndex={0} title={new Date(row.created_at).toLocaleString()}><p>{row.body}</p></div><time className={last?'':'dm-time-repeated'} dateTime={row.created_at}>{readableTimestampTime(row.created_at)}</time></div></div></li>
   })}</ol>
  </div>
  {newMessages&&<button className="dm-new-messages" onClick={bottom}>New messages — jump to latest</button>}
  {chat.contact&&!chat.contact.can_send&&<p role="status">{group ? 'Sending is unavailable in this group. At least three eligible active members are required; saved messages remain available.' : chat.contact.reason==='own_closed' ? 'Your direct messaging preference is No one. This conversation is read-only; saved messages remain available.' : chat.contact.reason==='friendship_required' ? 'Your Friends only preference requires an accepted friendship. This conversation is read-only; saved messages remain available.' : 'Direct messaging is unavailable for this contact. Saved messages remain available. Both students must permit messaging.'}</p>}
  {chat.contact&&<form className="dm-composer" onSubmit={event=>{event.preventDefault();void chat.send()}}>
   <label htmlFor="dm-text" className="sr-only">Message</label>
   <div className="dm-compose-row"><textarea ref={composer} id="dm-text" rows={1} placeholder="Type a message…" value={chat.draft} readOnly={!!chat.attempt} disabled={!chat.contact.can_send} aria-describedby="dm-help" onChange={event=>chat.setDraft(event.target.value)} onKeyDown={event=>{if(event.key==='Enter'&&!event.shiftKey&&!event.nativeEvent.isComposing){event.preventDefault();void chat.send()}}}/>
   {chat.attempt?.status!=='failed'&&<button className="primary dm-send" aria-label={chat.attempt?'Sending…':'Send'} title="Send message" disabled={!!chat.attempt||!chat.contact.can_send}><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m22 2-7 20-4-9-9-4 20-7Z"/><path d="M22 2 11 13"/></svg></button>}</div>
   <p id="dm-help" className="field-help">Enter to send · Shift+Enter for a new line · Up to 2000 characters</p>
   {chat.attempt?.status==='failed'&&<div><p>Your send was not confirmed; it may already have been delivered. Retry sends this same attempt once.</p><button type="button" onClick={()=>void chat.send(true)} disabled={!chat.contact.can_send}>Retry send</button><button type="button" onClick={chat.discard}>Discard draft</button></div>}
   {chat.attempt?.status==='pending'&&<p role="status">Sending message…</p>}
  </form>}
 </section>
}
function DirectChatOptions({privacy,student,name}:{privacy:StudentPrivacyController;student:string;name:string}){
 const menu=useRef<HTMLDetailsElement>(null),trigger=useRef<HTMLElement>(null)
 useEffect(()=>{
  const dismiss=(event:PointerEvent)=>{if(menu.current&&!menu.current.contains(event.target as Node))menu.current.open=false}
  document.addEventListener('pointerdown',dismiss)
  return()=>document.removeEventListener('pointerdown',dismiss)
 },[])
 return <details ref={menu} className="dm-contact-options" onKeyDown={event=>{if(event.key==='Escape'&&menu.current?.open){event.preventDefault();menu.current.open=false;trigger.current?.focus()}}}>
  <summary ref={trigger} className="dm-icon-button" aria-label="Conversation options" title="Conversation options"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg></summary>
  <div className="dm-contact-options-panel"><StudentBlockAction privacy={privacy} student={student} name={name}/></div>
 </details>
}
function DirectChat({api,target,userId,epoch,onSent,onClose,privacy}:{api:MessagingApi;target:Target;userId:string;epoch:number;onSent:()=>void;onClose:()=>void;privacy?:StudentPrivacyController}){
 const chat=useDirectChat(api,target,userId,epoch,onSent)
 return <ChatView chat={chat} userId={userId} onClose={onClose} headerActions={chat.contact&&privacy&&<DirectChatOptions privacy={privacy} student={target.student} name={chat.contact.name}/>}/>
}
function GroupChat({api,id,userId,epoch,onSent,onClose,onLeft,privacyApi}:{api:GroupApi;id:string;userId:string;epoch:number;onSent:()=>void;onClose:()=>void;onLeft:()=>void;privacyApi?:StudentPrivacyApi}){
 const chat=useGroupChat(api,id,userId,epoch,onSent),[adding,setAdding]=useState(false),[settingsOpen,setSettingsOpen]=useState(false),settingsButton=useRef<HTMLButtonElement>(null)
 useEffect(()=>{if(!chat.loading&&chat.contact===null)onLeft()},[chat.loading,chat.contact,onLeft])
 const view=(controls?:ReactNode,notice?:ReactNode,feedback?:ReactNode)=><ChatView chat={chat} group={chat.detail} userId={userId} onClose={onClose} privacyNotice={notice} headerActions={chat.detail&&<div className="group-header-tools"><button className="dm-icon-button" aria-label="Group Settings" title="Group Settings" ref={settingsButton} aria-expanded={settingsOpen} aria-controls={`group-settings-${id}`} onClick={()=>setSettingsOpen(open=>!open)}><MessageIcon kind="settings"/></button></div>} settingsPanel={chat.detail&&<><section hidden={!settingsOpen} id={`group-settings-${id}`} className="group-settings-panel" aria-labelledby={`group-settings-heading-${id}`}><div className="section-top"><h3 id={`group-settings-heading-${id}`}>Group Settings</h3><button className="dm-icon-button" aria-label="Close group settings" title="Close group settings" onClick={()=>{setSettingsOpen(false);settingsButton.current?.focus()}}><MessageIcon kind="close"/></button></div><section className="group-settings-members" aria-label="Group members"><div className="section-top"><h4>Members</h4>{chat.detail.can_add&&<button className="dm-add-members" disabled={chat.detail.members.length>=50} onClick={()=>setAdding(true)}><MessageIcon kind="add"/>Add members</button>}</div><ul>{chat.detail.members.map(member=><li key={member.student_id}><ChatAvatar name={member.name} identity={member.student_id}/><span>{member.name}</span>{member.student_id===chat.detail?.creator_id&&<small>Creator</small>}</li>)}</ul></section>{controls}</section>{!settingsOpen&&feedback}</>}/>
 return <>{chat.detail?<GroupMembershipControls api={api} group={chat.detail} onChanged={onSent} onLeft={onLeft}>{(controls,leaveControl,leaveDisabled,feedback)=>view(controls,<SharedGroupWarningBanner api={privacyApi} userId={userId} context="messaging" groupId={chat.detail?.members.some(member=>member.student_id===userId)&&chat.contact?id:null} leaveControl={leaveControl} leaveDisabled={leaveDisabled}/>,feedback)}</GroupMembershipControls>:view()}{adding&&chat.detail&&<GroupPicker api={api} group={chat.detail} onClose={()=>setAdding(false)} onDone={()=>{setAdding(false);onSent()}}/>}</>
}
export default function Messages({api,client,userId,initialTarget,privacy,privacyApi}:{api:MessagingApi;client?:SupabaseClient;userId:string;initialTarget:Target|null;privacy?:StudentPrivacyController;privacyApi?:StudentPrivacyApi}){
 const [target,setTarget]=useState<Target|{group:string}|null>(initialTarget)
 const {counts}=useMessageNotifications()
 const {epoch,refresh}=useMessagingRefresh(client),inbox=useMessageInbox(api,epoch)
 const title=useRef<HTMLHeadingElement>(null),[creating,setCreating]=useState(false)
 function close(){setTarget(null);setTimeout(()=>title.current?.focus(),0)}
 return <section className={`dm-workspace ${target?'dm-has-chat':''}`} aria-labelledby="dm-title"><div className="section-top"><h1 id="dm-title" tabIndex={-1} ref={title}>Messages</h1>{api.groups&&<button className="dm-new-group" onClick={()=>setCreating(true)}><MessageIcon kind="plus"/>New group</button>}</div><div className="dm-layout"><aside className="dm-inbox" aria-label="Saved conversations"><h2>Conversations</h2>
  {inbox.loading&&<p role="status">Loading conversations…</p>}{inbox.error&&<div role="alert"><p>{inbox.error}</p><button onClick={inbox.retry}>Retry conversations</button></div>}
  {!inbox.loading&&!inbox.error&&!inbox.rows.length&&<ChatEmpty inbox/>}
  <ul>{inbox.rows.map(row=>{const kind=row.kind??'direct',count=unreadCount(counts,row.conversation_id,kind),selected=target&&('group' in target?kind==='group'&&target.group===row.conversation_id:kind==='direct'&&target.student===row.student_id);return <li key={conversationKey(row.conversation_id,kind)}><button className={count?'dm-conversation-unread':undefined} aria-pressed={!!selected} onClick={()=>{if(kind==='group')setTarget({group:row.conversation_id});else if(row.student_id)setTarget({student:row.student_id})}}><ChatAvatar name={row.name} identity={row.student_id??row.conversation_id} group={kind==='group'}/><span className="dm-conversation-copy"><span className="dm-conversation-top"><strong title={row.name}>{row.name}</strong>{row.message_time!==null&&<time dateTime={row.message_time??row.last_message_at}>{dayKey(row.message_time??row.last_message_at)===dayKey(new Date().toISOString())?readableTimestampTime(row.message_time??row.last_message_at):new Date(row.message_time??row.last_message_at).toLocaleDateString(undefined,{month:'short',day:'numeric'})}</time>}</span><span className="dm-conversation-bottom"><span className="dm-preview">{row.preview??'No messages since you joined.'}</span>{count>0&&<span className="dm-unread-badge" aria-label={`${count} unread messages`}>{count>99?'99+':count}</span>}</span>{kind==='group'&&<small>{row.member_count} members</small>}</span></button></li>})}</ul>
  {inbox.more&&<button disabled={inbox.paging} onClick={()=>void inbox.loadMore()}>{inbox.paging?'Loading…':'Load more conversations'}</button>}
 </aside>{target?('group' in target?(api.groups?<GroupChat key={`${userId}:group:${target.group}`} privacyApi={privacyApi} api={api.groups} id={target.group} userId={userId} epoch={epoch} onSent={refresh} onClose={close} onLeft={()=>{inbox.removeGroup(target.group);refresh();close()}}/>:<p role="status">Group messaging is unavailable.</p>):<DirectChat key={`${userId}:direct:${target.student}:${target.course??''}`} privacy={privacy} api={api} target={target} userId={userId} epoch={epoch} onSent={refresh} onClose={close}/>):<section className="dm-no-selection" aria-label="Your messages"><ChatEmpty/></section>}</div>{creating&&api.groups&&<GroupPicker api={api.groups} onClose={()=>setCreating(false)} onDone={group=>{setCreating(false);setTarget({group:group.group_id});refresh()}}/>}</section>
}
