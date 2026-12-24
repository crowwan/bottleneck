import type { CSSProperties } from 'react'
import type { ServicePlace } from '../frames/servicePlace'
import './ServiceLabel.css'

type ServiceLabelProps = {
  label: string
  place: ServicePlace
  // 선의 Deployment 쪽 끝(캔버스 좌표)
  x: number
  y: number
}

// 선의 Deployment 쪽 끝 곁의 이름표 "Service N/M"(SPEC-010). 연결의 일부라 포인터를 받지 않고 따로 고를 수 없다.
// 장식이다(aria-hidden): 같은 수가 Deployment 블록의 올리면 뜨는 정보(포커스로도 뜬다)에 있고, 떨어진 글자로 읽히면 어느 것의 수인지 알 수 없다
export function ServiceLabel({ label, place, x, y }: ServiceLabelProps) {
  const style: CSSProperties & Record<'--service-row', number> = { left: x, top: y, '--service-row': place.row }
  return (
    <span
      className="service-label"
      aria-hidden="true"
      data-side={place.side}
      data-x={place.x}
      data-y={place.y}
      data-crowded={place.crowded || undefined}
      style={style}
    >
      {label}
    </span>
  )
}
