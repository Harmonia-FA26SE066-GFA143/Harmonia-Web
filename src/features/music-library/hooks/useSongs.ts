import { keepPreviousData, useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  createSong,
  deleteMaterial,
  deleteSong,
  deleteTimedLyrics,
  getMaterialPlayback,
  getScoreOutline,
  getSong,
  getSongClassification,
  getTimedLyrics,
  listLearningProgress,
  listMaterials,
  listSongs,
  replaceMaterialFile,
  saveTimedLyrics,
  updateMaterial,
  updateSong,
  updateSongClassification,
  uploadMaterial,
  type SongPage,
} from '../api/songsApi'
import type {
  LearningStatus,
  MaterialValues,
  PlaybackInstrument,
  SongClassificationValues,
  SongFilters,
  SongValues,
  TimedLyricLine,
  UploadMaterialValues,
  SongMaterial,
} from '../types'

const songsKey = ['music-library'] as const
const materialsKey = (songId: string) => ['music-library', 'materials', songId] as const

/** One page of the library; the previous page stays visible while the next one loads. */
export function useSongs(filters: SongFilters, page: SongPage) {
  return useQuery({
    queryKey: [...songsKey, 'list', filters, page],
    queryFn: () => listSongs(filters, page),
    placeholderData: keepPreviousData,
  })
}

export function useSong(id: string, enabled = true) {
  return useQuery({ queryKey: [...songsKey, 'song', id], queryFn: () => getSong(id), enabled })
}

/**
 * Titles of several songs by id, sharing the cache of `useSong`: absent while loading, null when the song cannot be
 * read (gone, or the request failed).
 */
export function useSongTitles(ids: string[]) {
  const unique = [...new Set(ids)]
  return useQueries({
    queries: unique.map((id) => ({ queryKey: [...songsKey, 'song', id], queryFn: () => getSong(id) })),
    combine: (results) =>
      new Map(
        results.flatMap((result, index) => {
          if (result.isPending) return []
          return [[unique[index], result.data ? result.data.title : null] as const]
        }),
      ),
  })
}

export function useSongClassification(id: string) {
  return useQuery({ queryKey: [...songsKey, 'classification', id], queryFn: () => getSongClassification(id) })
}

/** Creates a song when `id` is absent, otherwise updates it. */
export function useSaveSong() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, values }: { id?: string; values: SongValues }) => (id ? updateSong(id, values) : createSong(values)),
    onSuccess: (_, { id }) => {
      queryClient.invalidateQueries({ queryKey: songsKey })
      // Program and review pages keep composer and lyricist for 5 minutes (usePrograms.ts useSongCredits, audit G5).
      if (id) queryClient.invalidateQueries({ queryKey: ['songs', 'credits', id] })
    },
  })
}

export function useSaveSongClassification(songId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values: SongClassificationValues) => updateSongClassification(songId, values),
    onSuccess: (classification) => {
      queryClient.setQueryData([...songsKey, 'classification', songId], classification)
      // Library filters match on classification, so cached pages may now be wrong.
      return queryClient.invalidateQueries({ queryKey: [...songsKey, 'list'] })
    },
  })
}

export function useSongMaterials(songId: string) {
  return useQuery({ queryKey: materialsKey(songId), queryFn: () => listMaterials(songId), enabled: Boolean(songId) })
}

/** A fresh WAV URL and its synchronized notes.json for one MIDI material. */
export function useMaterialPlayback(materialId: string | undefined) {
  return useQuery({
    queryKey: [...songsKey, 'material-playback', materialId],
    queryFn: () => getMaterialPlayback(materialId!),
    enabled: Boolean(materialId),
    // Signed URLs must be obtained again when the user returns instead of being kept as fresh indefinitely.
    staleTime: 0,
    // Not on window focus: every answer signs a new link, and the player keeps the one it is playing until it fails.
    refetchOnWindowFocus: false,
  })
}

/** The revision is part of the key: a replaced file drops its timing on the server, so the old answer must not be reused. */
const timedLyricsKey = (materialId: string, revision: number) => [...songsKey, 'timed-lyrics', materialId, revision] as const

export function useTimedLyrics(materialId: string, revision: number) {
  return useQuery({ queryKey: timedLyricsKey(materialId, revision), queryFn: () => getTimedLyrics(materialId) })
}

export function useSaveTimedLyrics(materialId: string, revision: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values: { lyricsMaterialId: string; lines: TimedLyricLine[] }) => saveTimedLyrics(materialId, values),
    onSuccess: (saved) => queryClient.setQueryData(timedLyricsKey(materialId, revision), saved),
  })
}

export function useDeleteTimedLyrics(materialId: string, revision: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => deleteTimedLyrics(materialId),
    onSuccess: () => queryClient.setQueryData(timedLyricsKey(materialId, revision), null),
  })
}

export function useUploadMaterial(songId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values: UploadMaterialValues) => uploadMaterial(songId, values),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: materialsKey(songId) })
      queryClient.invalidateQueries({ queryKey: [...songsKey, 'list'] })
      queryClient.invalidateQueries({ queryKey: [...songsKey, 'song', songId] })
      queryClient.invalidateQueries({ queryKey: ['songs', 'credits', songId] })
    },
  })
}

export function useDeleteMaterial(songId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (materialId: string) => deleteMaterial(materialId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: materialsKey(songId) })
      queryClient.invalidateQueries({ queryKey: [...songsKey, 'list'] })
      queryClient.invalidateQueries({ queryKey: [...songsKey, 'song', songId] })
      queryClient.invalidateQueries({ queryKey: ['songs', 'credits', songId] })
    },
  })
}

/** The material's progress: a reset clears the marks, and a new target skill changes who is expected to learn it. */
const learningProgressKey = (materialId: string) => [...songsKey, 'learning-progress', materialId] as const

/** The material keeps its id, so its list (file name, size, link) and its learning progress are reloaded. */
export function useReplaceMaterialFile(songId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, file, resetProgress, instrument }: { id: string; file: File; resetProgress: boolean; instrument?: PlaybackInstrument }) =>
      replaceMaterialFile(id, file, resetProgress, instrument),
    onSuccess: (_, { id }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: materialsKey(songId) }),
        queryClient.invalidateQueries({ queryKey: learningProgressKey(id) }),
      ]),
  })
}

export function useUpdateMaterial(songId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, values }: { id: string; values: MaterialValues }) => updateMaterial(id, values),
    onSuccess: (_, { id }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: materialsKey(songId) }),
        queryClient.invalidateQueries({ queryKey: learningProgressKey(id) }),
      ]),
  })
}

/** The parts and measures of a MusicXML score; one revision never changes, so it is read once. */
export function useScoreOutline(material?: Pick<SongMaterial, 'id' | 'fileRevision'>) {
  return useQuery({
    queryKey: [...songsKey, 'score-outline', material?.id, material?.fileRevision],
    queryFn: () => getScoreOutline(material?.id ?? ''),
    enabled: Boolean(material),
    staleTime: Infinity,
  })
}

/** Refreshes the library lists and drops the deleted song's own cached queries. */
export function useDeleteSong() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteSong(id),
    onSuccess: (_, id) => {
      // Dropped, not refetched: Back to the deleted song must not draw it from the cache before its 404.
      for (const queryKey of [[...songsKey, 'song', id], materialsKey(id), [...songsKey, 'classification', id], ['songs', 'credits', id]]) {
        queryClient.removeQueries({ queryKey })
      }
      return queryClient.invalidateQueries({ queryKey: [...songsKey, 'list'] })
    },
  })
}

/** One page of a material's learning progress; the previous page stays visible while the next one loads. */
export function useLearningProgress(materialId: string, status: LearningStatus | undefined, page: SongPage) {
  return useQuery({
    queryKey: [...learningProgressKey(materialId), status, page],
    queryFn: () => listLearningProgress(materialId, status, page),
    placeholderData: keepPreviousData,
  })
}
