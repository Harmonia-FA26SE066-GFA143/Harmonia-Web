import { Alert, Button, InputNumber, Select, Typography } from 'antd'
import { useScoreOutline, type SongMaterial } from '@/features/music-library'
import { Form, SELECT_POPUP_PROPS } from '@/shared/ui'
import { colors, spacing } from '@/styles/tokens'
import { passageScore, type PassageValues } from '../passage'

/**
 * The measures to practise (BE bf904ac, B91): members are scored on them only. Left empty, the whole song. Shown once a
 * MusicXML score is attached; with several, the one the measures are counted in is chosen here.
 */
export function PassageFields({ scores }: Readonly<{ scores: SongMaterial[] }>) {
  const form = Form.useFormInstance<PassageValues>()
  const pickedId: string | undefined = Form.useWatch('referenceMaterialId', form)
  const score = passageScore(scores, pickedId)
  const outline = useScoreOutline(score)
  if (!score) return null
  const count = outline.data?.measureCount
  if (count === 0) {
    return (
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: spacing.md }}
        title="Chưa chọn được đoạn tập cho bản nhạc này."
        description="Bản nhạc được lưu trước khi có thông tin ô nhịp. Vui lòng thay bằng đúng tệp MusicXML đó trong Kho bài hát."
      />
    )
  }
  const measureRule = { type: 'number' as const, min: 1, max: count, message: count ? `Ô nhịp từ 1 đến ${count}.` : 'Ô nhịp từ 1 trở lên.' }
  return (
    <>
      {scores.length > 1 && (
        <Form.Item label="Bản nhạc của đoạn tập" name="referenceMaterialId" initialValue={scores[0].id}>
          <Select {...SELECT_POPUP_PROPS} options={scores.map(({ id, title }) => ({ value: id, label: title }))} />
        </Form.Item>
      )}
      <div className="hm-form-row-2">
        <Form.Item
          label="Đoạn tập từ ô nhịp"
          name="fromMeasure"
          dependencies={['toMeasure']}
          rules={[
            measureRule,
            ({ getFieldValue }) => ({
              validator: (_, value?: number | null) =>
                value || !getFieldValue('toMeasure') ? Promise.resolve() : Promise.reject(new Error('Vui lòng nhập ô nhịp bắt đầu.')),
            }),
          ]}
        >
          <InputNumber min={1} max={count} precision={0} placeholder="Cả bài" style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item
          label="Đến ô nhịp"
          name="toMeasure"
          dependencies={['fromMeasure']}
          rules={[
            measureRule,
            ({ getFieldValue }) => ({
              validator: (_, value?: number | null) => {
                const from: number | null | undefined = getFieldValue('fromMeasure')
                if (!value) return from ? Promise.reject(new Error('Vui lòng nhập ô nhịp kết thúc.')) : Promise.resolve()
                return from && value < from ? Promise.reject(new Error('Ô nhịp kết thúc phải từ ô bắt đầu trở đi.')) : Promise.resolve()
              },
            }),
          ]}
        >
          <InputNumber min={1} max={count} precision={0} placeholder="Cả bài" style={{ width: '100%' }} />
        </Form.Item>
      </div>
      <Typography.Paragraph style={{ color: colors.textMuted, marginTop: -spacing.sm }}>
        {outline.isError ? (
          <>
            Không đọc được số ô nhịp của bản nhạc.{' '}
            <Button type="link" size="small" style={{ padding: 0 }} loading={outline.isFetching} onClick={() => outline.refetch()}>
              Thử lại
            </Button>
          </>
        ) : (
          `${count ? `Bản nhạc có ${count} ô nhịp, đếm từ ô đầu tiên. ` : ''}Để trống nếu tập cả bài; có đoạn tập thì bản thu chỉ được chấm trên đoạn đó.`
        )}
      </Typography.Paragraph>
    </>
  )
}
