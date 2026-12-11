import { Flex, Input, Select } from 'antd'
import { useChoirs } from '@/features/choirs'
import { useCatalogOptions } from '@/features/system-categories'
import { Icon, SELECT_POPUP_PROPS } from '@/shared/ui'
import { colors, spacing, typography } from '@/styles/tokens'
import type { PracticeFilters } from '../api/practiceApi'

const label = { fontSize: typography.metadata.fontSize, color: colors.textMuted }

/**
 * The Choir Director's narrowing of a practice list (BE 3df4043): a name or title, and (when `scoped`) one of their
 * choirs and one skill. The keyword is sent as typed; the caller debounces it.
 */
export function PracticeFilterFields({
  id,
  value,
  onChange,
  keywordLabel,
  scoped = true,
}: Readonly<{
  id: string
  value: PracticeFilters
  onChange: (next: PracticeFilters) => void
  keywordLabel: string
  /** Show the choir and skill selects; an assignment's own submissions take the keyword only. */
  scoped?: boolean
}>) {
  const choirs = useChoirs(scoped)
  const skills = useCatalogOptions('skills')
  return (
    <Flex gap={spacing.md} wrap align="flex-end">
      <Flex vertical gap={4} style={{ width: 260, maxWidth: '100%' }}>
        <label htmlFor={`${id}-keyword`} style={label}>
          {keywordLabel}
        </label>
        <Input
          id={`${id}-keyword`}
          allowClear
          maxLength={100}
          prefix={<Icon name="search" />}
          placeholder="Nhập để tìm…"
          value={value.keyword}
          onChange={(event) => onChange({ ...value, keyword: event.target.value })}
        />
      </Flex>
      {scoped && (
        <>
          <Flex vertical gap={4} style={{ width: 220, maxWidth: '100%' }}>
            <label htmlFor={`${id}-choir`} style={label}>
              Ca đoàn
            </label>
            <Select
              {...SELECT_POPUP_PROPS}
              id={`${id}-choir`}
              allowClear
              placeholder="Tất cả ca đoàn"
              value={value.choirId}
              onChange={(choirId?: string) => onChange({ ...value, choirId })}
              loading={choirs.isPending}
              options={(choirs.data ?? []).map((choir) => ({ value: choir.id, label: choir.name }))}
            />
          </Flex>
          <Flex vertical gap={4} style={{ width: 200, maxWidth: '100%' }}>
            <label htmlFor={`${id}-skill`} style={label}>
              Kỹ năng
            </label>
            <Select
              {...SELECT_POPUP_PROPS}
              id={`${id}-skill`}
              allowClear
              showSearch
              optionFilterProp="label"
              placeholder="Tất cả kỹ năng"
              value={value.skillId}
              onChange={(skillId?: string) => onChange({ ...value, skillId })}
              options={skills}
            />
          </Flex>
        </>
      )}
    </Flex>
  )
}
