export function GroupCoverArtwork() {
 return <svg className="study-cover-art" aria-hidden="true" focusable="false" viewBox="0 0 900 160" preserveAspectRatio="none">
  <path fill="currentColor" opacity=".28" d="M480 160C540 20 665 25 730 90s120 60 170 30v40Z"/>
  <ellipse fill="currentColor" opacity=".38" cx="870" cy="10" rx="190" ry="155"/>
  <path fill="none" stroke="white" strokeWidth="3" opacity=".85" d="M-30 155C180-40 250 10 390 95S610 230 780 60 920-10 940-15"/>
  <path fill="none" stroke="white" strokeWidth="1.5" opacity=".55" d="M-20 175C180-20 250 30 390 115S610 250 790 80 920 10 950 5"/>
 </svg>
}

export function StudyStationeryArtwork() {
 return <svg className="study-stationery-art" aria-hidden="true" focusable="false" viewBox="0 0 470 320" preserveAspectRatio="xMaxYMid slice">
  <path fill="#E6D2B3" d="M70 320C-20 150 100 180 185 75S330-40 470 5v315Z"/>
  <ellipse fill="#D9B78D" opacity=".55" cx="435" cy="45" rx="140" ry="115"/>
  <path fill="#E7C9CD" d="M260 320c-15-80 45-180 115-180 50 0 70 30 95 10v170Z"/>
  <path fill="none" stroke="#FFFCF6" strokeWidth="3" d="M90-10c85 65-90 100-30 155s-65 20-36 64 135-12 203-14S352 4 425 44s48 0 65 4"/>
  <path fill="none" stroke="#C3A27B" strokeWidth="1.4" opacity=".65" d="M0 290c80-140 143 65 226-62S390 92 405 49"/>
  <g transform="translate(100 60) rotate(-12 78 108)">
   <rect x="7" y="7" width="156" height="216" rx="8" fill="#BEA17C" opacity=".25"/>
   <rect width="156" height="216" rx="8" fill="#BEA17C"/>
   <rect x="7" y="4" width="144" height="208" rx="4" fill="#FFFCF5"/>
   <path d="M34 6v204" stroke="#DCA8AC"/>
   {Array.from({length:10},(_,index)=><path key={index} d={`M19 ${25+index*18}h118`} stroke="#D5C6B4" strokeWidth="1.5"/>)}
   {Array.from({length:6},(_,index)=><path key={index} d={`M-7 ${25+index*32}H8`} stroke="#8F8474" strokeWidth="6" strokeLinecap="round"/>)}
   <path d="M47 49h74M47 56h58M47 67h43" stroke="#AA9C8C" strokeWidth="2.5" strokeLinecap="round"/>
  </g>
  <g transform="translate(274 45) rotate(22)"><rect width="11" height="111" rx="2" fill="#A82032"/><path d="m0 111 5.5 17L11 111Z" fill="#D2BA94"/><path d="m3.5 122 2 6 2-6" fill="#514B42"/></g>
  <g transform="translate(364 74)"><circle r="38" fill="#BCA17D" opacity=".35"/><circle r="31" fill="#FFFCF5"/><path d="M29-9c29-6 28 27 0 18" fill="none" stroke="#FFFCF5" strokeWidth="8"/><circle r="23" fill="#B58C62"/><path d="M-15 0Q0-18 15 0 0 20-15 0" fill="#EBD8B9"/></g>
  <g transform="translate(248 178) rotate(12 57 53)"><rect x="5" y="5" width="114" height="108" rx="3" fill="#BDA1A1" opacity=".3"/><rect width="114" height="108" rx="3" fill="#F1DCE2"/><path d="m16 27 7 7 11-15m-18 34 7 7 11-15M45 31h47M45 56h47M16 80h74" fill="none" stroke="#B68D9A" strokeWidth="2.5"/><circle cx="58" cy="6" r="6" fill="#A82032"/><circle cx="56" cy="4" r="1.5" fill="#DFA2AF"/></g>
  <circle cx="57" cy="68" r="5" fill="#C3A27B"/><circle cx="393" cy="160" r="6" fill="#FFFCF5"/>
 </svg>
}
