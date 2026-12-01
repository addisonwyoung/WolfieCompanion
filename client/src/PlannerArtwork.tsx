export default function PlannerArtwork() {
  return <svg className="planner-stationery-art" aria-hidden="true" focusable="false" viewBox="0 0 520 300" preserveAspectRatio="xMidYMid slice">
    <path fill="#D6DFC8" d="M200 0h320v300H80C28 216 202 160 200 0Z" />
    <circle cx="482" cy="48" r="118" fill="#C4D2B4" opacity=".7" />
    <path fill="#E8CDD3" d="M371 207c60-75 112-38 149-62v155H288c-18-46 42-42 83-93Z" />
    <path d="M69-4c126 61-71 122 3 159s5 89 116 114 173-104 339-86" fill="none" stroke="#FFFCF4" strokeWidth="3" opacity=".9" />
    <path d="M66 300c45-82 117-39 181-13M423 0c-25 46 37 64 97 53" fill="none" stroke="#A9B99B" strokeWidth="1.5" />
    <g transform="translate(145 30) rotate(-9 130 120)">
      <rect x="7" y="9" width="254" height="238" rx="12" fill="#728363" opacity=".14" />
      <rect width="254" height="238" rx="10" fill="#FFFCF4" stroke="#B1BEA1" strokeWidth="4" />
      <path d="M1 42h252" stroke="#D3DBCA" strokeWidth="2" />
      <path d="M42 2v235M84 43v195M126 43v195M168 43v195M210 43v195M1 91h252M1 140h252M1 189h252" stroke="#E3E6DA" strokeWidth="1.5" />
      {[30, 68, 106, 144, 182, 220].map(x => <rect key={x} x={x} y="-9" width="7" height="25" rx="3.5" fill="#8A9A79" />)}
      {[63, 105, 147, 189, 231].map(x => <circle key={x} cx={x} cy="64" r="2.5" fill="#9EA993" />)}
      <rect x="48" y="103" width="69" height="24" rx="5" fill="#E8CDD3" />
      <path d="m57 115 4 4 7-9M77 114h28" fill="none" stroke="#AB6F80" strokeWidth="2" strokeLinecap="round" />
      <rect x="134" y="151" width="67" height="24" rx="5" fill="#D9D2E5" />
      <path d="M146 162h41" stroke="#A093B8" strokeWidth="2" strokeLinecap="round" />
      <rect x="48" y="201" width="106" height="23" rx="5" fill="#F2DCB5" />
      <path d="M61 212h61" stroke="#BDA275" strokeWidth="2" strokeLinecap="round" />
      <circle cx="20" cy="163" r="12" fill="#A82032" />
      <path d="m15 163 4 4 6-8" stroke="#FFFCF4" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </g>
    <g transform="translate(400 132) rotate(13)">
      <rect x="5" y="7" width="94" height="113" rx="3" fill="#AA7D85" opacity=".18" />
      <rect width="94" height="113" rx="3" fill="#F4E4CE" />
      <rect x="32" y="-5" width="33" height="12" rx="2" fill="#CFB998" opacity=".8" />
      <path d="m15 33 5 5 9-11M39 33h35m-59 24 5 5 9-11M39 57h35M15 82h59" stroke="#B19676" strokeWidth="2.5" fill="none" strokeLinecap="round" />
    </g>
    <g transform="translate(420 18) rotate(23)">
      <rect width="12" height="147" rx="2" fill="#A82032" />
      <path d="M0 143h12l-6 21Z" fill="#D9C39F" /><path d="m3.6 157 2.4 7 2.4-7Z" fill="#70685E" />
      <path d="M3 6v129" stroke="#D98A95" strokeWidth="2" opacity=".5" />
    </g>
    <circle cx="103" cy="53" r="5" fill="#B0BD9F" /><circle cx="111" cy="229" r="3" fill="#D7B89B" />
    <path d="M472 268h12m-6-6v12M108 141h9m-4.5-4.5v9" stroke="#FFFCF4" strokeWidth="2" strokeLinecap="round" />
  </svg>
}
