import { Input, Typography, type InputRef } from 'antd'
import { useRef } from 'react'
import { generatePath, Link } from 'react-router'
import { paths } from '@/app/router/paths'
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue'
import { matchesSearch } from '@/shared/utils/search'
import { colors, component, spacing, typography } from '@/styles/tokens'
import { useSongs } from '../hooks/useSongs'
import type { Song, SongValues } from '../types'
import { Form, FormDrawer } from '@/shared/ui'

export interface SongFormDrawerProps {
  open: boolean
  /** Song being edited; absent when adding. */
  song?: Song
  saving?: boolean
  /** Shown under the title, e.g. when the backend reports a duplicate. */
  titleError?: string
  /** The title or composer changed: an earlier duplicate error no longer describes the form. */
  onEdited?: () => void
  onSubmit: (values: SongValues) => void
  onCancel: () => void
}

const clean = (value?: string) => value?.trim() || undefined

/**
 * Library songs whose title holds what is typed (accents ignored), so a duplicate is seen before saving (audit E-6).
 * A hint only: the backend refuses only the same title with the same composer, case ignored but accents kept
 * ("Xin Vâng" = "xin vâng" ≠ "Xin Vang"; SONG_TITLE_DUPLICATE, Latin1_General_100_CI_AS since BE 5c02ca9).
 */
function SimilarSongs({ songId }: Readonly<{ songId?: string }>) {
  const title: string | undefined = Form.useWatch('title')
  const term = useDebouncedValue((title ?? '').trim())
  return term.length >= 3 ? <SimilarSongList term={term} songId={songId} /> : null
}

function SimilarSongList({ term, songId }: Readonly<{ term: string; songId?: string }>) {
  const songs = useSongs({ search: term }, { pageNumber: 1, pageSize: 10 })
  const similar = (songs.data?.items ?? []).filter((song) => song.id !== songId && matchesSearch(term, song.title)).slice(0, 3)
  if (similar.length === 0) return null
  return (
    <div className="hm-form-context" role="note" style={{ marginTop: -spacing.sm, marginBottom: spacing.md }}>
      <Typography.Text style={{ fontSize: typography.metadata.fontSize, color: colors.textMuted }}>
        Kho đã có bài tên gần giống. Kiểm tra để không nhập trùng:
      </Typography.Text>
      <ul style={{ margin: `${spacing.xs}px 0 0`, paddingInlineStart: spacing.lg }}>
        {similar.map((song) => (
          <li key={song.id}>
            <Link to={generatePath(paths.director.songDetail, { songId: song.id })} target="_blank" rel="noopener noreferrer">
              {song.title}
            </Link>
            {song.composer ? ` · ${song.composer}` : ''}
          </li>
        ))}
      </ul>
    </div>
  )
}

/**
 * Add/edit the song fields of POST/PUT /api/songs. Only the title is required; maximum lengths follow the backend
 * validator. Classification is edited on the song page.
 */
export function SongFormDrawer({ open, song, saving = false, titleError, onEdited, onSubmit, onCancel }: Readonly<SongFormDrawerProps>) {
  const [form] = Form.useForm<SongValues>()
  const titleRef = useRef<InputRef>(null)
  return (
    <FormDrawer
      isDirty={() => form.isFieldsTouched()}
      open={open}
      // The opener's words (SYS-07): "Chỉnh sửa" on the song page, "Thêm bài hát" in the library.
      title={song ? 'Chỉnh sửa' : 'Thêm bài hát'}
      okText={song ? 'Lưu thay đổi' : 'Lưu bài hát'}
      cancelText="Hủy"
      okButtonProps={{ htmlType: 'submit', loading: saving }}
      cancelButtonProps={{ disabled: saving }}
      onCancel={onCancel}
      initialFocusRef={titleRef}
      size={component.drawer.md}
      destroyOnHidden
      drawerRender={(dom) => (
        <Form<SongValues>
          form={form}
          layout="vertical"
          onValuesChange={(changed: Partial<SongValues>) => {
            if (titleError && ('title' in changed || 'composer' in changed)) onEdited?.()
          }}
          initialValues={{
            title: song?.title,
            composer: song?.composer ?? undefined,
            lyricist: song?.lyricist ?? undefined,
            musicalKey: song?.musicalKey ?? undefined,
            tempo: song?.tempo ?? undefined,
            notes: song?.notes ?? undefined,
          }}
          onFinish={(values) =>
            onSubmit({
              title: values.title.trim(),
              composer: clean(values.composer),
              lyricist: clean(values.lyricist),
              musicalKey: clean(values.musicalKey),
              tempo: clean(values.tempo),
              notes: clean(values.notes),
            })
          }
        >
          {dom}
        </Form>
      )}
    >
      {!song && (
        // Audit E-8: a song with no classification is never suggested for a Mass (SongSuggestionService).
        <p className="hm-form-context">
          Sau khi lưu, trang chi tiết bài hát sẽ mở ra để thêm phân loại (mùa phụng vụ, loại Thánh lễ, phần phụng vụ) và tài liệu (bản nhạc, âm thanh mẫu, lời bài hát).
          Bài chưa phân loại sẽ không được gợi ý khi lập danh sách bài hát.
        </p>
      )}
      <Form.Item
        label="Tên bài hát"
        name="title"
        validateStatus={titleError ? 'error' : undefined}
        help={titleError}
        rules={[
          { required: true, whitespace: true, message: 'Vui lòng nhập tên bài hát.' },
          { max: 200, message: 'Tên bài hát tối đa 200 ký tự.' },
        ]}
      >
        <Input ref={titleRef} placeholder="Ví dụ: Con Bước Lên Bàn Thờ" />
      </Form.Item>
      <SimilarSongs songId={song?.id} />
      <div className="hm-form-row-2">
        <Form.Item label="Nhạc sĩ" name="composer" rules={[{ max: 150, message: 'Tối đa 150 ký tự.' }]}>
          <Input placeholder="Ví dụ: Lm. Kim Long" />
        </Form.Item>
        <Form.Item label="Người viết lời" name="lyricist" rules={[{ max: 150, message: 'Tối đa 150 ký tự.' }]}>
          <Input placeholder="Ví dụ: Xuân Tường" />
        </Form.Item>
      </div>
      <div className="hm-form-row-2">
        <Form.Item
          label="Giọng"
          name="musicalKey"
          // CreateSongRequestValidator.cs:14 keeps 10 characters: "Si giáng trưởng" would not fit, "Bb" does.
          extra="Viết gọn, tối đa 10 ký tự: Rê trưởng, Bb, F#m."
          rules={[{ max: 10, message: 'Tối đa 10 ký tự. Viết gọn, ví dụ Bb thay cho Si giáng trưởng.' }]}
        >
          <Input placeholder="Ví dụ: Rê trưởng" />
        </Form.Item>
        <Form.Item label="Nhịp độ" name="tempo" rules={[{ max: 50, message: 'Tối đa 50 ký tự.' }]}>
          <Input placeholder="Ví dụ: Andante" />
        </Form.Item>
      </div>
      <Form.Item label="Ghi chú" name="notes" rules={[{ max: 1000, message: 'Tối đa 1000 ký tự.' }]}>
        <Input.TextArea rows={3} showCount maxLength={1000} placeholder="Ví dụ: Hát nhẹ nhàng phần điệp khúc, có thể phân bè S/A" />
      </Form.Item>
    </FormDrawer>
  )
}
