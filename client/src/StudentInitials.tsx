// Stable identity-based colors, so searching and selection never change the avatar.
const tones = [
 ['#F4E7D7','#94704C'],['#E1EAF4','#4D6F97'],['#F1DDE5','#9C3540'],
 ['#EAE2F3','#75618F'],['#E3EDDF','#52744F'],['#E2EEEB','#4A766B'],
]
export default function StudentInitials({name,identity,className=''}:{name:string;identity:string;className?:string}) {
 const hash=Array.from(identity).reduce((value,char)=>(value*31+char.charCodeAt(0))>>>0,0)
 const [background,color]=tones[hash%tones.length]
 return <span aria-hidden="true" className={`avatar student-initials ${className}`} style={{background,color}}>{name.trim().split(/\s+/).slice(0,2).map(part=>part[0]).join('').toUpperCase()}</span>
}
