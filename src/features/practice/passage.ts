import type { SongMaterial } from '@/features/music-library'
import type { Passage } from './types'

export interface PassageValues {
  fromMeasure?: number | null
  toMeasure?: number | null
  referenceMaterialId?: string
}

/** The MusicXML scores among the attached materials: a passage is counted in their measures (a MIDI file has none). */
export const passageScores = (materials: SongMaterial[] | undefined, attachedIds: string[] | undefined) =>
  (materials ?? []).filter((material) => material.kind === 'interactiveScore' && attachedIds?.includes(material.id))

/** The score chosen for the passage, the first one until another is. */
export const passageScore = (scores: SongMaterial[], id?: string): SongMaterial | undefined => scores.find((score) => score.id === id) ?? scores[0]

/** The passage entered, or nothing for the whole song. */
export function enteredPassage({ fromMeasure, toMeasure, referenceMaterialId }: PassageValues, scores: SongMaterial[]): Passage | undefined {
  const score = passageScore(scores, referenceMaterialId)
  return score && fromMeasure && toMeasure ? { fromMeasure, toMeasure, referenceMaterialId: score.id } : undefined
}
