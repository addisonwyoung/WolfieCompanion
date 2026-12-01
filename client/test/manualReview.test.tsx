import './academicDialogSupport'
import { act, render, renderHook, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { meetingMinutes } from '../src/studyGroupPresentation'
import { useInvitationSearch } from '../src/useInvitationSearch'
import ClassmateProfile from '../src/PeerProfileDialog'
import type { Classmate } from '../src/classmates'

test.each([['0','45',45],['1','0',60],['1','30',90],['2','15',135],['24','0',1440],['','45',45],['1','',60],['','',null],['0','0',null],['-1','0',null],['1.5','0',null],['1e1','0',null],[' 1','0',null],['24','1',null],['25','0',null],['0','60',null]])('hours %s and minutes %s produce %s without rewriting inputs',(hours,mins,total)=>{expect(meetingMinutes(String(hours),String(mins))).toBe(total)})

test('invitation search retains current-context matches while pending, rejects late results, and separates errors/empty',async()=>{
 vi.useFakeTimers()
 try {
 const pending:{resolve:(rows:Classmate[])=>void;reject:(reason:Error)=>void}[]=[]
 const api=vi.fn(()=>new Promise<Classmate[]>((resolve,reject)=>pending.push({resolve,reject})))
 const {result,rerender}=renderHook(({context,query})=>useInvitationSearch(api,context,query),{initialProps:{context:'a',query:''}})
 await act(async()=>pending[0].resolve([{student_id:'1',name:'Ada',major:null},{student_id:'2',name:'Grace',major:null}]))
 rerender({context:'a',query:'Ad'});expect(result.current.status).toBe('refreshing');expect(result.current.classmates.map(p=>p.name)).toEqual(['Ada'])
 act(()=>vi.advanceTimersByTime(300));rerender({context:'a',query:'Gra'});act(()=>vi.advanceTimersByTime(300));await act(async()=>pending[1].resolve([]));expect(result.current.status).toBe('refreshing')
 await act(async()=>pending[2].resolve([{student_id:'2',name:'Grace',major:null}]));expect(result.current.status).toBe('success')
 rerender({context:'b',query:'Gra'});expect(result.current.classmates).toEqual([]);expect(result.current.status).toBe('loading');act(()=>vi.advanceTimersByTime(300));await act(async()=>pending[3].reject(Error('Denied')));expect(result.current.status).toBe('error')
 rerender({context:'b',query:'none'});act(()=>vi.advanceTimersByTime(299));expect(pending).toHaveLength(4);act(()=>vi.advanceTimersByTime(1));await act(async()=>pending[4].resolve([]));expect(result.current.status).toBe('success');expect(result.current.classmates).toEqual([])
 rerender({context:'b',query:'nonexistent'});expect(result.current.emptyConfirmed).toBe(true);rerender({context:'b',query:'nonexistentx'});act(()=>vi.advanceTimersByTime(300));expect(api).toHaveBeenLastCalledWith('nonexistentx');expect(pending).toHaveLength(6);expect(result.current.emptyConfirmed).toBe(true);rerender({context:'b',query:'Gra'});expect(result.current.emptyConfirmed).toBe(false)
 } finally {vi.useRealTimers()}
})

test('fast profiles render immediately without a skeleton, while slow profiles reveal it after 175ms',async()=>{
 vi.useFakeTimers()
 try {
  const peer={student_id:'a',name:'Ada',major:null,has_shared_avatar:false};let resolve!:(value:typeof peer)=>void
  const api={detail:vi.fn(()=>new Promise<typeof peer>(done=>{resolve=done})),picture:vi.fn()}
  const props={course:'CSE 416',section:'01',professorFirstName:'Shuai',professorLastName:'Mu',student:'a',onClose:vi.fn(),api}
  const {container,unmount}=render(<ClassmateProfile {...props}/>);expect(container.querySelector('.profile-skeleton')).toBeNull();await act(async()=>resolve(peer));expect(screen.getByText('Ada')).toBeInTheDocument();expect(container.querySelector('.profile-skeleton')).toBeNull();unmount()
  const slow=render(<ClassmateProfile {...props}/>);act(()=>vi.advanceTimersByTime(174));expect(slow.container.querySelector('.profile-skeleton')).toBeNull();act(()=>vi.advanceTimersByTime(1));expect(slow.container.querySelector('.profile-skeleton')).not.toBeNull();await act(async()=>resolve(peer));expect(slow.container.querySelector('.profile-skeleton')).toBeNull()
 } finally {vi.useRealTimers()}
})
