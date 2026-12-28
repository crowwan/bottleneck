import { resourceLabel } from '../display/resourceText'
import './BarLegend.css'

// 노드 옆면의 막대 둘이 무엇인가(SPEC-017). 옆면과 같은 차례로 위가 CPU, 아래가 메모리다. 그림의 이름표(요약 문장)가 같은 것을 말해 읽히지 않는다
export function BarLegend() {
  return (
    <div className="bar-legend" aria-hidden="true">
      <span>{resourceLabel('cpu')}</span>
      <span>{resourceLabel('memory')}</span>
    </div>
  )
}
