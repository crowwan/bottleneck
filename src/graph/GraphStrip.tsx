import { useId, type ReactNode } from 'react'
import './Graph.css'

// 범례 한 항목: 그래프의 어느 선인가와 그 이름
export type LegendItem = { readonly line: 'traffic' | 'upcoming' | 'incoming' | 'limit' | 'behind' | 'waiting'; readonly label: string }

type GraphStripProps = {
  open: boolean
  onToggle(): void
  legend: readonly LegendItem[] // 그래프에 있는 선만
  children: ReactNode // 그래프. 접히면 그리지 않는다
}

// 캔버스와 조작 줄 사이의 그래프 띠(SPEC-005): 머리 줄(접는 단추 + 범례)과 그래프 자리. 접으면 머리 줄만 남는다
export function GraphStrip({ open, onToggle, legend, children }: GraphStripProps) {
  const bodyId = useId()
  return (
    <section className="graph-strip" aria-label="그래프">
      <div className="graph-head">
        <button type="button" className="graph-toggle" aria-expanded={open} aria-controls={open ? bodyId : undefined} onClick={onToggle}>
          그래프{' '}
          <span className="graph-chevron" aria-hidden="true">
            ▾
          </span>
        </button>
        <ul className="graph-legend" aria-label="범례">
          {legend.map(({ line, label }) => (
            <li key={line}>
              <LegendKey line={line} />
              {label}
            </li>
          ))}
        </ul>
      </div>
      {open && <div id={bodyId}>{children}</div>}
    </section>
  )
}

// 견본: 면은 네모, 나머지는 가운데를 지나는 선. 색·굵기·점선은 그래프와 같은 CSS 규칙
function LegendKey({ line }: { line: LegendItem['line'] }) {
  return (
    <svg className="graph-key" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path data-line={line} d={line === 'behind' ? 'M5 15H95V85H5Z' : 'M0 50H100'} />
    </svg>
  )
}
