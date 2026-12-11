/** The hover card of the report charts: an optional heading and one line per mark, text in text inks. */
export function ChartTooltipBox({ title, rows }: Readonly<{ title?: string; rows: { label: string; value: string; color: string }[] }>) {
  return (
    <div className="hm-chart-tooltip">
      {title && <div className="hm-chart-tooltip__title">{title}</div>}
      {rows.map((row) => (
        <div key={row.label} className="hm-chart-tooltip__row">
          <span aria-hidden style={{ background: row.color }} />
          {row.label}
          <b>{row.value}</b>
        </div>
      ))}
    </div>
  )
}
