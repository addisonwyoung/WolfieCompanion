import { compatibilityColor } from './compatibilityPresentation'

export default function Compatibility({ score, name }: { score: number; name: string }) {
  return <div className="recommendation-compatibility"><div className="compatibility-label"><span>Compatibility</span><span className="compatibility-percentage">{score}%</span></div><div className="compatibility-track" role="progressbar" aria-label={`Compatibility with ${name}`} aria-valuenow={score} aria-valuemin={0} aria-valuemax={100} aria-valuetext={`${score}% compatibility`}><span className="compatibility-fill" style={{ width: `${score}%`, backgroundColor: compatibilityColor(score) }}/></div></div>
}
