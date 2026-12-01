import type { NoteColor } from './studyGroupApi'

export const studyPastels: Record<NoteColor, [string,string]> = {
 yellow:['#FFF2C6','#E6CD7D'],pink:['#F9E1E7','#DDA9B7'],blue:['#E2ECF9','#A9BFDD'],
 green:['#E5EFDE','#B4CDA4'],lavender:['#EDE5F8','#C7B1E0'],peach:['#FBE6D5','#E6B89A'],
}

/** Fixed FNV-1a hash and palette order: independent of viewer, locale and storage. */
const groupPaletteOrder:readonly NoteColor[]=['yellow','pink','blue','green','lavender','peach']
export function studyGroupColor(groupId:string):NoteColor {
 let hash=2166136261
 for(const character of groupId.toLowerCase())hash=Math.imul(hash^character.charCodeAt(0),16777619)>>>0
 return groupPaletteOrder[hash%groupPaletteOrder.length]
}
