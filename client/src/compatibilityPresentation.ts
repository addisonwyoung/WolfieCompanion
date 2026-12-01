/** Presentation thresholds only. Recommendation scores and ordering stay in rankRecommendations. */
export function compatibilityColor(score: number): string {
  return score >= 80 ? '#789B7D' : score >= 60 ? '#9AAE8C' : score >= 40 ? '#E6C35C' : score >= 20 ? '#D4A18A' : '#C58A98'
}

