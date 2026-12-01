export function meetingMinutes(hours:string,minutes:string):number|null {
 if(!/^\d*$/.test(hours)||!/^\d*$/.test(minutes)||(hours===''&&minutes===''))return null
 const h=Number(hours),m=Number(minutes),total=h*60+m
 return Number.isSafeInteger(h)&&Number.isSafeInteger(m)&&h<=24&&m<=59&&total>=1&&total<=1440?total:null
}

/** Display only: leave names with existing capitalization untouched. */
export function formatProfessorName(name: string): string {
  if (name !== name.toLowerCase()) return name
  return name.replace(/(^|[\s'’-])\p{L}/gu, part => part.toUpperCase())
}

/** Whole-minute durations; unitless values are minutes. */
export function parseMeetingDuration(value: string): number | null {
  const match = /^(?:(\d+)\s*(?:hours?|hrs?|h)(?:\s*(\d+)\s*(?:minutes?|mins?|m))?|(\d+)\s*(?:minutes?|mins?|m)?)$/i.exec(value.trim())
  if (!match) return null
  const minutes = match[1] === undefined ? Number(match[3]) : Number(match[1]) * 60 + Number(match[2] ?? 0)
  return Number.isSafeInteger(minutes) && minutes >= 1 && minutes <= 1440 ? minutes : null
}

export function formatMeetingDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60), remainder = minutes % 60
  return [hours ? `${hours} ${hours === 1 ? 'hr' : 'hrs'}` : '', remainder ? `${remainder} min` : ''].filter(Boolean).join(' ')
}
