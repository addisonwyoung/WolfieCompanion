import './academicDialogSupport'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import StudyBoard from '../src/StudyBoard'
import StudyInvitationPicker from '../src/StudyInvitationPicker'
import { studyGroupApi } from '../src/studyGroupApi'
import type { StudyGroup, StudyGroupApi } from '../src/studyGroupApi'
import type { SupabaseClient } from '@supabase/supabase-js'

const group:StudyGroup={group_id:'group',course_code:'CSE 416',course_section:'01',name:'Team',owner_id:'owner',created_at:'2026-11-30T12:00:00Z',my_status:'accepted',members:[{user_id:'author',name:'Author',status:'accepted',role:'member',study_role:null}],availability:[],tasks:[{id:'task',title:'Shared idea',details:'Full details',is_complete:false,created_by:'author',created_by_name:'Author',created_at:'2026-11-30T12:00:00Z'}],professor_first_name:null,professor_last_name:null,semester:null,academic_year:null,can_invite:true,pending_count:0,invitation_id:null,expires_at:null,invitation_state:null,inviter:null,outgoing_invitations:[]}
function board(userId='author'){
 const api={updateTask:vi.fn().mockResolvedValue(undefined),addTask:vi.fn().mockResolvedValue('id'),setTaskColor:vi.fn().mockResolvedValue(undefined),setTaskComplete:vi.fn().mockResolvedValue(undefined),deleteTask:vi.fn().mockResolvedValue(undefined)} as unknown as StudyGroupApi
 const mutate=(action:()=>Promise<unknown>,done?:()=>void)=>{void action().then(done).catch(()=>{})}
 const props={group,api,userId,busy:false,operation:'',mutate}
 return {api,props,...render(<StudyBoard {...props}/>)}
}
test('selected color is submitted and failed additions preserve draft and selected color',async()=>{
 const {api}=board();vi.mocked(api.addTask).mockRejectedValueOnce(Error('Offline'))
 fireEvent.click(screen.getByRole('button',{name:/Add note/}));fireEvent.change(screen.getByLabelText('Task or note'),{target:{value:'New idea'}})
 fireEvent.click(within(screen.getByRole('group',{name:'Note color'})).getByRole('radio',{name:'Lavender'}));fireEvent.click(screen.getByRole('button',{name:'Post note'}))
 await waitFor(()=>expect(api.addTask).toHaveBeenCalledWith('group','New idea','','lavender'))
 expect(screen.getByLabelText('Task or note')).toHaveValue('New idea');expect(within(screen.getByRole('group',{name:'Note color'})).getByRole('radio',{name:'Lavender'})).toBeChecked()
 fireEvent.click(screen.getByRole('button',{name:'Post note'}));await waitFor(()=>expect(screen.getByLabelText('Task or note')).toHaveValue(''))
})
test.each(['author','owner','other'])('only note author can recolor; existing completion and delete permissions retained: %s',async userId=>{
 const {api}=board(userId)
 const actions=screen.queryByLabelText('Actions for Shared idea')
 if(actions)fireEvent.click(actions)
 expect(screen.queryAllByRole('radio')).toHaveLength(userId==='author'?6:0)
 if(userId==='other')expect(screen.queryByRole('button',{name:'Delete note: Shared idea'})).toBeNull()
 else expect(screen.getByRole('button',{name:'Delete note: Shared idea'})).toBeInTheDocument()
 if(userId==='author'){
  fireEvent.click(screen.getByRole('radio',{name:'Peach'}));await waitFor(()=>expect(api.setTaskColor).toHaveBeenCalledWith('task','peach'))
  fireEvent.keyDown(screen.getByLabelText('Actions for Shared idea'),{key:'Escape'});expect(screen.getByLabelText('Actions for Shared idea')).toHaveFocus()
 }
 fireEvent.click(screen.getByRole('checkbox',{name:'Complete task: Shared idea'}));expect(api.setTaskComplete).toHaveBeenCalledWith('task',true)
})
test('completed notes retain persisted color when reopened and after refresh',()=>{
 const {props,rerender}=board();rerender(<StudyBoard {...props} group={{...group,tasks:[{...group.tasks[0],color:'blue',is_complete:true}]}}/> )
 const completed=screen.getByText('Completed (1)').closest('details')!;expect(completed).not.toHaveAttribute('open');fireEvent.click(screen.getByText('Completed (1)'))
 expect(screen.getByRole('checkbox',{name:'Reopen task: Shared idea'})).toBeChecked()
 expect(screen.getByText('Shared idea').closest('li')).toHaveStyle('--note-bg: #E2ECF9')
 rerender(<StudyBoard {...props} group={{...group,tasks:[{...group.tasks[0],color:'blue'}]}}/> )
 expect(screen.getByText('Shared idea').closest('li')).toHaveStyle('--note-bg: #E2ECF9')
})
test('color adapters validate the palette and retain legacy creation RPC compatibility',async()=>{
 const rpc=vi.fn().mockResolvedValue({data:'id',error:null}),api=studyGroupApi({rpc} as unknown as SupabaseClient)
 await api.addTask('group',' Title ',' Details ');expect(rpc).toHaveBeenLastCalledWith('add_study_group_task',{p_group_id:'group',p_title:'Title',p_details:'Details'})
 await api.addTask('group','Title','','pink');expect(rpc).toHaveBeenLastCalledWith('add_colored_study_group_task',expect.objectContaining({p_color:'pink'}))
 await api.setTaskColor!('task','green');expect(rpc).toHaveBeenLastCalledWith('set_study_group_task_color',{p_task_id:'task',p_color:'green'})
 await expect(api.setTaskColor!('task','invalid' as 'green')).rejects.toThrow('supported note color')
})
test('empty invitation search is distinct from failed requests and loading',async()=>{
 const api={candidates:vi.fn().mockResolvedValue([])} as unknown as StudyGroupApi
 render(<StudyInvitationPicker api={api} group={group} disabled={false} onInvite={vi.fn()}/> )
 await screen.findByText('No eligible classmates found');expect(screen.getByRole('button',{name:'Send invitations'})).toBeDisabled()
 let reject!:(error:Error)=>void;vi.mocked(api.candidates).mockReturnValueOnce(new Promise((_,no)=>{reject=no}))
 fireEvent.change(screen.getByPlaceholderText('Search eligible classmates by name'),{target:{value:'Nobody'}})
 expect(screen.getByText('No eligible classmates found')).toBeVisible();expect(screen.queryByText('Loading classmates...')).toBeNull();await waitFor(()=>expect(api.candidates).toHaveBeenCalledTimes(2))
 await act(async()=>reject(Error('Offline')))
 expect(screen.getByRole('alert')).toHaveTextContent('Unable to load classmates');expect(screen.queryByText('No eligible classmates found')).toBeNull()
 expect(within(screen.getByRole('region')).queryByRole('checkbox')).toBeNull()
})

test('note dialog returns focus and retains dismissed drafts, color and local preview',()=>{
 board();const add=screen.getByRole('button',{name:/Add note/});fireEvent.click(add)
 const dialog=screen.getByRole('dialog',{name:'Create a sticky note'})
 expect(screen.getByLabelText('Task or note')).toHaveFocus()
 fireEvent.change(screen.getByLabelText('Task or note'),{target:{value:'Draft idea'}})
 fireEvent.change(screen.getByLabelText('Details (optional)'),{target:{value:'Keep this text'}})
 fireEvent.click(within(dialog).getByRole('radio',{name:'Green'}))
 expect(screen.getByLabelText('Note preview')).toHaveTextContent('Draft idea');expect(screen.getByLabelText('Note preview')).toHaveStyle('background: #E5EFDE')
 fireEvent(dialog,new Event('cancel',{cancelable:true}));expect(screen.queryByRole('dialog')).toBeNull();expect(add).toHaveFocus()
 fireEvent.click(add);expect(screen.getByLabelText('Task or note')).toHaveValue('Draft idea');expect(within(screen.getByRole('dialog')).getByRole('radio',{name:'Green'})).toBeChecked()
 fireEvent.click(screen.getByRole('button',{name:'Close note creation'}));expect(add).toHaveFocus()
})

test('completed accordion stays closed on completion and retains expansion during refresh',()=>{
 const {props,rerender,api}=board();const completed={...group.tasks[0],is_complete:true,color:'pink' as const}
 rerender(<StudyBoard {...props} group={{...group,tasks:[completed]}}/> )
 const summary=screen.getByText('Completed (1)'),accordion=summary.closest('details')!
 expect(accordion).not.toHaveAttribute('open');expect(screen.getByText('All caught up')).toBeVisible()
 fireEvent.click(summary);expect(accordion).toHaveAttribute('open')
 rerender(<StudyBoard {...props} group={{...group,tasks:[{...completed,details:'Refreshed content'}]}}/> )
 expect(accordion).toHaveAttribute('open');expect(screen.getByText('Refreshed content')).toBeVisible()
 fireEvent.click(screen.getByRole('checkbox',{name:'Reopen task: Shared idea'}));expect(api.setTaskComplete).toHaveBeenCalledWith('task',false)
 fireEvent.click(summary);expect(accordion).not.toHaveAttribute('open')
})

test.each([
 ['post','network',undefined,"Couldn't post your note"],
 ['delete','network',undefined,"Couldn't delete this note"],
 ['complete','network',undefined,"Couldn't update this note's completion status"],
 ['color','network',undefined,"Couldn't update the note color"],
 ['color','42501','Only an accepted note author can change its color','You can only change the color of your own notes.'],
 ['color','42501','Study group unavailable','no longer have permission'],
 ['color','PGRST202','function missing','required database update is not installed'],
 ['post','22023','Too long','1 to 160'],
 ['post','22023','This group has reached its 100 task limit','100-note limit'],
] as const)('contextual note errors: %s / %s',async(operation,code,message,expected)=>{
 const rpc=code==='network'?vi.fn().mockRejectedValue(Error('Connection failed')):vi.fn().mockResolvedValue({data:null,error:{code,message}})
 const api=studyGroupApi({rpc} as unknown as SupabaseClient)
 const request=operation==='post'?api.addTask('group','Title','','pink'):operation==='delete'?api.deleteTask('task'):operation==='complete'?api.setTaskComplete('task',true):api.setTaskColor!('task','pink')
 await expect(request).rejects.toThrow(expected)
})

test('board summary is removed while capacity enforcement has contextual feedback',()=>{
 const {props,rerender}=board()
 expect(screen.queryByText(/\/100 items/)).toBeNull();expect(screen.getByText('To do (1)')).toBeVisible()
 rerender(<StudyBoard {...props} group={{...group,tasks:Array.from({length:100},(_,index)=>({...group.tasks[0],id:`note-${index}`,created_by:'other'}))}}/> )
 expect(screen.getByRole('button',{name:/Add note/})).toBeDisabled();expect(screen.getByRole('status')).toHaveTextContent('100-note limit')
 expect(screen.getByText('To do (100)')).toBeVisible()
})

test.each([false,true])('author edits active/completed note in the existing modal: completed=%s',async isComplete=>{
 const {api,props,rerender}=board();const original={...group.tasks[0],is_complete:isComplete,color:'pink' as const};rerender(<StudyBoard {...props} group={{...group,tasks:[original]}}/> )
 if(isComplete)fireEvent.click(screen.getByText('Completed (1)'))
 const trigger=screen.getByLabelText('Actions for Shared idea');fireEvent.click(trigger);fireEvent.click(screen.getByRole('button',{name:'Edit note'}))
 const modal=screen.getByRole('dialog',{name:'Edit note'});expect(within(modal).getByLabelText('Task or note')).toHaveValue('Shared idea');expect(screen.getByLabelText('Details (optional)')).toHaveValue('Full details');expect(within(modal).getByRole('radio',{name:'Pink'})).toBeChecked()
 vi.mocked(api.updateTask!).mockRejectedValueOnce(Error('Offline'))
 fireEvent.change(screen.getByLabelText('Task or note'),{target:{value:'Revised idea'}});fireEvent.change(screen.getByLabelText('Details (optional)'),{target:{value:'Revised details'}});fireEvent.click(within(modal).getByRole('radio',{name:'Blue'}));fireEvent.click(screen.getByRole('button',{name:'Save changes'}))
 await waitFor(()=>expect(api.updateTask).toHaveBeenCalledWith('task','Revised idea','Revised details','blue'))
 expect(modal).toHaveAttribute('open');expect(screen.getByLabelText('Task or note')).toHaveValue('Revised idea')
 rerender(<StudyBoard {...props} group={{...group,tasks:[{...original,details:'Server refresh'}]}}/> );expect(screen.getByLabelText('Details (optional)')).toHaveValue('Revised details')
 fireEvent.click(screen.getByRole('button',{name:'Save changes'}));await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());expect(trigger).toHaveFocus();expect(api.addTask).not.toHaveBeenCalled()
 rerender(<StudyBoard {...props} group={{...group,tasks:[{...original,title:'Revised idea',details:'Revised details',color:'blue'}]}}/> )
 expect(screen.getByText('Revised idea').closest('li')).toHaveStyle('--note-bg: #E2ECF9');expect(screen.getByRole('checkbox',{name:`${isComplete?'Reopen':'Complete'} task: Revised idea`})).toHaveProperty('checked',isComplete)
 expect(original.id).toBe('task');expect(original.created_by).toBe('author');expect(original.created_at).toBe(group.tasks[0].created_at)
})

test.each(['owner','other'])('group creator and co-member cannot edit another author note: %s',userId=>{
 const {api}=board(userId);const trigger=screen.queryByLabelText('Actions for Shared idea');if(trigger)fireEvent.click(trigger)
 expect(screen.queryByRole('button',{name:'Edit note'})).toBeNull();expect(api.updateTask).not.toHaveBeenCalled()
})

test('dismissed editing and creation drafts are independent',()=>{
 board();fireEvent.click(screen.getByRole('button',{name:/Add note/}));fireEvent.change(screen.getByLabelText('Task or note'),{target:{value:'Creation draft'}});fireEvent.click(within(screen.getByRole('dialog')).getByRole('radio',{name:'Lavender'}));fireEvent.click(screen.getByRole('button',{name:'Cancel'}))
 fireEvent.click(screen.getByLabelText('Actions for Shared idea'));fireEvent.click(screen.getByRole('button',{name:'Edit note'}));fireEvent.change(screen.getByLabelText('Task or note'),{target:{value:'Edit draft'}});fireEvent.click(screen.getByRole('button',{name:'Cancel'}))
 fireEvent.click(screen.getByLabelText('Actions for Shared idea'));fireEvent.click(screen.getByRole('button',{name:'Edit note'}));expect(screen.getByLabelText('Task or note')).toHaveValue('Edit draft');fireEvent.click(screen.getByRole('button',{name:'Cancel'}))
 fireEvent.click(screen.getByRole('button',{name:/Add note/}));expect(screen.getByLabelText('Task or note')).toHaveValue('Creation draft');expect(within(screen.getByRole('dialog')).getByRole('radio',{name:'Lavender'})).toBeChecked()
})

test('editing adapter sends one atomic RPC without mutable identity or completion fields',async()=>{
 const rpc=vi.fn().mockResolvedValue({data:null,error:null}),api=studyGroupApi({rpc} as unknown as SupabaseClient)
 await api.updateTask!('task',' New title ',' New details ','green');expect(rpc).toHaveBeenCalledExactlyOnceWith('edit_study_group_task',{p_task_id:'task',p_title:'New title',p_details:'New details',p_color:'green'})
 await expect(api.updateTask!('task','Title','','invalid' as 'green')).rejects.toThrow('supported note color')
 rpc.mockResolvedValue({data:null,error:{code:'22023',message:'Too long'}});await expect(api.updateTask!('task','Title','','green')).rejects.toThrow('1 to 160')
 rpc.mockResolvedValue({data:null,error:{code:'42501',message:'Only an accepted note author can edit this note'}});await expect(api.updateTask!('task','Title','','green')).rejects.toThrow('only edit your own notes')
 rpc.mockResolvedValue({data:null,error:{code:'PGRST202',message:'Missing RPC'}});await expect(api.updateTask!('task','Title','','green')).rejects.toThrow('database update is not installed')
 rpc.mockRejectedValue(Error('Network'));await expect(api.updateTask!('task','Title','','green')).rejects.toThrow("Couldn't save your note changes")
})

test('editing an existing note remains available at the 100-note capacity',async()=>{
 const {props,api,rerender}=board();rerender(<StudyBoard {...props} group={{...group,tasks:Array.from({length:100},(_,index)=>index===0?group.tasks[0]:{...group.tasks[0],id:`other-${index}`,title:`Other ${index}`,created_by:'other'})}}/> )
 expect(screen.getByRole('button',{name:/Add note/})).toBeDisabled()
 fireEvent.click(screen.getByLabelText('Actions for Shared idea'));fireEvent.click(screen.getByRole('button',{name:'Edit note'}))
 expect(screen.getByRole('button',{name:'Save changes'})).toBeEnabled();fireEvent.click(screen.getByRole('button',{name:'Save changes'}))
 await waitFor(()=>expect(api.updateTask).toHaveBeenCalledWith('task','Shared idea','Full details','yellow'))
 expect(api.addTask).not.toHaveBeenCalled()
})

test('note menu has contextual color labeling, outlined action icons and section dividers',()=>{
 board();fireEvent.click(screen.getByLabelText('Actions for Shared idea'))
 const colors=screen.getByRole('group',{name:'Note color for Shared idea'})
 expect(within(colors).getByText('Note color')).toBeVisible();expect(screen.queryByText('Color for Shared idea')).toBeNull()
 expect(within(colors).getAllByRole('radio')).toHaveLength(6);expect(within(colors).getByRole('radio',{name:'Yellow'})).toBeChecked()
 const edit=screen.getByRole('button',{name:'Edit note'}),remove=screen.getByRole('button',{name:'Delete note: Shared idea'})
 expect(edit.querySelector('svg')).toHaveAttribute('aria-hidden','true');expect(remove.querySelector('svg')).toHaveAttribute('aria-hidden','true')
 expect(remove).toHaveTextContent('Delete note');expect(edit.closest('.study-note-menu')?.querySelectorAll('hr')).toHaveLength(2)
 fireEvent.keyDown(edit,{key:'Escape'});expect(screen.getByLabelText('Actions for Shared idea')).toHaveFocus()
})
