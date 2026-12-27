// SPEC-015 바꾼 흔적: 앱에서 무엇을 고치면 흔적이 뜨고 무엇을 고치면 뜨지 않는가.
// 견주는 규칙은 src/display/trace.test.ts, 6초와 묶음은 src/canvas/traceStore.test.ts, 실제 자리와 끌어 끼우기는 e2e/trace.spec.ts
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { App } from './App'
import type { Architecture } from './sim/architecture'
import { exampleById, type ExampleId } from './sim/examples'
import { BASELINE_BEFORE_FRAMES } from './test/examplesBeforeFrames'
import { openTraffic } from './test/frame'
import { manualFrames, manualPageHide, manualScreenWidth, manualTimer, manualVisibility } from './test/frames'
import { memoryStorage } from './test/storage'
import { documentFromExample } from './workspace/document'

const TO_DB = '호출: API 서버에서 DB까지'

// "API 서버 + DB"를 초당 200 그대로 2초 돌린다. DB 는 50% 를 쓴다
function renderApp(opened: ExampleId | Architecture = 'apiDb') {
  const frames = manualFrames()
  const timer = manualTimer()
  const { container } = render(
    <App
      initialDocument={typeof opened === 'string' ? documentFromExample(exampleById(opened)) : { name: '내 것', architecture: opened, modified: false }}
      frames={frames}
      visibility={manualVisibility()}
      screenWidth={manualScreenWidth(true)}
      storage={memoryStorage()}
      timer={timer}
      pageHide={manualPageHide()}
      mac
    />,
  )
  act(() => {
    frames.advance(0)
    for (let quarter = 0; quarter < 8; quarter += 1) frames.advance(250)
  })
  // 점선 테두리는 역할도 글자도 없는 그림이라 클래스로 본다(PLAYBOOK "요소 찾기"의 예외)
  const outlines = () => container.querySelectorAll('.connection-trace').length
  return { timer, outlines }
}

const canvas = () => within(screen.getByRole('region', { name: '캔버스' }))
const labels = () => canvas().queryAllByRole('img', { name: / → / }).map((label) => label.getAttribute('aria-label'))
const ticks = () => canvas().queryAllByRole('img', { name: /^바꾸기 전/ }).map((tick) => tick.getAttribute('aria-label'))
const block = (name: string) => canvas().getByRole('group', { name: new RegExp(`^${name},`) })
const press = (code: string, key: string, more = {}) => fireEvent.keyDown(document.activeElement ?? document.body, { code, key, ...more })

function pickConnection(name: string): void {
  fireEvent.click(canvas().getByRole('img', { name }))
}

function insertCache(): void {
  pickConnection(TO_DB)
  press('Digit5', '5')
}

describe('SPEC-015 바꾼 흔적 — 앱', () => {
  it('AC-19 · AC-21 · AC-22 캐시를 끼우면 DB 로 가는 길에 전의 것이, DB 의 막대에 전의 자리가 남고 6초 뒤에 사라진다', () => {
    const { timer, outlines } = renderApp()
    expect(labels()).toEqual([])

    insertCache()

    expect(labels()).toEqual(['초당 200 → 60'])
    // 보이는 것은 두 줄이고 글자 덩어리는 하나다
    expect(canvas().getByRole('img', { name: '초당 200 → 60' }).textContent).toBe('초당 200\n→ 60')
    expect(outlines()).toBe(1)
    expect(within(block('DB')).getByRole('img', { name: '바꾸기 전 50%' })).toBeInTheDocument()
    expect(ticks()).toHaveLength(1)

    act(() => timer.advance(5999))
    expect(outlines()).toBe(1)
    act(() => timer.advance(1))
    expect([...labels(), ...ticks()]).toEqual([])
    expect(outlines()).toBe(0)
  })

  it('AC-23 되돌리면 되돌리기 전의 값이 뜬다', () => {
    const { outlines } = renderApp()
    insertCache()

    press('KeyZ', 'z', { metaKey: true })

    expect(labels()).toEqual(['초당 60 → 200'])
    expect(ticks()).toEqual(['바꾸기 전 15%'])
    expect(outlines()).toBe(1)
  })

  it('AC-20 연결을 지우면 이름표 없이 전의 자리에 테두리만 남는다', () => {
    const { outlines } = renderApp()
    pickConnection(TO_DB)

    press('Delete', 'Delete')

    expect(canvas().queryByRole('img', { name: TO_DB })).toBeNull()
    expect(labels()).toEqual([])
    expect(outlines()).toBe(1)
  })

  it('흔적이 떠 있는 연결을 지우면 없어진 연결의 흔적으로 바뀐다', () => {
    const { outlines } = renderApp()
    insertCache()
    pickConnection('호출: ElastiCache에서 DB까지')

    press('Delete', 'Delete')

    expect(labels()).toEqual([])
    expect(outlines()).toBe(1)
  })

  it('AC-25 캐시의 적중률을 바꾸면 DB 로 가는 길에 흔적이 뜬다', () => {
    renderApp('cachedApi')
    fireEvent.click(block('캐시'))
    const field = within(screen.getByRole('region', { name: '고른 것' })).getByRole('textbox', { name: /적중률/ })

    fireEvent.change(field, { target: { value: '20' } })
    fireEvent.keyDown(field, { key: 'Enter' })

    expect(labels()).toHaveLength(1)
    expect(labels()[0]).toMatch(/^초당 [\d,]+ → [\d,]+$/)
  })

  it('AC-24 트래픽의 양과 모양 · 시험 길이 · 옮기기 · 이름 바꾸기 · "처음부터"는 흔적을 남기지 않는다', () => {
    const { outlines } = renderApp()
    const none = (what: string) => expect([outlines(), ...labels(), ...ticks()], what).toEqual([0])

    const amount = screen.getAllByRole('slider', { name: /사용자/ })[0]
    fireEvent.change(amount, { target: { value: '400' } })
    fireEvent.pointerUp(amount)
    fireEvent.blur(amount)
    none('트래픽 슬라이더')

    const traffic = within(openTraffic())
    fireEvent.change(traffic.getByRole('combobox', { name: /모양/ }), { target: { value: 'spike' } })
    none('모양')
    fireEvent.change(traffic.getByRole('combobox', { name: /길이/ }), { target: { value: '600' } })
    none('시험 길이')
    press('Escape', 'Escape')

    fireEvent.click(block('DB'))
    block('DB').focus()
    press('ArrowRight', 'ArrowRight')
    fireEvent.blur(block('DB'))
    none('옮기기')

    const name = within(screen.getByRole('region', { name: '고른 것' })).getByRole('textbox', { name: '이름' })
    fireEvent.change(name, { target: { value: '디비' } })
    fireEvent.keyDown(name, { key: 'Enter' })
    expect(block('디비')).toBeInTheDocument()
    none('이름 바꾸기')

    fireEvent.click(screen.getByRole('button', { name: /^처음부터/ }))
    none('처음부터')
  })

  it('AC-24 "정리"(SPEC-016)는 옮기기라 흔적을 남기지 않고, 떠 있던 흔적은 그대로 둔다', () => {
    const { outlines } = renderApp(BASELINE_BEFORE_FRAMES)
    const undo = screen.getByRole('button', { name: '되돌리기' })
    const tidy = screen.getAllByRole('button', { name: '정리' })[0]
    fireEvent.click(tidy)
    expect(undo).toBeEnabled() // 자리가 바뀌었다
    expect([outlines(), ...labels(), ...ticks()]).toEqual([0])
    fireEvent.click(undo)
    expect([outlines(), ...labels(), ...ticks()]).toEqual([0])

    pickConnection('호출: 사용자에서 ALB까지')
    press('Delete', 'Delete')
    const shown = [outlines(), ...labels(), ...ticks()]
    expect(shown[0]).toBeGreaterThan(1)
    fireEvent.click(tidy)
    expect([outlines(), ...labels(), ...ticks()]).toEqual(shown)
  })

  it('AC-22 클러스터 안에서 바꾼 것도 6초를 세고, 안쪽 화면에는 흔적이 없다', () => {
    const { outlines, timer } = renderApp()
    const cluster = canvas().getByRole('button', { name: '클러스터 안으로 들어가기' })
    insertCache()
    expect(outlines()).toBe(1)
    fireEvent.click(cluster)
    expect(document.querySelectorAll('.inside-stage .connection-trace, .inside-stage .trace-label, .inside-stage .gauge-before')).toHaveLength(0)
    act(() => timer.advance(5000))
    press('KeyE', 'e')
    expect(outlines()).toBe(1)
    act(() => timer.advance(1000))
    expect(outlines()).toBe(0)
  })

  it('끼울 수 없다는 알림은 다음에 끼우면 사라진다', () => {
    renderApp()
    const refusal = 'API 서버와 DB 사이에 발생원은 끼울 수 없습니다'
    pickConnection(TO_DB)
    press('Digit1', '1')
    expect(screen.getByText(refusal)).toBeInTheDocument()

    press('Digit5', '5')

    expect(screen.queryByText(refusal)).toBeNull()
  })
})
