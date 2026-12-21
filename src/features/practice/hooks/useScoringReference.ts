import { isMidiFile, useSongMaterials, type SongMaterial } from '@/features/music-library'
import type { PracticeAssignment } from '../types'

/** A material the backend can score against: it rendered note data (a MIDI file or a MusicXML score). */
const isReference = (material: SongMaterial) => material.kind === 'interactiveScore' || isMidiFile(material.fileName)

/** The reference as the backend picks it (PracticeAssignmentRepository.GetScoringReferenceAsync): the chosen one, else the first attached that can be. */
export function pickReference(assignment: PracticeAssignment, materials: SongMaterial[]) {
  const attached = (assignment.materialIds ?? []).flatMap((id) => materials.filter((material) => material.id === id))
  return attached.find((material) => isReference(material) && (!assignment.referenceMaterialId || material.id === assignment.referenceMaterialId))
}

/**
 * True once it is certain the backend has nothing to score against (it would answer PRACTICE_REFERENCE_MISSING); while
 * the assignment or the materials are unknown or failed to load, the backend is left to decide.
 */
export function useNoScoringReference(assignment: PracticeAssignment | undefined, assignmentPending: boolean) {
  const materials = useSongMaterials(assignment?.songId ?? '')
  if (assignmentPending || !assignment) return false
  if (!assignment.songId) return true
  return materials.data !== undefined && !pickReference(assignment, materials.data)
}
