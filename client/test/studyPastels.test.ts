import { expect, test } from 'vitest'
import { studyGroupColor } from '../src/studyPastels'
import { noteColors } from '../src/studyGroupApi'

test.each([
 ['00000000-0000-0000-0000-000000000001','lavender'],
 ['10000000-0000-0000-0000-000000000001','pink'],
 ['20000000-0000-0000-0000-000000000002','pink'],
])('group %s has the fixed pastel %s', (id,color)=>expect(studyGroupColor(id)).toBe(color))

test('palette assignment uses only the group ID, tolerates UUID case and uses all six existing colors',()=>{
 expect(studyGroupColor('ABCDEF00-ABCD-ABCD-ABCD-000000000001')).toBe(studyGroupColor('abcdef00-abcd-abcd-abcd-000000000001'))
 const choices=Array.from({length:60},(_,index)=>studyGroupColor(`00000000-0000-0000-0000-${String(index).padStart(12,'0')}`))
 expect(new Set(choices)).toEqual(new Set(noteColors))
})
