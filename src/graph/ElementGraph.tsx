import { memo } from 'react'
import { useLanguage } from '../language/useLanguage'
import { behindTimeText } from './behindText'
import { axisRatio, behindPath, linePath, percent, stepPath } from './geometry'
import type { BehindTime, ElementData, GraphMarkerData, PickedLines } from './graphData'
import { GraphFrame, Lane, LineNames, Ticks } from './GraphFrame'
import { LineKey } from './LineKey'
import { RolloutBands } from './RolloutBands'

type ElementGraphProps = {
  label: string
  data: ElementData
  now: GraphMarkerData | null // 선의 이름은 세로 선 옆이 아니라 그래프 위의 한 줄에 적는다
  pointer?: GraphMarkerData | null
  onPointer?(ratio: number | null): void
  behindTime?: BehindTime | null // 못 따라간 동안의 길이(SPEC-008). 견줄 처리 한도가 없으면 null
}

// 고른 요소의 그래프(SPEC-014 "요소 그래프"): 들어오는 양 · 처리 한도 · 못 따라간 동안의 면, 큐면 쌓인 것. 아래에 못 따라간 동안의 길이 한 줄.
// 그릴 값만 받는다. 선은 data 가 바뀔 때만 다시 그린다. 카드 안이라 짧아서, 선의 이름을 그래프 안에 두면 어느 쪽이든 선과 면을 덮는다.
// 이름의 줄은 아직 돌지 않아 이름이 없어도 자리가 있다(생길 때 그래프가 밀리지 않게). 그림의 이름이 같은 것을 말해 따로 읽히지 않는다
export function ElementGraph({ data, now, behindTime = null, ...frame }: ElementGraphProps) {
  return (
    <>
      <p className="graph-names" aria-hidden="true">
        {now && <LineNames lines={now.rate} />}
      </p>
      <GraphFrame {...frame} now={now && { ...now, rate: [] }} axis={data.axis} lanes={1}>
        <ElementLines data={data} />
      </GraphFrame>
      {behindTime && (
        <p className="graph-behind-time">
          <LineKey line="behind" />
          {behindTimeText(behindTime)}
        </p>
      )}
    </>
  )
}

const ElementLines = memo(function ElementLines({ data }: { data: ElementData }) {
  useLanguage() // memo 안이라 스스로 구독한다(배포의 구간 위의 글자)
  const { axis, picked, previous, nodeUps } = data
  return (
    <>
      <RolloutBands data={data} />
      <Ticks axis={axis} />
      <div className="graph-rows">
        <Lane name="rate">
          {picked.kind === 'queue' ? (
            <>
              {previous && <path data-line="previous" d={linePath(previous, axis, picked.max)} />}
              <path data-line="waiting" d={linePath(picked.waiting, axis, picked.max)} />
            </>
          ) : (
            <>
              <LimitLines picked={picked} axis={axis} previous={previous} />
              <path data-line="incoming" d={linePath(picked.incoming, axis, picked.max)} />
            </>
          )}
        </Lane>
      </div>
      {/* 못 따라간 동안의 면에 묻히지 않게 선들 위에 그린다. 지금·포인터 이름표는 더 뒤에 그려져 글자가 겹치면 그것이 위다 */}
      <div className="graph-rows">
        {nodeUps.map(({ at, label, side }, index) => (
          <span key={index} className="graph-node-up" data-side={side} style={{ left: percent(axisRatio(axis, at)) }}>
            {label}
          </span>
        ))}
      </div>
    </>
  )
})

// 처리 한도와 못 따라간 동안의 면. 면의 빨간 테두리가 한도 선 위에 와서 그동안의 한도가 빨갛게 보인다.
// 앞 시험의 점선은 면에 가리지 않게 그 위에 그리고, 두 시험의 한도가 겹치는 동안에도 빨간 테두리가 끊기지 않게 테두리를 한 번 더 긋는다
function LimitLines({ picked, axis, previous }: { picked: Extract<PickedLines, { kind: 'load' }> } & Pick<ElementData, 'axis' | 'previous'>) {
  const { max, incoming, limit } = picked
  const behind = picked.behind.map((span) => ({ key: span.from, path: behindPath(incoming, limit, span, axis, max) }))
  return (
    <>
      <path data-line="limit" d={stepPath(limit, axis, max)} />
      {behind.map(({ key, path }) => (
        <path key={key} data-line="behind" d={path} />
      ))}
      {previous && (
        <>
          <path data-line="previous" d={stepPath(previous, axis, max)} />
          {behind.map(({ key, path }) => (
            <path key={key} data-line="behind-edge" d={path} />
          ))}
        </>
      )}
    </>
  )
}
