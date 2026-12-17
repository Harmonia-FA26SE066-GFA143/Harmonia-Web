import { lazy } from 'react'

/** Code-split interactive MusicXML score viewer so library pages load Verovio only when the user opens a score. */
export const LazyScorePracticeSection = lazy(() =>
  import('./ScorePracticeSection').then((module) => ({ default: module.ScorePracticeSection })),
)
