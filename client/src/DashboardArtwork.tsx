export function RoseWaves({ className = '' }: { className?: string }) {
  return <svg className={className} aria-hidden="true" focusable="false" viewBox="0 0 400 110" preserveAspectRatio="none"><path fill="#F3E4E5" d="M0 0h400v110H0z"/><path fill="#E8CDD3" d="M0 40C115-30 175 28 235 50s115 8 165-20v80H0Z"/><path fill="#DCB5C0" d="M0 75c135-80 225-10 290 9s80-4 110-25v51H0Z"/></svg>
}

export function DashboardWelcomeArtwork() {
 return <svg className="dashboard-welcome-art" aria-hidden="true" focusable="false" viewBox="0 0 480 320" preserveAspectRatio="xMaxYMid slice"><path fill="#DCB5C0" opacity=".7" d="M310 0h170v320H138C42 145 355 133 310 0Z"/><path fill="#EACFD6" d="M60 320C-45 145 187 139 235 65S411-7 480 26v294Z"/><path fill="#D4A2B2" opacity=".65" d="M134 320c-25-118 42-225 129-167s99 135 217-37v204Z"/><path fill="none" stroke="white" strokeWidth="2.8" opacity=".88" d="M479-5c-42 58-8 67-77 81S200 67 209 143s60 125 16 185"/><path fill="none" stroke="white" strokeWidth="1.3" opacity=".75" d="M483 12c-38 56-4 68-73 83S218 86 226 160s54 118 18 166"/><circle cx="284" cy="92" r="4" fill="white" opacity=".9"/><circle cx="151" cy="53" r="4" fill="#BC8193" opacity=".8"/></svg>
}

export default function DashboardHero() {
  return <section className="dashboard-hero" aria-labelledby="dashboard-hero-heading">
    <svg className="dashboard-hero-art" aria-hidden="true" focusable="false" viewBox="0 0 550 240" preserveAspectRatio="xMidYMid slice"><path fill="#E8CDD3" d="M0 0h550v240H190C30 205 155 70 0 0Z"/><path fill="#DCB5C0" d="M280 0h270v240H165c205-88 6-143 115-240Z"/><circle fill="#F8F6F0" opacity=".65" cx="325" cy="85" r="63"/><circle fill="#BF8196" opacity=".46" cx="395" cy="151" r="64"/><circle fill="#F8F6F0" opacity=".6" cx="447" cy="64" r="41"/><path d="M202-15C95 93 313 106 358 150s14 77 0 110" fill="none" stroke="#F8F6F0" strokeWidth="2.5" opacity=".8"/></svg>
    <div className="dashboard-hero-copy"><p className="eyebrow">YOUR CAMPUS, A LITTLE CLOSER</p><h1 id="dashboard-hero-heading">Find your people.</h1><p>Shared courses. Common interests.<br/>Connections start here.</p></div>
  </section>
}
