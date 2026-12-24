import type { ReactNode, Ref } from 'react'
import './Floating.css'

// 그래프 판은 화면의 한 영역이고, 트래픽 판은 조작 조각 안에서 잠깐 펼치는 묶음이다(비용 내역과 같다)
const SHEETS = {
  graph: { name: '그래프', role: 'region' },
  traffic: { name: '트래픽', role: 'group' },
} as const

type SheetProps = {
  place: keyof typeof SHEETS // graph 는 뜬 화면 틀에서 조작 조각 뒤에, traffic 은 조작 조각 안에 둔다
  id?: string // 여는 단추의 aria-controls 가 가리킨다
  ref?: Ref<HTMLDivElement> // 열 때 포커스를 줄 곳(트래픽 판)
  children: ReactNode
}

// 조작 조각 바로 위에 뜨는 판(SPEC-014). 펼친 동안만 그린다. 여닫는 것은 여는 단추(aria-expanded) 쪽의 일이다
export function Sheet({ place, id, ref, children }: SheetProps) {
  const { name, role } = SHEETS[place]
  return (
    // 트래픽 판은 포커스를 받는다(Tab 의 차례에는 들지 않는다): 열 때와 빈 곳을 눌렀을 때에도 그 안의 Esc 로 닫히게
    <div ref={ref} id={id} tabIndex={place === 'traffic' ? -1 : undefined} className="sheet" data-place={place} role={role} aria-label={name}>
      {children}
    </div>
  )
}
