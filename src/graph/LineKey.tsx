import type { NamedLine } from './graphData'

// 선의 이름 앞에 붙는 견본: 면은 네모, 나머지는 가운데를 지나는 선. 색·굵기·점선은 그래프와 같은 CSS 규칙(data-line)
export function LineKey({ line }: { line: NamedLine }) {
  return (
    <svg className="graph-key" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path data-line={line} d={line === 'behind' ? 'M5 15H95V85H5Z' : 'M0 50H100'} />
    </svg>
  )
}
