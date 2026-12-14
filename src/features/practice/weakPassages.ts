import type { MeasureStatistic } from './types'

/** From this share of the members on, a measure is worth rehearsing with the whole voice part. The Web's choice. */
export const weakRate = 50

export const percent = (rate: number) => `${Math.round(rate)}%`

/** One hue from pale to dark, always with the share in words on hover and in the table. */
export const shareSteps = [
  { key: 'none', text: 'Không ai lệch', holds: (rate: number) => rate === 0 },
  { key: 'few', text: 'Dưới 25%', holds: (rate: number) => rate < 25 },
  { key: 'some', text: '25–49%', holds: (rate: number) => rate < weakRate },
  { key: 'half', text: '50–74%', holds: (rate: number) => rate < 75 },
  { key: 'most', text: 'Từ 75%', holds: () => true },
] as const

/** The colour step of a measure; `unknown` when too few members sang it. */
export const stepOf = (item?: MeasureStatistic) =>
  item ? (shareSteps.find(({ holds }) => holds(item.errorRate)) ?? shareSteps[0]).key : 'unknown'

const issueLabels = { flat: 'hát thấp', sharp: 'hát cao', rushing: 'nhanh', dragging: 'chậm' } as const

export const issuesText = (issues: MeasureStatistic['issues']) =>
  (Object.keys(issueLabels) as (keyof typeof issueLabels)[])
    .filter((kind) => issues[kind])
    .map((kind) => `${issueLabels[kind]} ${issues[kind]}`)
    .join(', ')

export const measureText = (measure: number, item: MeasureStatistic | undefined, minimum: number) =>
  item
    ? `Ô nhịp ${measure}: ${item.affectedMemberCount}/${item.coveredMemberCount} ca viên lệch (${percent(item.errorRate)})${
        item.affectedMemberCount > 0 ? ` · ${issuesText(item.issues)}` : ''
      }`
    : `Ô nhịp ${measure}: chưa đủ ${minimum} ca viên hát`

export interface WeakPassage {
  fromMeasure: number
  toMeasure: number
  /** The worst measure of the passage. */
  rate: number
}

/** Neighbouring weak measures read as one passage, the worst first: that is what a rehearsal takes up. */
export function weakPassages(measures: MeasureStatistic[]): WeakPassage[] {
  const passages: WeakPassage[] = []
  for (const { measure, errorRate } of measures.toSorted((a, b) => a.measure - b.measure)) {
    if (errorRate < weakRate) continue
    const last = passages.at(-1)
    if (last && last.toMeasure === measure - 1) {
      last.toMeasure = measure
      last.rate = Math.max(last.rate, errorRate)
    } else passages.push({ fromMeasure: measure, toMeasure: measure, rate: errorRate })
  }
  return passages.toSorted((a, b) => b.rate - a.rate || a.fromMeasure - b.fromMeasure)
}
