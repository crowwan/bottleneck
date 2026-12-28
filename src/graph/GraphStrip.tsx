import { useId, type ReactNode } from 'react'
import { areaWords } from '../language/words/areas'
import { graphWords } from '../language/words/graph'
import { LineKey } from './LineKey'
import './Graph.css'

type GraphStripProps = {
  open: boolean
  onToggle(): void
  children: ReactNode // 그래프, 있으면 그 아래에 클러스터 칸(SPEC-006). 접히면 그리지 않는다
}

// 좁은 화면에서 캔버스 아래의 그래프 띠(SPEC-005): 머리 줄(접는 단추 + 범례)과 그래프 자리. 접으면 머리 줄만 남는다.
// 고르기가 없어 선은 늘 트래픽과 올 모양이다. 넓은 화면은 그래프 판과 카드의 요소 그래프다(SPEC-014)
export function GraphStrip({ open, onToggle, children }: GraphStripProps) {
  const bodyId = useId()
  const words = graphWords()
  return (
    <section className="graph-strip" aria-label={areaWords().sheets.graph}>
      <div className="graph-head">
        <button type="button" className="graph-toggle" aria-expanded={open} aria-controls={open ? bodyId : undefined} onClick={onToggle}>
          {words.graph}{' '}
          <span className="graph-chevron" aria-hidden="true">
            ▾
          </span>
        </button>
        <ul className="graph-legend" aria-label={words.legend}>
          <li>
            <LineKey line="traffic" />
            {words.traffic}
          </li>
          <li>
            <LineKey line="upcoming" />{words.upcoming}
          </li>
        </ul>
      </div>
      {open && (
        <div id={bodyId} className="graph-body">
          {children}
        </div>
      )}
    </section>
  )
}
