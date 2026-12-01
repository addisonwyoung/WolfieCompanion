import { useState } from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import StudyCourseSelector from '../src/StudyCourseSelector'
import type { SavedCourse } from '../src/account'

const courses:SavedCourse[]=[
 {id:'310',databaseId:'a',code:'CSE 310',section:'01',professorFirstName:'aruna',professorLastName:'balasubramanian'},
 {id:'416',databaseId:'b',code:'CSE 416',section:'03',professorFirstName:'Shuai',professorLastName:'Mu'},
 {id:'507',databaseId:'c',code:'MBA 507',section:'01',professorFirstName:'Gary',professorLastName:'Sherman'},
]

test('course combobox presents two lines, navigates without committing, and commits with the keyboard',async()=>{
 const change=vi.fn(),user=userEvent.setup()
 function View(){const [value,setValue]=useState('416');return <StudyCourseSelector courses={courses} value={value} disabled={false} onChange={id=>{setValue(id);change(id)}}/>}
 render(<View/>);const trigger=screen.getByRole('combobox',{name:'Shared course'});expect(trigger).toHaveTextContent('CSE 416Section 03Shuai Mu');trigger.focus()
 await user.keyboard('{ArrowDown}{Home}');const list=screen.getByRole('listbox');const options=within(list).getAllByRole('option');expect(options).toHaveLength(3);expect(trigger).toHaveAttribute('aria-activedescendant',options[0].id);expect(options[1]).toHaveAttribute('aria-selected','true');expect(options[0]).toHaveTextContent('Aruna Balasubramanian');expect(change).not.toHaveBeenCalled()
 await user.keyboard('{End}{Enter}');expect(change).toHaveBeenCalledWith('507');expect(screen.queryByRole('listbox')).toBeNull();expect(trigger).toHaveFocus();expect(trigger).toHaveTextContent('Gary Sherman')
 await user.keyboard('cse{Enter}');expect(change).toHaveBeenLastCalledWith('310')
})

test('Escape, outside interaction, and Tab dismiss without changing the course; disabled selectors stay closed',()=>{
 const change=vi.fn(),escape=vi.fn();const {rerender}=render(<div onKeyDown={escape}><StudyCourseSelector courses={courses} value="416" disabled={false} onChange={change}/></div>);const trigger=screen.getByRole('combobox')
 fireEvent.click(trigger);fireEvent.keyDown(trigger,{key:'ArrowDown'});fireEvent.keyDown(trigger,{key:'Escape'});expect(screen.queryByRole('listbox')).toBeNull();expect(escape).not.toHaveBeenLastCalledWith(expect.objectContaining({key:'Escape'}));expect(change).not.toHaveBeenCalled()
 fireEvent.click(trigger);fireEvent.pointerDown(document.body);expect(screen.queryByRole('listbox')).toBeNull()
 fireEvent.click(trigger);fireEvent.keyDown(trigger,{key:'Tab'});expect(screen.queryByRole('listbox')).toBeNull()
 fireEvent.click(trigger);fireEvent.click(screen.getByRole('option',{name:/CSE 310/}));expect(change).toHaveBeenCalledWith('310')
 rerender(<StudyCourseSelector courses={courses} value="416" disabled={true} onChange={change}/>);expect(screen.getByRole('combobox')).toBeDisabled();fireEvent.click(screen.getByRole('combobox'));expect(screen.queryByRole('listbox')).toBeNull()
})
