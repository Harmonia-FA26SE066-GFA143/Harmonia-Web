import { Alert, Button, Checkbox, Flex, Select, Typography } from 'antd'
import { useRef, useState } from 'react'
import { colors, component, spacing } from '@/styles/tokens'
import { materialFileProblem } from '../songErrors'
import {
  materialExtensions,
  materialKindLabels,
  playbackInstrumentLabels,
  rendersPlayback,
  type PlaybackInstrument,
  type SongMaterial,
} from '../types'
import { FormDrawer, Icon, SELECT_POPUP_PROPS, visuallyHidden } from '@/shared/ui'

export interface ReplaceMaterialFileDrawerProps {
  /** The drawer is open while a material is set. */
  material?: SongMaterial
  saving?: boolean
  /** `instrument` only for a MIDI or MusicXML file: the backend renders it again with that instrument. */
  onSubmit: (file: File, resetProgress: boolean, instrument?: PlaybackInstrument) => void
  onCancel: () => void
}

/**
 * Replaces the file of a material (`PUT /api/music-materials/{id}/file`): same kind, title, target skill and
 * assignments. What members marked ("đã học", "cần luyện thêm") is kept unless the content changed enough to clear it.
 */
export function ReplaceMaterialFileDrawer({ material, saving = false, onSubmit, onCancel }: Readonly<ReplaceMaterialFileDrawerProps>) {
  const [file, setFile] = useState<File>()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [resetProgress, setResetProgress] = useState(false)
  const [instrument, setInstrument] = useState<PlaybackInstrument>('piano')
  // Set when "Thay file" is pressed before a file is picked; the button stays clickable and says what is missing.
  const [missing, setMissing] = useState(false)
  const problem = material && file ? materialFileProblem(material.kind, file) : undefined
  // MIDI or MusicXML: the backend renders playback again with the chosen instrument.
  const playback = Boolean(file && rendersPlayback(file.name))

  const reset = () => {
    setFile(undefined)
    setResetProgress(false)
    setInstrument('piano')
    setMissing(false)
  }

  return (
    <FormDrawer
      open={Boolean(material)}
      title={material ? `Thay tệp: ${material.title}` : 'Thay tệp'}
      okText="Thay tệp"
      cancelText="Hủy"
      okButtonProps={{ loading: saving }}
      cancelButtonProps={{ disabled: saving }}
      onOk={() => {
        if (!file) setMissing(true)
        else if (!problem) onSubmit(file, resetProgress, playback ? instrument : undefined)
      }}
      onCancel={() => {
        reset()
        onCancel()
      }}
      afterClose={reset}
      isDirty={() => Boolean(file) || resetProgress}
      size={component.drawer.sm}
      destroyOnHidden
    >
      {material && (
        <Flex vertical gap={spacing.md}>
          <div className="hm-form-context" style={{ marginBottom: 0 }}>
            <Typography.Text style={{ color: colors.textMuted }}>
              {materialKindLabels[material.kind]} · tệp hiện tại: {material.fileName ?? 'không có'}. Tên, loại, bè và các bài tập đang gắn tài liệu vẫn được giữ nguyên.
            </Typography.Text>
          </div>
          {/* A hidden native input and one Button, never a Button nested in <Upload> (WCAG 4.1.2, audit #12). */}
          <input
            ref={fileInputRef}
            type="file"
            accept={materialExtensions[material.kind].join(',')}
            tabIndex={-1}
            aria-hidden="true"
            style={visuallyHidden}
            onChange={(event) => {
              const picked = event.currentTarget.files?.[0]
              event.currentTarget.value = ''
              if (!picked) return
              setFile(picked)
              setMissing(false)
            }}
          />
          <Button icon={<Icon name="upload" />} onClick={() => fileInputRef.current?.click()} style={{ alignSelf: 'flex-start' }}>
            {file ? 'Chọn tệp khác' : 'Chọn tệp mới'}
          </Button>
          {file && !problem && <Typography.Text>Tệp mới: {file.name}</Typography.Text>}
          {problem && <Alert type="error" showIcon title={problem} />}
          {missing && <Alert type="error" showIcon title="Vui lòng chọn tệp mới." />}
          {playback && !problem && (
            <Flex vertical gap={spacing.xs}>
              <Typography.Text id="replace-instrument">Nhạc cụ phát trong phòng tập và ứng dụng di động</Typography.Text>
              <Select
                {...SELECT_POPUP_PROPS}
                aria-labelledby="replace-instrument"
                value={instrument}
                onChange={setInstrument}
                options={Object.entries(playbackInstrumentLabels).map(([value, label]) => ({ value, label }))}
                style={{ maxWidth: 240 }}
              />
            </Flex>
          )}
          <Checkbox checked={resetProgress} onChange={(event) => setResetProgress(event.target.checked)}>
            Xoá tiến độ học của ca viên với tài liệu này (khi nội dung đã đổi nhiều)
          </Checkbox>
        </Flex>
      )}
    </FormDrawer>
  )
}
