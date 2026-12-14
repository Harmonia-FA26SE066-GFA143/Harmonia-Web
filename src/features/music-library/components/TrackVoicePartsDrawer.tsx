import { Alert, Select, Typography } from 'antd'
import { useLookup, vocalSkillCategoryId } from '@/features/system-categories'
import { ErrorState, Form, FormDrawer, SectionSkeleton, SELECT_POPUP_PROPS, inVoicePart, voicePartName, voiceParts } from '@/shared/ui'
import { colors, component } from '@/styles/tokens'
import { useScoreOutline } from '../hooks/useSongs'
import type { SongMaterial, TrackVoicePart } from '../types'

export interface TrackVoicePartsDrawerProps {
  /** The MusicXML score being mapped; the drawer is open while one is set. */
  material?: SongMaterial
  saving?: boolean
  /** `fileRevision`: the revision the parts were read from; the backend refuses a mapping built on another one. */
  onSubmit: (trackVoiceParts: TrackVoicePart[], fileRevision: number) => void
  onCancel: () => void
}

/** The voice part a track name already says ("Soprano", "Nữ cao"), which the backend then recognizes by itself. */
const recognized = (name: string) => voiceParts.find(({ pattern }) => inVoicePart([name], pattern))?.name

/**
 * Says which voice part each part of a MusicXML score is (BE bf904ac, B94), so a recording is compared with the
 * member's own line when the score only names its parts "P1", "P2". A replaced file clears the mapping.
 */
export function TrackVoicePartsDrawer({ material, saving = false, onSubmit, onCancel }: Readonly<TrackVoicePartsDrawerProps>) {
  const [form] = Form.useForm<{ parts?: Record<string, string | undefined> }>()
  const outline = useScoreOutline(material)
  const skills = useLookup('skills')
  const options = (skills.data ?? [])
    .filter((skill) => skill.categoryId === vocalSkillCategoryId)
    .map((skill) => ({ value: skill.id, label: voicePartName(skill.name) }))
  // A skill switched off since is shown as not chosen: the backend would refuse it, and its name is no longer listed.
  const mapped = (material?.trackVoiceParts ?? []).filter(({ skillId }) => options.some(({ value }) => value === skillId))
  const parts = outline.data?.parts ?? []
  const ready = outline.data !== undefined && skills.data !== undefined && parts.length > 0

  return (
    <FormDrawer
      open={Boolean(material)}
      title="Gán bè cho bản nhạc"
      okText="Lưu bè"
      size={component.drawer.sm}
      okButtonProps={{ loading: saving, disabled: !ready }}
      cancelButtonProps={{ disabled: saving }}
      onOk={() => form.submit()}
      onCancel={onCancel}
      destroyOnHidden
    >
      {material && (
        <>
          <div className="hm-form-context">
            <Typography.Text strong>{material.title}</Typography.Text>
            <Typography.Paragraph style={{ margin: 0, color: colors.textMuted }}>
              Chọn bè hát của từng dòng nhạc để bản thu được so đúng bè của ca viên. Dòng đệm đàn để trống.
            </Typography.Paragraph>
          </div>
          {(outline.isPending || skills.isPending) && <SectionSkeleton rows={4} label="Đang đọc các dòng nhạc" />}
          {(outline.isError || skills.isError) && (
            <ErrorState
              headingLevel={3}
              title="Không đọc được các dòng nhạc"
              error={outline.error ?? skills.error}
              onRetry={() => [outline, skills].forEach((query) => query.isError && query.refetch())}
              retrying={outline.isFetching || skills.isFetching}
            />
          )}
          {outline.data !== undefined && parts.length === 0 && (
            <Alert
              type="info"
              showIcon
              title="Bản nhạc này được lưu trước khi có thông tin từng dòng nhạc."
              description="Vui lòng dùng nút Thay tệp để tải lại đúng tệp MusicXML, rồi gán bè."
            />
          )}
          {ready && (
            <Form
              form={form}
              initialValues={{ parts: Object.fromEntries(mapped.map(({ partId, skillId }) => [partId, skillId])) }}
              onFinish={({ parts: chosen = {} }: { parts?: Record<string, string | undefined> }) =>
                onSubmit(
                  parts.flatMap(({ id }) => (chosen[id] ? [{ partId: id, skillId: chosen[id] }] : [])),
                  outline.data.revision,
                )
              }
            >
              {parts.map(({ id, name }, index) => (
                <Form.Item key={id} name={['parts', id]} label={`Dòng ${index + 1}: ${name || id}`}>
                  <Select
                    {...SELECT_POPUP_PROPS}
                    allowClear
                    options={options}
                    placeholder={recognized(name) ? `Tự nhận theo tên: ${recognized(name)}` : 'Chưa gán bè'}
                  />
                </Form.Item>
              ))}
            </Form>
          )}
        </>
      )}
    </FormDrawer>
  )
}
