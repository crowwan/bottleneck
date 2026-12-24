// 화면 틀(SPEC-014)에서 부품을 찾는 도우미. 여러 앱 테스트가 같이 쓴다
import { fireEvent, screen, within } from '@testing-library/react'

// 알림 한 줄의 영역. 넓은 화면은 조작 조각 위에 있고 좁은 화면은 캔버스 안에 있다
export function noticeRegion(): HTMLElement {
  const inCanvas = within(screen.getByRole('region', { name: '캔버스' })).queryByRole('status')
  return inCanvas ?? within(screen.getByRole('contentinfo')).getByRole('status')
}

// 접힌 채 시작하는 그래프 띠를 펼친다
export function openGraph(): void {
  fireEvent.click(within(screen.getByRole('region', { name: '그래프' })).getByRole('button', { name: '그래프', expanded: false }))
}

// 카드의 접힌 묶음을 펼친다. 이미 펼쳐져 있으면(펼침은 다른 것을 골라도 이어진다) 그대로 둔다
export function openGroup(title: string): void {
  const head = within(screen.getByRole('region', { name: '고른 것' })).getByRole('button', { name: title })
  if (head.getAttribute('aria-expanded') === 'false') fireEvent.click(head)
}

// 고른 것이 없으면 카드가 없다
export function queryCard(): HTMLElement | null {
  return screen.queryByRole('region', { name: '고른 것' })
}
