import { expect, test } from 'vitest'
import { formatProfessorName, parseMeetingDuration, formatMeetingDuration } from '../src/studyGroupPresentation'

test.each([
 ['45',45,'45 min'],['45 min',45,'45 min'],['60',60,'1 hr'],['90',90,'1 hr 30 min'],
 ['1 hr 30 min',90,'1 hr 30 min'],['120',120,'2 hrs'],['2 hrs',120,'2 hrs'],['2h 15m',135,'2 hrs 15 min'],
 [' 2 HOURS 15 MINUTES ',135,'2 hrs 15 min'],['2h15m',135,'2 hrs 15 min'],['1',1,'1 min'],
 ['24h',1440,'24 hrs'],['1440 min',1440,'24 hrs'],['23h 59m',1439,'23 hrs 59 min'],
 ['0h 1m',1,'1 min'],['1h 90m',150,'2 hrs 30 min'],['00045',45,'45 min'],
] as const)('duration %s parses and normalizes', (input,minutes,display)=>{
 expect(parseMeetingDuration(input)).toBe(minutes)
 expect(formatMeetingDuration(minutes)).toBe(display)
 expect(parseMeetingDuration(display)).toBe(minutes)
})

test.each(['',' ','0','0h','-1','1441','24h 1m','25 hrs','1.5','1.5h','45.5 min','1 hr 30','hr','1h -1m','45 min text','1:30','2e2','1h 2h','30m 1h','+45','Infinity','999999999999999999999h'])('invalid or incomplete duration %j is rejected',input=>{
 expect(parseMeetingDuration(input)).toBeNull()
})

test.each([
 ['shuai mu','Shuai Mu'],['Shuai Mu','Shuai Mu'],['SHUAI MU','SHUAI MU'],
 ['Anne McDonald','Anne McDonald'],['de la Cruz','de la Cruz'],['élise durand','Élise Durand'],
 ['anne-marie smith', 'Anne-Marie Smith'],["sean o'neill","Sean O'Neill"],['',''],
])('professor name display preserves intentional casing: %s',(input,expected)=>{
 expect(formatProfessorName(input)).toBe(expected)
})
