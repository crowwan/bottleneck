// 화면 틀(SPEC-014)에서 부품을 찾는 도우미. 여러 앱 테스트가 같이 쓴다
import { fireEvent, screen, within } from '@testing-library/react'

// 알림 한 줄의 영역. 넓은 화면은 조작 조각 위에 있고 좁은 화면은 캔버스 안에 있다
export function noticeRegion(): HTMLElement {
  const inCanvas = within(screen.getByRole('region', { name: '캔버스' })).queryByRole('status')
  return inCanvas ?? within(screen.getByRole('contentinfo')).getByRole('status')
}

const GRAPH = /^(그래프|Graph)$/ // 언어를 바꾼 뒤에도 찾는다(SPEC-021)

// 그래프를 여닫는 단추: 넓은 화면은 조작 조각의 작은 그래프, 좁은 화면은 그래프 띠의 접는 단추
export function graphButton(): HTMLElement {
  return screen.getByRole('button', { name: GRAPH })
}

// 접힌 채 시작하는 그래프 판(좁은 화면은 그래프 띠)을 펼친다
export function openGraph(): void {
  fireEvent.click(screen.getByRole('button', { name: GRAPH, expanded: false }))
}

// 카드의 접힌 묶음을 펼친다. 이미 펼쳐져 있으면(펼침은 다른 것을 골라도 이어진다) 그대로 둔다
export function openGroup(title: string): void {
  const head = within(screen.getByRole('region', { name: '고른 것' })).getByRole('button', { name: title })
  if (head.getAttribute('aria-expanded') === 'false') fireEvent.click(head)
}

// 고른 것이 없으면 카드가 없다. 언어를 바꾸는 테스트도 쓴다(SPEC-021)
export function queryCard(): HTMLElement | null {
  return screen.queryByRole('region', { name: /^(고른 것|Selection)$/ })
}

// 트래픽 판(발생원마다의 트래픽 · 모양과 시험 길이). 닫혀 있으면 null
export function queryTraffic(): HTMLElement | null {
  return screen.queryByRole('group', { name: '트래픽' })
}

// 조작 조각의 "모양 · 길이"로 트래픽 판을 연다. 열려 있으면 그대로다
export function openTraffic(): HTMLElement {
  if (queryTraffic() === null) fireEvent.click(screen.getByRole('button', { name: '모양 · 길이' }))
  return screen.getByRole('group', { name: '트래픽' })
}
