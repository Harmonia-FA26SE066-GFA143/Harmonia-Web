import { describe, expect, it } from 'vitest'
import { ApiError } from '@/lib/api/errors'
import { jsonReply as reply, setupApiFetchMock } from '@/test/apiFetchMock'
import {
  createSong,
  deleteMaterial,
  deleteSong,
  deleteTimedLyrics,
  getInteractiveScore,
  getLatestLyricsExtraction,
  getLyricsExtraction,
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
  startLyricsExtraction,
  updateMaterial,
  updateSong,
  updateSongClassification,
  uploadMaterial,
} from './songsApi'

const fetchMock = setupApiFetchMock()

describe('songsApi', () => {
  it('sends the search, the filters set and the page as query parameters', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, { items: [], pageNumber: 2, pageSize: 20, totalCount: 0, totalPages: 0 }))

    await listSongs({ search: '  xin vâng ', seasonId: 'season-1', themeId: 'theme-2', slotId: 'slot-3' }, { pageNumber: 2, pageSize: 20 })
    const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost')
    expect(url.pathname).toBe('/api/songs')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      keyword: 'xin vâng',
      liturgicalSeasonId: 'season-1',
      songThemeId: 'theme-2',
      liturgicalSlotId: 'slot-3',
      pageNumber: '2',
      pageSize: '20',
    })
  })

  it('reads an unknown song as null and lets other errors through', async () => {
    fetchMock.mockResolvedValueOnce(reply(404, { code: 'SONG_NOT_FOUND' }))
    await expect(getSong('missing')).resolves.toBeNull()

    fetchMock.mockResolvedValueOnce(reply(403))
    await expect(getSong('s1')).rejects.toBeInstanceOf(ApiError)
  })

  it('replaces the whole classification with PUT', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, {}))
    const values = {
      liturgicalSeasonIds: ['season-1'],
      massTypeIds: [],
      ceremonyTypeIds: [],
      songThemeIds: [],
      liturgicalSlotIds: ['slot-1'],
      vocalRequirements: [{ skillId: 'sk1', isMandatory: true, requiredCount: 2 }],
      instrumentRequirements: [],
    }

    await updateSongClassification('s1', values)
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/songs\/s1\/classification$/)
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'PUT', body: JSON.stringify(values) })
  })

  it('lists the materials of a song and maps the PascalCase material type', async () => {
    fetchMock.mockResolvedValueOnce(
      reply(200, {
        items: [{ id: 'm1', songId: 's1', materialType: 'SampleAudio', title: 'Audio', fileName: 'a.mp3', fileUrl: 'https://x/a.mp3' }],
        pageNumber: 1,
        pageSize: 100,
        totalCount: 1,
        totalPages: 1,
      }),
    )

    const [material] = await listMaterials('s1')
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/music-materials\?songId=s1&pageNumber=1&pageSize=100$/)
    expect(material).toMatchObject({ id: 'm1', kind: 'sampleAudio', url: 'https://x/a.mp3' })
  })

  it('loads the rendered audio and synchronized note data of the Emmanuel MIDI material', async () => {
    const notes = {
      schemaVersion: 1,
      timeUnit: 'seconds',
      durationSeconds: 8,
      notesEndSeconds: 7,
      minPitch: 60,
      maxPitch: 67,
      tracks: [{ id: 0, name: 'Organ' }],
      notes: [{ pitch: 60, start: 0, duration: 1, velocity: 90, track: 0 }],
    }
    fetchMock
      .mockResolvedValueOnce(reply(200, {
        id: 'emmanuel-midi',
        songId: 'emmanuel',
        title: 'Emmanuel – organ',
        status: 'Ready',
        schemaVersion: 1,
        durationSeconds: 8,
        instrument: 'Organ',
        audioUrl: 'https://files.example/emmanuel.wav',
        notesUrl: 'https://files.example/emmanuel-notes.json',
        createdAt: '2026-11-05T12:00:00Z',
      }))
      .mockResolvedValueOnce(reply(200, notes))

    await expect(getMaterialPlayback('emmanuel-midi')).resolves.toMatchObject({
      playback: { title: 'Emmanuel – organ', status: 'ready', instrument: 'organ' },
      notes,
    })
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/music-materials\/emmanuel-midi\/playback$/)
    expect(fetchMock.mock.calls[1][0]).toBe('https://files.example/emmanuel-notes.json')
  })

  it('uploads the file and its fields as multipart form data', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, { id: 'm2', materialType: 'Lyrics', fileUrl: 'https://x/l.pdf' }))
    const file = new File(['lời'], 'loi.pdf', { type: 'application/pdf' })

    await uploadMaterial('s1', { kind: 'lyrics', title: 'Lời', targetSkillId: 'sk1', file })
    const body = fetchMock.mock.calls[0][1]?.body as FormData
    expect(Object.fromEntries([...body.entries()].filter(([key]) => key !== 'file'))).toEqual({
      songId: 's1',
      title: 'Lời',
      materialType: 'Lyrics',
      targetSkillId: 'sk1',
    })
    expect(body.get('file')).toBeInstanceOf(File)
  })

  it('maps the interactive score in material types, counts and the missing-material filter (BE d550665)', async () => {
    fetchMock
      .mockResolvedValueOnce(
        reply(200, {
          items: [{ id: 'm5', songId: 's1', materialType: 'InteractiveScore', title: 'SATB', fileName: 'satb.mxl', fileUrl: 'https://x/satb.mxl' }],
          pageNumber: 1,
          pageSize: 100,
          totalCount: 1,
          totalPages: 1,
        }),
      )
      .mockResolvedValueOnce(
        reply(200, {
          items: [{ id: 's1', title: 'Bài', materialCounts: { SheetMusic: 1, InteractiveScore: 2 } }],
          pageNumber: 1,
          pageSize: 20,
          totalCount: 1,
          totalPages: 1,
        }),
      )

    expect((await listMaterials('s1'))[0]).toMatchObject({ kind: 'interactiveScore' })
    const songs = await listSongs({ search: '', missingMaterial: 'interactiveScore' }, { pageNumber: 1, pageSize: 20 })
    expect(new URL(String(fetchMock.mock.calls[1][0]), 'http://localhost').searchParams.get('missingMaterialType')).toBe('InteractiveScore')
    expect(songs.items[0].materialCounts).toEqual({ sheetMusic: 1, lyrics: 0, sampleAudio: 0, rehearsalMaterial: 0, interactiveScore: 2 })
  })

  it('deletes a material', async () => {
    fetchMock.mockResolvedValueOnce(reply(204))

    await deleteMaterial('m1')
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/music-materials\/m1$/)
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'DELETE' })
  })

  it('posts the song fields', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, { id: 'new', title: 'Xin Vâng' }))

    await createSong({ title: 'Xin Vâng', composer: 'Hải Linh' })
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'POST', body: JSON.stringify({ title: 'Xin Vâng', composer: 'Hải Linh' }) })
  })

  it('sends classified, massTypeId, ceremonyTypeId and skillId query filters when set', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, { items: [], pageNumber: 1, pageSize: 24, totalCount: 0, totalPages: 0 }))

    await listSongs(
      { search: '', massTypeId: 'mt-1', ceremonyTypeId: 'ct-1', skillId: 'sk-1', classified: 'no' },
      { pageNumber: 1, pageSize: 24 },
    )
    const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      massTypeId: 'mt-1',
      ceremonyTypeId: 'ct-1',
      skillId: 'sk-1',
      isClassified: 'false',
      pageNumber: '1',
      pageSize: '24',
    })
  })

  it('reads song classification and treats 404 as null', async () => {
    const dto = {
      liturgicalSeasons: [{ id: 'se1', name: 'Mùa Vọng' }],
      massTypes: [],
      ceremonyTypes: [],
      songThemes: [],
      liturgicalSlots: [],
      vocalRequirements: [],
      instrumentRequirements: [],
    }
    fetchMock.mockResolvedValueOnce(reply(200, dto))
    await expect(getSongClassification('s1')).resolves.toEqual(dto)
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/songs\/s1\/classification$/)

    fetchMock.mockResolvedValueOnce(reply(404, { code: 'SONG_NOT_FOUND' }))
    await expect(getSongClassification('missing')).resolves.toBeNull()
  })

  it('updates and deletes a song', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, { id: 's1', title: 'Xin Vâng (mới)', lastUsedDate: null }))
    const updated = await updateSong('s1', { title: 'Xin Vâng (mới)', composer: 'Hải Linh' })
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/songs\/s1$/)
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      method: 'PUT',
      body: JSON.stringify({ title: 'Xin Vâng (mới)', composer: 'Hải Linh' }),
    })
    expect(updated.lastUsedDate).toBeUndefined()

    fetchMock.mockResolvedValueOnce(reply(204))
    await deleteSong('s1')
    expect(String(fetchMock.mock.calls[1][0])).toMatch(/\/api\/songs\/s1$/)
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ method: 'DELETE' })
  })

  it('gets interactive score links and hashes', async () => {
    const score = {
      id: 'm5',
      revision: 2,
      scoreFormat: 'mxl',
      fileName: 'satb.mxl',
      scoreUrl: 'https://x/satb.mxl',
      scoreSha256: 'abc',
      audioUrl: 'https://x/satb.wav',
      audioSha256: 'def',
      notesUrl: 'https://x/notes.json',
      notesSha256: null,
      durationSeconds: 120,
    }
    fetchMock.mockResolvedValueOnce(reply(200, score))

    await expect(getInteractiveScore('m5')).resolves.toEqual(score)
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/music-materials\/m5\/score$/)
  })

  it('reads the parts, measures and notes of a score, and none from a score saved before v2', async () => {
    fetchMock
      .mockResolvedValueOnce(reply(200, { id: 'm5', revision: 3, notesUrl: 'https://x/notes.json' }))
      .mockResolvedValueOnce(
        reply(200, {
          tracks: [{ id: 0, name: 'P1', partId: 'P1' }, { id: 1, name: 'Organ', partId: 'P2' }],
          // Each part lists every measure; a pickup measure makes the printed numbers start at 0.
          measures: [
            { partId: 'P1', measureIndex: 0, measureNumber: '0', start: 0, end: 1 }, { partId: 'P1', measureIndex: 1, start: 1, end: 5 },
            { partId: 'P2', measureIndex: 0, start: 0, end: 1 }, { partId: 'P2', measureIndex: 1, start: 1, end: 5 },
          ],
          notes: [{ id: 'P1:1:0', partId: 'P1', measureIndex: 1, pitch: 64, start: 1, duration: 2, velocity: 80, track: 0 }],
        }),
      )
    await expect(getScoreOutline('m5')).resolves.toEqual({
      revision: 3,
      parts: [{ id: 'P1', name: 'P1' }, { id: 'P2', name: 'Organ' }],
      measureCount: 2,
      measures: [{ measure: 1, start: 0, end: 1 }, { measure: 2, start: 1, end: 5 }],
      notes: [{ partId: 'P1', pitch: 64, start: 1, duration: 2 }],
    })

    fetchMock
      .mockResolvedValueOnce(reply(200, { id: 'm5', revision: 1, notesUrl: 'https://x/v1.json' }))
      .mockResolvedValueOnce(reply(200, { tracks: [{ id: 0, name: 'Soprano' }], notes: [{ pitch: 60, start: 0, duration: 1, velocity: 80, track: 0 }] }))
    await expect(getScoreOutline('m5')).resolves.toEqual({ revision: 1, parts: [], measureCount: 0, measures: [], notes: [] })
  })

  it('gets, saves and deletes timed lyrics via fetch, treating TIMED_LYRICS_NOT_FOUND as null', async () => {
    const timed = {
      lyricsMaterialId: 'l1',
      audioMaterialId: 'a1',
      audioRevision: 1,
      lines: [{ order: 1, text: 'Dòng 1', startSeconds: 0, endSeconds: 3 }],
    }
    fetchMock.mockResolvedValueOnce(reply(200, timed))
    await expect(getTimedLyrics('a1')).resolves.toEqual(timed)
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/music-materials\/a1\/timed-lyrics$/)

    fetchMock.mockResolvedValueOnce(reply(404, { code: 'TIMED_LYRICS_NOT_FOUND' }))
    await expect(getTimedLyrics('a1')).resolves.toBeNull()

    fetchMock.mockResolvedValueOnce(reply(404, { code: 'MATERIAL_NOT_FOUND' }))
    await expect(getTimedLyrics('missing')).rejects.toBeInstanceOf(ApiError)

    fetchMock.mockResolvedValueOnce(reply(200, timed))
    await expect(saveTimedLyrics('a1', { lyricsMaterialId: 'l1', lines: timed.lines })).resolves.toEqual(timed)
    expect(fetchMock.mock.calls[3][1]).toMatchObject({
      method: 'PUT',
      body: JSON.stringify({ lyricsMaterialId: 'l1', lines: timed.lines, granularity: 'Line' }),
    })

    fetchMock.mockResolvedValueOnce(reply(204))
    await deleteTimedLyrics('a1')
    expect(fetchMock.mock.calls[4][1]).toMatchObject({ method: 'DELETE' })
  })

  it('uploads typed lyrics and MIDI instrument as multipart form data', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, { id: 'm-txt', materialType: 'Lyrics', fileUrl: null, lyricsText: 'Lạy Chúa' }))
    await uploadMaterial('s1', { kind: 'lyrics', title: 'Lời', lyricsText: 'Lạy Chúa' })
    const txtForm = fetchMock.mock.calls[0][1]?.body as FormData
    expect(Object.fromEntries(txtForm.entries())).toEqual({
      songId: 's1',
      title: 'Lời',
      materialType: 'Lyrics',
      lyricsText: 'Lạy Chúa',
    })

    fetchMock.mockResolvedValueOnce(reply(200, { id: 'm-mid', materialType: 'SampleAudio', fileUrl: 'https://x/a.mid' }))
    const midi = new File(['MThd'], 'a.mid', { type: 'audio/midi' })
    await uploadMaterial('s1', { kind: 'sampleAudio', title: 'MIDI', file: midi, instrument: 'stringEnsemble' })
    const midiForm = fetchMock.mock.calls[1][1]?.body as FormData
    expect(Object.fromEntries([...midiForm.entries()].filter(([k]) => k !== 'file'))).toEqual({
      songId: 's1',
      title: 'MIDI',
      materialType: 'SampleAudio',
      instrument: 'StringEnsemble',
    })
  })

  it('starts, polls and reads latest lyrics extraction job', async () => {
    const job = { id: 'j1', status: 'Queued', lyricsText: null, errorCode: null }
    fetchMock.mockResolvedValueOnce(reply(200, job))
    await expect(startLyricsExtraction('m1')).resolves.toEqual(job)
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/music-materials\/m1\/lyrics-extractions$/)
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'POST' })

    fetchMock.mockResolvedValueOnce(reply(200, { ...job, status: 'Succeeded', lyricsText: 'Xin vâng' }))
    await expect(getLyricsExtraction('m1', 'j1')).resolves.toMatchObject({ status: 'Succeeded', lyricsText: 'Xin vâng' })
    expect(String(fetchMock.mock.calls[1][0])).toMatch(/\/api\/music-materials\/m1\/lyrics-extractions\/j1$/)

    fetchMock.mockResolvedValueOnce(reply(404, { code: 'LYRICS_EXTRACTION_NOT_FOUND' }))
    await expect(getLatestLyricsExtraction('m1')).resolves.toBeNull()
    expect(String(fetchMock.mock.calls[2][0])).toMatch(/\/api\/music-materials\/m1\/lyrics-extractions\/latest$/)

    fetchMock.mockResolvedValueOnce(reply(404, { code: 'MATERIAL_NOT_FOUND' }))
    await expect(getLatestLyricsExtraction('missing')).rejects.toBeInstanceOf(ApiError)
  })

  it('replaces a material file and updates material metadata', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, { id: 'm1', materialType: 'InteractiveScore', fileUrl: 'https://x/v2.mxl' }))
    const file = new File(['xml'], 'v2.mxl')
    const replaced = await replaceMaterialFile('m1', file, true, 'organ')
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/music-materials\/m1\/file$/)
    expect(fetchMock.mock.calls[0][1]?.method).toBe('PUT')
    const form = fetchMock.mock.calls[0][1]?.body as FormData
    expect(Object.fromEntries([...form.entries()].filter(([k]) => k !== 'file'))).toEqual({
      resetProgress: 'true',
      instrument: 'Organ',
    })
    expect(form.get('file')).toBeInstanceOf(File)
    expect(replaced.kind).toBe('interactiveScore')

    fetchMock.mockResolvedValueOnce(reply(200, { id: 'm2' }))
    await updateMaterial('m2', { title: 'Tiêu đề mới', targetSkillId: 'sk1', lyricsText: 'Lời mới' })
    expect(String(fetchMock.mock.calls[1][0])).toMatch(/\/api\/music-materials\/m2$/)
    expect(fetchMock.mock.calls[1][1]).toMatchObject({
      method: 'PUT',
      body: JSON.stringify({ title: 'Tiêu đề mới', targetSkillId: 'sk1', lyricsText: 'Lời mới' }),
    })
  })

  it('lists material learning progress with PascalCase status query and maps statuses', async () => {
    fetchMock.mockResolvedValueOnce(
      reply(200, {
        items: [
          { memberId: 'mp1', fullName: 'A', status: 'NotStarted', updatedAt: null },
          { memberId: 'mp2', fullName: 'B', status: 'NeedsPractice', updatedAt: '2026-11-01T00:00:00Z' },
          { memberId: 'mp3', fullName: 'C', status: 'Learned', updatedAt: '2026-11-02T00:00:00Z' },
        ],
        pageNumber: 1,
        pageSize: 20,
        totalCount: 3,
        totalPages: 1,
      }),
    )

    const page = await listLearningProgress('m1', 'needsPractice', { pageNumber: 1, pageSize: 20 })
    const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost')
    expect(url.pathname).toBe('/api/music-materials/m1/learning-progress')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      status: 'NeedsPractice',
      pageNumber: '1',
      pageSize: '20',
    })
    expect(page.items.map((item) => item.status)).toEqual(['notStarted', 'needsPractice', 'learned'])
  })
})
