// SPEC-018 "리전을 복제하기" · "리전을 고르고 고치기" · "사용자의 위치"(#361): 앱에서 복제하고 고르고 고친다.
// 명령은 src/edit/region-commands.test.ts, 실제 배치 · 키보드의 차례 · 화면 맞추기는 e2e/region-edit.spec.ts
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { App } from './App'
import { applyCommand } from './edit/commands'
import type { Architecture } from './sim/architecture'
import { exampleById } from './sim/examples'
import { twoRegions } from './test/architectures'
import { queryCard } from './test/frame'
import { manualFrames, manualPageHide, manualScreenWidth, manualTimer, manualVisibility } from './test/frames'
import { memoryStorage } from './test/storage'
import { documentFromExample } from './workspace/document'

const ONE = exampleById('autoscaleApi').architecture

function threeRegions(): Architecture {
  const result = applyCommand(twoRegions(), { type: 'copyRegion', region: 'r0', code: 'eu-central-1' }, 100)
  if (!result.ok) throw new Error(result.reason)
  return result.architecture
}

function renderApp(architecture: Architecture = ONE, wide = true) {
  const frames = manualFrames()
  const { container } = render(
    <App
      initialDocument={{ ...documentFromExample(exampleById('autoscaleApi')), architecture }}
      frames={frames}
      visibility={manualVisibility()}
      screenWidth={manualScreenWidth(wide)}
      storage={memoryStorage()}
      timer={manualTimer()}
      pageHide={manualPageHide()}
      mac
    />,
  )
  act(() => frames.advance(0))
  return { container, frames }
}

const canvas = () => within(screen.getByRole('region', { name: '캔버스' }))
const card = () => within(screen.getByRole('region', { name: '고른 것' }))
const label = (text: string) => canvas().getByRole('button', { name: new RegExp(`^리전 ${text}(, 고름)?$`) })
const copyButton = (name: string) => canvas().getByRole('button', { name: `${name} 리전 복제` })
const menu = (title: string) => screen.queryByRole('group', { name: title })
const blocks = (name: string) => canvas().queryAllByRole('group', { name: new RegExp(`^${name},`) })
const undo = () => fireEvent.click(screen.getByRole('button', { name: '되돌리기' }))
const code = () => card().getByRole<HTMLSelectElement>('combobox', { name: '리전' })
const press = (key: string, keyCode = key) => fireEvent.keyDown(document.activeElement ?? document.body, { key, code: keyCode })

function copyFrom(name: string, title: string, to: string): void {
  fireEvent.click(copyButton(name))
  fireEvent.click(within(screen.getByRole('group', { name: title })).getByRole('button', { name: to }))
}

describe('SPEC-018 리전 복제 — 앱', () => {
  it('AC-7 이름표 곁의 단추를 누르면 메뉴의 머리에 복제할 리전이, 아래에 쓰지 않은 코드들이 있고 첫 줄이 포커스를 받는다', () => {
    renderApp()
    const button = copyButton('서울')
    expect(button).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(button)
    expect(button).toHaveAttribute('aria-expanded', 'true')
    const rows = within(screen.getByRole('group', { name: '서울을 복제' })).getAllByRole('button')
    expect(rows.map((row) => row.textContent)).toEqual(['ap-northeast-1 · 도쿄', 'us-east-1 · 버지니아', 'eu-central-1 · 프랑크푸르트'])
    expect(rows[0]).toHaveFocus()
  })

  it('AC-7 AC-8 코드를 고르면 새 리전이 생기고 포커스가 그 이름표로 간다. 되돌리기 한 번에 돌아간다', () => {
    renderApp()
    copyFrom('서울', '서울을 복제', 'us-east-1 · 버지니아')
    expect(menu('서울을 복제')).toBeNull()
    expect(label('ap-northeast-2 · 서울')).toBeInTheDocument()
    expect(label('us-east-1 · 버지니아')).toHaveFocus()
    expect(screen.queryByRole('tooltip')).toBeNull()
    expect(blocks('API 서버')).toHaveLength(2)
    expect(blocks('사용자')).toHaveLength(1)

    undo()
    expect(label('ap-northeast-2')).toBeInTheDocument()
    expect(blocks('API 서버')).toHaveLength(1)
  })

  it('메뉴는 Esc 로 닫혀 포커스가 단추로 돌아가고, 고른 것은 그대로다. 밖을 누르거나 휠을 돌려도 닫힌다', () => {
    renderApp()
    fireEvent.click(blocks('API 서버')[0])
    fireEvent.click(copyButton('서울'))
    press('Delete')
    expect(blocks('API 서버')).toHaveLength(1)
    press('Escape')
    expect(menu('서울을 복제')).toBeNull()
    expect(copyButton('서울')).toHaveFocus()
    expect(queryCard()).not.toBeNull()

    for (const leave of [() => fireEvent.pointerDown(document.body), () => fireEvent.wheel(document.body)]) {
      fireEvent.click(copyButton('서울'))
      expect(menu('서울을 복제')).not.toBeNull()
      leave()
      expect(menu('서울을 복제')).toBeNull()
    }
  })

  it('메뉴 안은 화살표로 옮겨 다닌다', () => {
    renderApp()
    fireEvent.click(copyButton('서울'))
    press('ArrowDown')
    expect(screen.getByRole('button', { name: 'us-east-1 · 버지니아' })).toHaveFocus()
    press('ArrowUp')
    press('ArrowUp')
    expect(screen.getByRole('button', { name: 'ap-northeast-1 · 도쿄' })).toHaveFocus()
  })

  it('AC-8 리전이 셋이면 이름표 곁과 카드의 단추가 모두 꺼져 있고, 올리거나 포커스를 주면 까닭이 뜬다', () => {
    renderApp(threeRegions())
    fireEvent.click(label('eu-central-1 · 프랑크푸르트'))
    for (const button of [copyButton('서울'), card().getByRole('button', { name: '리전 복제' })]) {
      expect(button).toHaveAttribute('aria-disabled', 'true')
      fireEvent.click(button)
      expect(screen.queryByRole('group', { name: /복제$/ })).toBeNull()
      fireEvent.pointerMove(button, { clientX: 5, clientY: 5 })
      expect(screen.getByRole('tooltip')).toHaveTextContent('리전은 셋까지 둡니다')
      fireEvent.pointerLeave(button)
      act(() => button.focus())
      expect(button).toHaveAccessibleDescription('리전은 셋까지 둡니다')
      act(() => button.blur())
    }
  })

  it('켜진 단추에 올리면 "리전 복제"가 뜬다', () => {
    renderApp()
    fireEvent.pointerMove(copyButton('서울'), { clientX: 5, clientY: 5 })
    expect(screen.getByRole('tooltip')).toHaveTextContent('리전 복제')
  })

  it('좁은 화면에는 복제 단추가 없고 이름표를 눌러도 골라지지 않는다', () => {
    renderApp(ONE, false)
    expect(canvas().queryByRole('button', { name: /리전 복제$/ })).toBeNull()
    fireEvent.click(label('ap-northeast-2'))
    expect(queryCard()).toBeNull()
  })
})

describe('SPEC-018 리전을 고르고 고치기 — 앱', () => {
  it('AC-9 이름표를 누르면(키보드로도) 리전이 골라지고 카드에 이름 · 코드 · 든 것이 있다', () => {
    const { container } = renderApp(twoRegions())
    fireEvent.click(label('us-east-1 · 버지니아'))
    expect(label('us-east-1 · 버지니아')).toHaveAccessibleName(/, 고름$/)
    expect(label('ap-northeast-2 · 서울')).not.toHaveAccessibleName(/고름/)
    // 틀은 역할이 없는 그림이라 속성으로 본다
    expect(container.querySelectorAll('.diagram-frame[data-selected]')).toHaveLength(1)
    expect(card().getByRole('heading', { name: '버지니아' })).toBeInTheDocument()
    expect(code()).toHaveValue('us-east-1')
    expect(card().getByText('3개')).toBeInTheDocument()
    expect(card().getByText(/^시간당 \$\d/)).toBeInTheDocument()
    expect(card().getByRole('button', { name: '알아보기' })).toBeInTheDocument()
  })

  it('AC-9 코드를 바꾸면 이름표 · 영역 이름 · 지연이 바뀌고, 쓰고 있는 코드는 고를 수 없다', () => {
    renderApp(twoRegions())
    fireEvent.click(label('us-east-1 · 버지니아'))
    const options = within(code()).getAllByRole<HTMLOptionElement>('option')
    expect(options.map(({ value, disabled }) => [value, disabled])).toEqual([['ap-northeast-2', true], ['ap-northeast-1', false], ['us-east-1', false], ['eu-central-1', false]])

    fireEvent.change(code(), { target: { value: 'ap-northeast-1' } })
    expect(label('ap-northeast-1 · 도쿄')).toBeInTheDocument()
    expect(card().getByRole('heading', { name: '도쿄' })).toBeInTheDocument()
    expect(canvas().getByRole('button', { name: '가용 영역 1a · 1c · 1d' })).toBeInTheDocument()
    const crossing = canvas().getAllByRole('img', { name: /^호출: API 서버에서 DB까지/ })
    fireEvent.click(crossing[crossing.length - 1])
    expect(card().getByText('리전 사이 34ms')).toBeInTheDocument()

    undo()
    expect(label('us-east-1 · 버지니아')).toBeInTheDocument()
  })

  it('AC-9 리전이 하나인 문서도 코드를 바꿀 수 있고 이름표에는 코드만 있다', () => {
    renderApp()
    fireEvent.click(label('ap-northeast-2'))
    fireEvent.change(code(), { target: { value: 'us-east-1' } })
    expect(label('us-east-1')).toBeInTheDocument()
    expect(canvas().getByRole('button', { name: '가용 영역 1a · 1b · 1c' })).toBeInTheDocument()
  })

  it('AC-7 카드의 "리전 복제"도 같은 메뉴를 연다', () => {
    renderApp(twoRegions())
    fireEvent.click(label('us-east-1 · 버지니아'))
    fireEvent.click(card().getByRole('button', { name: '리전 복제' }))
    fireEvent.click(within(screen.getByRole('group', { name: '버지니아를 복제' })).getByRole('button', { name: 'eu-central-1 · 프랑크푸르트' }))
    expect(label('eu-central-1 · 프랑크푸르트')).toHaveFocus()
    expect(blocks('API 서버')).toHaveLength(3)
  })

  it('AC-10 "리전 지우기"는 그 리전의 것을 모두 지우고 포커스를 캔버스로 보낸다. 되돌리기 한 번에 돌아가고, 리전이 하나면 없다', () => {
    renderApp(twoRegions())
    fireEvent.click(label('us-east-1 · 버지니아'))
    fireEvent.click(card().getByRole('button', { name: '리전 지우기' }))
    expect(queryCard()).toBeNull()
    expect(screen.getByRole('region', { name: '캔버스' })).toHaveFocus()
    expect(blocks('API 서버')).toHaveLength(1)
    fireEvent.click(label('ap-northeast-2'))
    expect(card().queryByRole('button', { name: '리전 지우기' })).toBeNull()

    undo()
    expect(blocks('API 서버')).toHaveLength(2)
    expect(card().getByRole('button', { name: '리전 지우기' })).toBeInTheDocument()
  })

  it.each([
    ['숫자 키', () => press('6', 'Digit6')],
    ['놓기 줄', () => fireEvent.click(within(screen.getByRole('group', { name: '요소 놓기' })).getByRole('button', { name: 'DB' }))],
  ])('AC-12 리전을 고른 채 %s 로 놓으면 그 리전에 놓인다', (_, place) => {
    renderApp(twoRegions())
    const seoul = label('ap-northeast-2 · 서울')
    const virginia = label('us-east-1 · 버지니아')
    fireEvent.click(virginia)
    place()
    expect(card().getByRole('textbox', { name: '이름' })).toHaveValue('RDS 작게')
    fireEvent.click(virginia)
    expect(card().getByText('4개')).toBeInTheDocument()
    fireEvent.click(seoul)
    expect(card().getByText('3개')).toBeInTheDocument()
  })

  it.each([['Delete'], ['Backspace']])('리전을 고른 채 %s 를 눌러도 아무것도 지워지지 않고 고른 채다', (key) => {
    renderApp(twoRegions())
    fireEvent.click(label('us-east-1 · 버지니아'))
    press(key)
    expect(blocks('API 서버')).toHaveLength(2)
    expect(label('us-east-1 · 버지니아')).toHaveAccessibleName(/고름/)
  })

  it('Esc 로 풀리고 포커스는 이름표로 간다. 다른 틀의 이름표를 누르면 풀린다', () => {
    renderApp(twoRegions())
    fireEvent.click(label('us-east-1 · 버지니아'))
    act(() => code().focus())
    press('Escape')
    expect(queryCard()).toBeNull()
    expect(label('us-east-1 · 버지니아')).toHaveFocus()

    fireEvent.click(label('us-east-1 · 버지니아'))
    fireEvent.click(canvas().getAllByRole('button', { name: 'VPC' })[0], { detail: 1 })
    expect(queryCard()).toBeNull()
  })

  it('복제하자마자 ⌘Z 를 누르면 이름표에 있던 포커스가 사라지지 않고 캔버스로 간다', () => {
    renderApp()
    copyFrom('서울', '서울을 복제', 'us-east-1 · 버지니아')
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'z', code: 'KeyZ', metaKey: true })
    expect(blocks('API 서버')).toHaveLength(1)
    expect(screen.getByRole('region', { name: '캔버스' })).toHaveFocus()
  })

  it('AC-11 고른 리전이 되돌리기로 사라지면 고른 것도 풀린다', () => {
    renderApp()
    copyFrom('서울', '서울을 복제', 'us-east-1 · 버지니아')
    fireEvent.click(label('us-east-1 · 버지니아'))
    undo()
    expect(queryCard()).toBeNull()
  })
})

describe('SPEC-018 사용자의 위치 — 앱', () => {
  const place = () => card().getByRole<HTMLSelectElement>('combobox', { name: '위치' })

  it('카드에서 위치를 고르고, 블록에 올리면 뜨는 정보에 보인다. 블록 안의 글자는 그대로다', () => {
    renderApp()
    fireEvent.click(blocks('사용자')[0])
    expect(within(place()).getAllByRole('option').map(({ textContent }) => textContent)).toEqual(['한국', '일본', '미국 동부', '유럽 중부'])
    expect(place()).toHaveValue('korea')
    const before = blocks('사용자')[0].textContent
    fireEvent.change(place(), { target: { value: 'usEast' } })
    expect(blocks('사용자')[0].textContent).toBe(before)

    fireEvent.pointerMove(blocks('사용자')[0], { clientX: 5, clientY: 5 })
    const tip = within(screen.getByRole('tooltip'))
    expect(tip.getByText('위치')).toBeInTheDocument()
    expect(tip.getByText('미국 동부')).toBeInTheDocument()
    undo()
    expect(place()).toHaveValue('korea')
  })
})
