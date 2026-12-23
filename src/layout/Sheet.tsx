import type { ReactNode } from 'react'
import './Floating.css'

// 그래프 판은 화면의 한 영역이고, 트래픽 판은 조작 조각 안에서 잠깐 펼치는 묶음이다(비용 내역과 같다)
const SHEETS = {
  graph: { name: '그래프', role: 'region' },
  traffic: { name: '트래픽', role: 'group' },
} as const

type SheetProps = {
  place: keyof typeof SHEETS // graph 는 뜬 화면 틀에서 조작 조각 뒤에, traffic 은 조작 조각 안에 둔다
  id?: string // 여는 단추의 aria-controls 가 가리킨다
  children: ReactNode
}

// 조작 조각 바로 위에 뜨는 판(SPEC-014). 펼친 동안만 그린다. 여닫는 것은 여는 단추(aria-expanded) 쪽의 일이다
export function Sheet({ place, id, children }: SheetProps) {
  const { name, role } = SHEETS[place]
  return (
    <div id={id} className="sheet" data-place={place} role={role} aria-label={name}>
      {children}
    </div>
  )
}
