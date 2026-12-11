import { Radio, Select, Typography } from 'antd'
import dayjs from 'dayjs'
import { colors } from '@/styles/tokens'
import { adminReportKinds, reportDefinitions } from '../reportDefinitions'
import { reportFormatLabels, type AdminReportKind, type ReportExportRequest, type ReportFilters, type ReportFormat } from '../types'
import type { FilterOption } from './ReportFilterBar'
import { Form, FormDrawer, SELECT_POPUP_PROPS } from '@/shared/ui'

export interface ExportReportDrawerProps {
  open: boolean
  initialKind: AdminReportKind
  /** The page's filters: the export holds exactly the rows the page shows. */
  filters?: ReportFilters
  seasons: FilterOption[]
  choirs?: FilterOption[]
  exporting?: boolean
  onSubmit: (request: ReportExportRequest) => void
  onCancel: () => void
}

interface ExportFormValues {
  kind: AdminReportKind
  format: ReportFormat
}

/** The page's filters in words, e.g. "Tháng 11/2026 · Mùa Vọng · Ca đoàn Cecilia". */
function scopeText({ month, seasonId, choirId }: ReportFilters, seasons: FilterOption[], choirs: FilterOption[]) {
  const nameOf = (options: FilterOption[], id: string) => options.find((option) => option.value === id)?.label ?? 'đang lọc'
  const parts = [
    month && `Tháng ${dayjs(`${month}-01`).format('MM/YYYY')}`,
    // Season names already read "Mùa Vọng", "Mùa Chay"…
    seasonId && nameOf(seasons, seasonId),
    choirId && `Ca đoàn ${nameOf(choirs, choirId)}`,
  ].filter(Boolean)
  return parts.length > 0 ? parts.join(' · ') : 'Toàn bộ dữ liệu (trang chưa lọc)'
}

/**
 * Exports a report (FE-53) to a file (`GET /api/reports/export`) with the page's own filters (owner 2026-12-04): month
 * and season together or neither, as `ExportReportRequestValidator` allows, plus the choir. The backend records each export.
 */
export function ExportReportDrawer({
  open,
  initialKind,
  filters = {},
  seasons,
  choirs = [],
  exporting = false,
  onSubmit,
  onCancel,
}: Readonly<ExportReportDrawerProps>) {
  const scope = { month: filters.month, seasonId: filters.seasonId, choirId: filters.choirId }

  return (
    <FormDrawer
      open={open}
      title="Xuất báo cáo"
      okText="Xuất báo cáo"
      okButtonProps={{ htmlType: 'submit', loading: exporting }}
      cancelButtonProps={{ disabled: exporting }}
      onCancel={onCancel}
      // Only a report kind and a format: closing never asks (owner 2026-12-04, audit D).
      isDirty={() => false}
      destroyOnHidden
      drawerRender={(dom) => (
        <Form<ExportFormValues>
          layout="vertical"
          disabled={exporting}
          initialValues={{ kind: initialKind, format: 'xlsx' }}
          onFinish={({ kind, format }) =>
            onSubmit({
              kind,
              format,
              filters: Object.fromEntries(Object.entries(scope).filter(([, value]) => value)) as ReportFilters,
            })
          }
        >
          {dom}
        </Form>
      )}
    >
      <Form.Item label="Loại báo cáo" name="kind" rules={[{ required: true, message: 'Vui lòng chọn loại báo cáo.' }]}>
        <Select {...SELECT_POPUP_PROPS} options={adminReportKinds.map((kind) => ({ value: kind, label: reportDefinitions[kind].label }))} />
      </Form.Item>
      <Form.Item label="Định dạng" name="format">
        <Radio.Group
          optionType="button"
          options={(Object.keys(reportFormatLabels) as ReportFormat[]).map((format) => ({
            value: format,
            label: reportFormatLabels[format],
          }))}
        />
      </Form.Item>
      <section className="hm-form-context" aria-label="Phạm vi xuất" style={{ marginBottom: 0 }}>
        <Typography.Paragraph style={{ margin: 0 }}>
          <Typography.Text strong>Phạm vi: </Typography.Text>
          {scopeText(scope, seasons, choirs)}
        </Typography.Paragraph>
        <Typography.Paragraph style={{ margin: 0, color: colors.textMuted }}>
          Tệp xuất ra gồm toàn bộ dữ liệu theo bộ lọc đang chọn trên trang và được lưu vào lịch sử xuất báo cáo. Để đổi phạm vi, vui lòng đóng
          ngăn này và đổi bộ lọc trên trang.
          {filters.choirId && ' Điểm danh, xác nhận tham gia và bài tập chỉ gồm ca viên của ca đoàn đang lọc.'}
        </Typography.Paragraph>
      </section>
    </FormDrawer>
  )
}
