import type { SavedCourse } from './account'
import { formatProfessorName } from './studyGroupPresentation'
import SetupSelector from './SetupSelector'

export default function StudyCourseSelector({courses,value,disabled,onChange}:{courses:SavedCourse[];value:string;disabled:boolean;onChange:(id:string)=>void}) {
 return <SetupSelector id="study-course" initialFocus label="Shared course" value={value} disabled={disabled} onChange={onChange} options={courses.map(course=>({value:course.id,label:course.code,detail:course.section?`Section ${course.section}`:course.sections?.length?`Sections ${course.sections.join(', ')}`:'Section not saved',description:formatProfessorName([course.professorFirstName,course.professorLastName].filter(Boolean).join(' '))||'Professor not added'}))}/>
}
