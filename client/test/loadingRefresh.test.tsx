import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { useStudentPrivacy } from '../src/useStudentPrivacy'
import { useFriendships } from '../src/useFriendships'
import { BlockedStudentsSection } from '../src/StudentPrivacyControls'
import { privacyChangedEvent } from '../src/studentPrivacy'
import type { BlockedStudent, StudentPrivacyApi } from '../src/studentPrivacy'
import type { FriendApi, FriendRequest, FriendRelationship, FriendStudent } from '../src/friendshipApi'

function deferred<T>() { let resolve!:(value:T)=>void,reject!:(error:unknown)=>void;const promise=new Promise<T>((yes,no)=>{resolve=yes;reject=no});return {promise,resolve,reject} }
function privacyFixture() {
 const reads:ReturnType<typeof deferred<BlockedStudent[]>>[]=[],write=deferred<void>()
 const api:StudentPrivacyApi={blocks:vi.fn(()=>{const read=deferred<BlockedStudent[]>();reads.push(read);return read.promise}),block:vi.fn(()=>write.promise),unblock:vi.fn(()=>write.promise),warnings:vi.fn(async()=>[]),dismiss:vi.fn(async()=>{}),groupPicture:vi.fn(async()=>new Blob())}
 return {api,reads,write}
}
const blocked:BlockedStudent={student_id:'blocked',name_snapshot:'Saved name',created_at:'2026-11-30T00:00:00Z'}

test('loaded empty blocked list survives focus refresh without loading flicker or collapsing',async()=>{
 const f=privacyFixture();function View(){const privacy=useStudentPrivacy(f.api,'self');return <BlockedStudentsSection privacy={privacy}/>}
 render(<View/>);fireEvent.click(screen.getByText('Blocked Students'));expect(screen.getByText('Loading blocked students…')).toBeInTheDocument()
 await act(async()=>f.reads[0].resolve([]));const empty=screen.getByText('You have not blocked any students.')
 act(()=>window.dispatchEvent(new Event('focus')));await waitFor(()=>expect(f.reads).toHaveLength(2))
 expect(screen.queryByText('Loading blocked students…')).not.toBeInTheDocument();expect(screen.getByText('You have not blocked any students.')).toBe(empty);expect(empty.closest('details')).toHaveAttribute('open')
 await act(async()=>f.reads[1].resolve([]));expect(screen.getByText('You have not blocked any students.')).toBe(empty)
})

test('blocked snapshots refresh quietly, expose failures, and clear session/authorization failures',async()=>{
 const f=privacyFixture(),{result}=renderHook(()=>useStudentPrivacy(f.api,'self'))
 expect(result.current.loading).toBe(true);await act(async()=>f.reads[0].resolve([blocked]));expect(result.current.loading).toBe(false)
 act(()=>window.dispatchEvent(new Event('focus')));expect(result.current.blocks).toEqual([blocked]);expect(result.current.loading).toBe(false)
 await act(async()=>f.reads[1].reject(Error('Offline')));expect(result.current.error).toMatch(/could not be refreshed/);expect(result.current.blocks).toEqual([blocked])
 act(()=>{void result.current.refresh()});await act(async()=>f.reads[2].reject(Object.assign(Error('Denied'),{code:'42501'})))
 expect(result.current.blocks).toEqual([]);expect(result.current.outgoing.size).toBe(0);expect(result.current.error).not.toBe('')
 act(()=>{void result.current.refresh()});expect(result.current.loading).toBe(true);await act(async()=>f.reads[3].resolve([]));expect(result.current.error).toBe('')
})

test('blocked account/API changes mask snapshots and ignore old in-flight responses',async()=>{
 const f=privacyFixture(),next=privacyFixture();const {result,rerender}=renderHook(({actor,api})=>useStudentPrivacy(api,actor),{initialProps:{actor:'a',api:f.api}})
 await act(async()=>f.reads[0].resolve([blocked]));act(()=>window.dispatchEvent(new Event('focus')))
 rerender({actor:'b',api:next.api});expect(result.current.loading).toBe(true);expect(result.current.blocks).toEqual([])
 await act(async()=>f.reads[1].resolve([blocked]));expect(result.current.blocks).toEqual([])
 await act(async()=>next.reads[0].resolve([]));expect(result.current.loading).toBe(false)
})

test('blocking uses action busy state and an older background snapshot cannot undo a confirmed mutation',async()=>{
 const f=privacyFixture(),{result}=renderHook(()=>useStudentPrivacy(f.api,'self'));await act(async()=>f.reads[0].resolve([]))
 act(()=>window.dispatchEvent(new Event('focus')));act(()=>{void result.current.mutate('blocked',true)})
 expect(result.current.busy.has('blocked')).toBe(true);expect(result.current.loading).toBe(false)
 await act(async()=>f.write.resolve());expect(result.current.outgoing.has('blocked')).toBe(true);expect(result.current.busy.size).toBe(0)
 await act(async()=>f.reads[1].resolve([]));await waitFor(()=>expect(f.reads).toHaveLength(3));expect(result.current.outgoing.has('blocked')).toBe(true)
 await act(async()=>f.reads[2].resolve([blocked]));expect(result.current.blocks).toEqual([blocked])
})

function friendsFixture() {
 const inbox:ReturnType<typeof deferred<FriendRequest[]>>[]=[],friends:ReturnType<typeof deferred<FriendStudent[]>>[]=[],relationships:ReturnType<typeof deferred<FriendRelationship[]>>[]=[]
 const send=deferred<string>()
 const api:FriendApi={inbox:vi.fn(()=>{const read=deferred<FriendRequest[]>();inbox.push(read);return read.promise}),friends:vi.fn(()=>{const read=deferred<FriendStudent[]>();friends.push(read);return read.promise}),relationships:vi.fn(()=>{const read=deferred<FriendRelationship[]>();relationships.push(read);return read.promise}),directory:vi.fn(async()=>[]),profile:vi.fn(async()=>null),picture:vi.fn(async()=>new Blob()),respond:vi.fn(async()=>{}),unfriend:vi.fn(async()=>{}),send:vi.fn(()=>send.promise),sendToStudent:vi.fn(async()=> 'request')}
 return {api,inbox,friends,relationships,send}
}
const client={} as SupabaseClient
const friend:FriendStudent={student_id:'peer',name:'Peer',major:null,has_shared_avatar:false}
const request:FriendRequest={request_id:'request',sender_id:'peer',sender_name:'Peer',sender_major:null,created_at:'2026-11-30T00:00:00Z'}
const relationship:FriendRelationship={student_id:'peer',relationship:'outgoing_pending',request_id:'request'}
async function complete(f:ReturnType<typeof friendsFixture>,n:number,empty=false) { await act(async()=>{f.inbox[n].resolve(empty?[]:[request]);f.friends[n].resolve(empty?[]:[friend]);f.relationships[n].resolve(empty?[]:[relationship])}) }

test.each([false,true])('friends, requests, relationships keep successful focus snapshots, including empty=%s',async empty=>{
 const f=friendsFixture(),{result}=renderHook(()=>useFriendships(f.api,client,'self','CSE 416','01','Shuai','Mu'))
 expect(result.current.friends.status).toBe('loading');expect(result.current.inbox.status).toBe('loading');await complete(f,0,empty)
 act(()=>window.dispatchEvent(new Event('focus')));await waitFor(()=>expect(f.inbox).toHaveLength(2))
 expect(result.current.friends).toEqual({status:'success',data:empty?[]:[friend]});expect(result.current.inbox).toEqual({status:'success',data:empty?[]:[request]});expect(result.current.relationships).toEqual({status:'success',data:empty?[]:[relationship]});await complete(f,1,empty)
})

test('friend refresh failure is visible and removes unconfirmed snapshots',async()=>{
 const f=friendsFixture(),{result}=renderHook(()=>useFriendships(f.api,client,'self','CSE 416','01','Shuai','Mu'));await complete(f,0)
 act(()=>window.dispatchEvent(new Event('focus')));await act(async()=>{f.inbox[1].reject(Error('Denied'));f.friends[1].reject(Error('Denied'));f.relationships[1].reject(Error('Denied'))})
 expect(result.current.friends).toEqual({status:'error',data:[]});expect(result.current.inbox).toEqual({status:'error',data:[]});expect(result.current.relationshipById.size).toBe(0)
 act(()=>result.current.retry());expect(result.current.friends.status).toBe('loading');await complete(f,2);expect(result.current.friends.status).toBe('success')
})

test('privacy invalidation hides old friends immediately, and stale focus requests cannot overwrite it',async()=>{
 const f=friendsFixture(),{result}=renderHook(()=>useFriendships(f.api,client,'self','CSE 416','01','Shuai','Mu'));await complete(f,0)
 act(()=>window.dispatchEvent(new Event('focus')));act(()=>window.dispatchEvent(new Event(privacyChangedEvent)))
 expect(result.current.friends).toEqual({status:'loading',data:[]});expect(result.current.inbox.data).toEqual([]);expect(result.current.relationshipById.size).toBe(0)
 await complete(f,1);expect(result.current.friends.data).toEqual([]);await complete(f,2,true);expect(result.current.friends).toEqual({status:'success',data:[]})
})

test('rapid course changes, account changes, and API replacement never display incompatible snapshots',async()=>{
 const f=friendsFixture(),g=friendsFixture();const {result,rerender}=renderHook(({actor,course,api})=>useFriendships(api,client,actor,course,'01','Shuai','Mu'),{initialProps:{actor:'self',course:'CSE 416',api:f.api}});await complete(f,0)
 rerender({actor:'self',course:'CSE 310',api:f.api});expect(result.current.friends.data).toEqual([friend]);expect(result.current.relationshipById.size).toBe(0)
 rerender({actor:'other',course:'CSE 416',api:f.api});expect(result.current.inbox.data).toEqual([]);await act(async()=>{f.inbox[1].resolve([request]);f.relationships[1].resolve([relationship])});expect(result.current.friends.data).toEqual([])
 rerender({actor:'other',course:'CSE 416',api:g.api});await act(async()=>{f.inbox[2].resolve([request]);f.relationships[2].resolve([relationship]);f.friends[1].resolve([friend])});expect(result.current.friends.data).toEqual([]);await complete(g,0,true);expect(result.current.friends.status).toBe('success')
})

test('an unrelated friend mutation does not replace loaded lists with global loading indicators',async()=>{
 const f=friendsFixture(),{result}=renderHook(()=>useFriendships(f.api,client,'self','CSE 416','01','Shuai','Mu'));await complete(f,0)
 act(()=>{void result.current.send('CSE 416','01','Shuai','Mu','new-peer')});expect(result.current.busyIds.has('new-peer')).toBe(true);expect(result.current.inbox.status).toBe('success');expect(result.current.friends.status).toBe('success')
 await act(async()=>f.send.resolve('new-request'));expect(result.current.busyIds.size).toBe(0);expect(result.current.friends.status).toBe('success');await complete(f,1)
})

test('realtime relationship deletion refreshes quietly and rejects stale reads even when its new record is empty',async()=>{
 const callbacks:((payload:{new:Record<string,unknown>;old:Record<string,unknown>})=>void)[]=[]
 const channel={on:vi.fn((_event:string,_filter:unknown,callback:typeof callbacks[number])=>{callbacks.push(callback);return channel}),subscribe:vi.fn()}
 const realtime={channel:vi.fn(()=>channel),removeChannel:vi.fn()} as unknown as SupabaseClient
 const f=friendsFixture(),{result}=renderHook(()=>useFriendships(f.api,realtime,'self','CSE 416','01','Shuai','Mu'));await complete(f,0)
 act(()=>window.dispatchEvent(new Event('focus')));act(()=>callbacks[1]({new:{},old:{user_id:'self',friend_id:'peer'}}))
 expect(result.current.friends).toEqual({status:'success',data:[friend]});expect(result.current.relationshipById.size).toBe(1)
 await complete(f,1);expect(result.current.friends.data).toEqual([friend]);await complete(f,2,true);expect(result.current.friends).toEqual({status:'success',data:[]})
})

test('a pre-mutation refresh cannot overwrite a confirmed friend request in the same render batch',async()=>{
 const f=friendsFixture(),{result}=renderHook(()=>useFriendships(f.api,client,'self','CSE 416','01','Shuai','Mu'))
 const none:FriendRelationship={student_id:'peer',relationship:'none',request_id:null}
 await act(async()=>{f.inbox[0].resolve([]);f.friends[0].resolve([]);f.relationships[0].resolve([none])})
 act(()=>window.dispatchEvent(new Event('focus')));act(()=>{void result.current.send('CSE 416','01','Shuai','Mu','peer')})
 await act(async()=>{f.send.resolve('new-request');await Promise.resolve();await Promise.resolve();f.inbox[1].resolve([]);f.friends[1].resolve([]);f.relationships[1].resolve([none])})
 expect(result.current.relationshipById.get('peer')).toMatchObject({relationship:'outgoing_pending',request_id:'new-request'})
 await waitFor(()=>expect(f.relationships).toHaveLength(3));await complete(f,2)
})
