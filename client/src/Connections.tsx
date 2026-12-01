import type { ReactNode } from 'react'
import './Dashboard.css'

export default function Connections({ children }: { children: ReactNode }) {
  return <section className="panel dashboard-connections" aria-labelledby="connections-heading"><h2 id="connections-heading">Connections</h2>{children}</section>
}
