import { useContext, useLayoutEffect, useRef } from 'react'
import { DotContext } from './DotContext'
import type { DotShape } from './dots'
import './ConnectionDots.css'

type ConnectionDotsProps = {
  id: string
  // 연결 선의 시작·끝(캔버스 좌표). 점은 이 선 위를 지난다
  x1: number
  y1: number
  x2: number
  y2: number
}

// 연결 선 하나의 흐르는 점. 무리(<g>)만 React 가 그리고, 그 안의 원은 점을 그리는 쪽(dotDriver)이 프레임마다 고친다.
// 연결 선 안에 있어 React Flow 의 viewport 와 같이 확대·밀기 된다. 장식이라 보조 기술에 읽히지 않는다
export function ConnectionDots({ id, x1, y1, x2, y2 }: ConnectionDotsProps) {
  const driver = useContext(DotContext)
  const group = useRef<SVGGElement>(null)

  useLayoutEffect(() => {
    if (!driver || !group.current) return
    return driver.attach(id, group.current, { x1, y1, x2, y2 })
  }, [driver, id, x1, y1, x2, y2])

  if (!driver) return null
  return <g ref={group} className="connection-dots" aria-hidden="true" />
}

// 멈춘 점 견본(디자인 카탈로그). 캔버스의 점과 같은 모양 규칙(ConnectionDots.css)을 쓴다
export function DotSample({ shape, hot, points }: { shape: DotShape; hot: boolean; points: ReadonlyArray<readonly [number, number]> }) {
  return (
    <g className="connection-dots" data-shape={shape} data-hot={String(hot)} aria-hidden="true">
      {points.map(([cx, cy]) => (
        <circle key={`${cx},${cy}`} cx={cx} cy={cy} />
      ))}
    </g>
  )
}
