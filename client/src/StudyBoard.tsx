import { useId, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { useAcademicDialog } from './useAcademicDialog'
import { noteColors } from './studyGroupApi'
import type { NoteColor, StudyGroup, StudyGroupApi, StudyGroupTask } from './studyGroupApi'

const notePalette: Record<NoteColor, [string,string]> = {
 yellow:['#FFF2C6','#E6CD7D'],pink:['#F9E1E7','#DDA9B7'],blue:['#E2ECF9','#A9BFDD'],
 green:['#E5EFDE','#B4CDA4'],lavender:['#EDE5F8','#C7B1E0'],peach:['#FBE6D5','#E6B89A'],
}
function Colors({value,onChange,disabled,label,context}:{context?:string;value:NoteColor;onChange:(color:NoteColor)=>void;disabled:boolean;label:string}){
 const radioName=useId()
 return <fieldset className="study-colors" aria-label={context} disabled={disabled}><legend>{label}</legend>{noteColors.map(color=><label key={color} title={color}><input type="radio" name={radioName} aria-label={color[0].toUpperCase()+color.slice(1)} checked={value===color} onChange={()=>onChange(color)}/><span style={{background:notePalette[color][0]}} aria-hidden="true">{value===color?'✓':''}</span></label>)}</fieldset>
}
function Note({task,group,api,userId,busy,mutate,onEdit}:{onEdit:(task:StudyGroupTask,trigger:HTMLElement|null)=>void;task:StudyGroupTask;group:StudyGroup;api:StudyGroupApi;userId:string;busy:boolean;mutate:Mutation}){
 const color=task.color??'yellow',own=task.created_by===userId,canDelete=own||group.owner_id===userId
 const style={'--note-bg':notePalette[color][0],'--note-accent':notePalette[color][1]} as CSSProperties
 return <li className={`study-note ${task.is_complete?'is-complete':''}`} style={style}>
  <div className="study-note-tools"><input type="checkbox" checked={task.is_complete} disabled={busy} aria-label={`${task.is_complete?'Reopen':'Complete'} task: ${task.title}`} onChange={event=>mutate(()=>api.setTaskComplete(task.id,event.target.checked),undefined,'note-complete')}/>
  {(canDelete||own&&(api.setTaskColor||api.updateTask))&&<details className="study-note-actions" onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))event.currentTarget.open=false}} onKeyDown={event=>{if(event.key==='Escape'){event.currentTarget.open=false;event.currentTarget.querySelector('summary')?.focus()}}}><summary aria-label={`Actions for ${task.title}`} title="Note actions"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg></summary><div className="study-note-menu">{own&&api.updateTask&&<button className="study-note-action study-note-edit" disabled={busy} onClick={event=>{const menu=event.currentTarget.closest('details');const trigger=menu?.querySelector<HTMLElement>('summary')??null;if(menu)menu.open=false;onEdit(task,trigger)}}><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="m15 4 5 5M4 20l5-1L21 7a2.1 2.1 0 0 0-4-4L5 15l-1 5Z"/></svg>Edit note</button>}{own&&api.updateTask&&api.setTaskColor&&<hr aria-hidden="true"/>}{own&&api.setTaskColor&&<Colors label="Note color" context={`Note color for ${task.title}`} value={color} disabled={busy} onChange={next=>mutate(()=>api.setTaskColor!(task.id,next),undefined,'note-color')}/>}{canDelete&&own&&(api.updateTask||api.setTaskColor)&&<hr aria-hidden="true"/>}{canDelete&&<button className="study-note-action study-note-delete" disabled={busy} aria-label={`Delete note: ${task.title}`} onClick={()=>mutate(()=>api.deleteTask(task.id),undefined,'note-delete')}><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/></svg>Delete note</button>}</div></details>}
  </div><h4>{task.title}</h4>{task.details&&<p className="study-note-details">{task.details}</p>}
  <footer title={`Added by ${task.created_by_name} · ${new Date(task.created_at).toLocaleString()}`}><span className="avatar" aria-hidden="true">{task.created_by_name.trim().split(/\s+/).slice(0,2).map(part=>part[0]).join('')}</span><span>{task.created_by_name}<time dateTime={task.created_at}>{new Date(task.created_at).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})}</time></span></footer>
 </li>
}
type Mutation=(action:()=>Promise<unknown>,done?:()=>void,kind?:string)=>void
export default function StudyBoard({group,api,userId,busy,operation,mutate,error=''}:{error?:string;group:StudyGroup;api:StudyGroupApi;userId:string;busy:boolean;operation:string;mutate:Mutation}){
 const [adding,setAdding]=useState(false),[title,setTitle]=useState(''),[details,setDetails]=useState(''),[color,setColor]=useState<NoteColor>('yellow')
 const [editingId,setEditingId]=useState<string|null>(null)
 const editing=editingId!==null
 const drafts=useRef(new Map<string,{title:string;details:string;color:NoteColor}>()),opener=useRef<HTMLElement|null>(null)
 const titleInput=useRef<HTMLInputElement>(null),addButton=useRef<HTMLButtonElement>(null)
 const dialog=useAcademicDialog(adding)
 function close(){if(busy)return;drafts.current.set(editingId??'new',{title,details,color});dialog.current?.close();setAdding(false);(opener.current?.isConnected?opener.current:addButton.current)?.focus()}
 function openEditor(task?:StudyGroupTask,trigger:HTMLElement|null=null){
  if(busy||task&&(task.created_by!==userId||!api.updateTask))return
  const draft=drafts.current.get(task?.id??'new')??{title:task?.title??'',details:task?.details??'',color:task?.color??'yellow'}
  setEditingId(task?.id??null);setTitle(draft.title);setDetails(draft.details);setColor(draft.color);opener.current=trigger??addButton.current;setAdding(true)
 }
 function saved(){drafts.current.delete(editingId??'new');setTitle('');setDetails('');setColor('yellow');dialog.current?.close();setAdding(false);(opener.current?.isConnected?opener.current:addButton.current)?.focus()}

 const active=group.tasks.filter(task=>!task.is_complete),completed=group.tasks.filter(task=>task.is_complete)
 return <section className="study-task-board" aria-labelledby="study-task-heading"><header className="study-board-header"><div><h3 id="study-task-heading"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M6 3h14v18H6zM3 7h5M3 12h5M3 17h5M11 7h5M11 11h5"/></svg>Shared board</h3><p>A space for your group's tasks, ideas, and reminders.</p></div><button ref={addButton} className="primary" aria-expanded={adding&&!editing} aria-controls="study-note-dialog" aria-haspopup="dialog" onClick={()=>openEditor()} disabled={group.tasks.length>=100}>+ Add note</button></header>
 {group.tasks.length>=100&&<p className="study-note-capacity" role="status">This board has reached its 100-note limit. A note must be deleted before another can be posted.</p>}
 <p className="sr-only">Accepted members can collaborate. Updates refresh automatically about every 15 seconds.</p>
 <dialog ref={dialog} id="study-note-dialog" className="study-note-dialog" aria-labelledby="study-create-note-heading" aria-describedby="study-create-note-description" onCancel={event=>{event.preventDefault();close()}}>
 <header className="study-note-dialog-header"><div><h2 id="study-create-note-heading">{editing?'Edit note':'Create a sticky note'}</h2><p id="study-create-note-description">Share a task, idea, or reminder with your group.</p></div><button type="button" aria-label={editing?'Close note editing':'Close note creation'} title="Close" disabled={busy} onClick={close}><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="m6 6 12 12M6 18 18 6"/></svg></button></header>
 {error&&<p role="alert" className="study-note-error">{error}</p>}
 <form id="study-note-form" className="study-task-form" onKeyDown={event=>{if(event.key==='Escape'&&!busy)close()}} onSubmit={event=>{event.preventDefault();if(!title.trim()||busy)return;if(editingId!==null){if(api.updateTask)mutate(()=>api.updateTask!(editingId,title,details,color),saved,'note-edit')}else if(group.tasks.length<100)mutate(()=>api.addTask(group.group_id,title,details,color),saved,'task')}}>
 <label htmlFor="study-task-title">Task or note<input ref={titleInput} data-initial-focus id="study-task-title" readOnly={busy} value={title} onChange={event=>setTitle(event.target.value)} maxLength={160} required placeholder="What would you like to work on?"/></label>
 <label htmlFor="study-task-details">Details (optional)<textarea id="study-task-details" readOnly={busy} rows={3} value={details} onChange={event=>setDetails(event.target.value)} maxLength={1000}/></label>
 <Colors label="Note color" value={color} onChange={setColor} disabled={busy}/><div className="study-note-preview" aria-label="Note preview" style={{background:notePalette[color][0],borderTopColor:notePalette[color][1]}}><strong>{title.trim()||'Your note title'}</strong><p>{details||'Your ideas take shape here.'}</p></div><div className="study-actions study-note-modal-actions"><button type="button" disabled={busy} onClick={close}>Cancel</button><button className="primary" disabled={busy||!title.trim()||!editing&&group.tasks.length>=100}>{editing?(operation==='note-edit'?'Saving changes...':'Save changes'):(operation==='task'?'Adding...':'Post note')}</button></div></form></dialog>
 {!group.tasks.length&&<div className="study-empty"><h4>Your board starts here</h4><p>Add a task, an idea, or a reminder to share with your group.</p></div>}
 {!active.length&&group.tasks.length>0&&<div className="study-empty"><h4>All caught up</h4><p>Your completed notes are saved below. Add a note whenever a new idea comes along.</p></div>}
 {!adding&&error&&<p role="alert" className="study-note-error">{error}</p>}
 {active.length>0&&<section><h4>To do ({active.length})</h4><ul className="study-notes">{active.map(task=><Note key={task.id} task={task} group={group} api={api} userId={userId} busy={busy} mutate={mutate} onEdit={(task,trigger)=>openEditor(task,trigger)}/>)}</ul></section>}
 {completed.length>0&&<details className="study-completed-section"><summary><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="m4 12 5 5L20 6"/></svg>Completed ({completed.length})<svg className="study-accordion-chevron" aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="m6 9 6 6 6-6"/></svg></summary><ul className="study-notes">{completed.map(task=><Note key={task.id} task={task} group={group} api={api} userId={userId} busy={busy} mutate={mutate} onEdit={(task,trigger)=>openEditor(task,trigger)}/>)}</ul></details>}
 </section>
}
