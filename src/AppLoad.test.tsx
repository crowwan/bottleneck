// SPEC-005 부하 테스트(#115): 앱의 조작 줄(넓은 화면은 트래픽 판, SPEC-014)에서 모양·시험 길이를 고르는 것과, 시험이 끝난 뒤의 단추·알림·다른 것 열기.
// 고리 자체의 규칙(끝·처음부터)은 src/loop/simLoop.test.ts, 실제 새로 고침·배치·포커스 링은 e2e/load-test.spec.ts 가 본다
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { App } from './App'
import type { Architecture, LoadShape } from './sim/architecture'
import { BASELINE_ARCHITECTURE } from './sim/baseline'
import { exampleById } from './sim/examples'
import { serializeArchitecture } from './sim/format'
import { createElement } from './sim/products'
import { manualFrames, manualPageHide, manualScreenWidth, manualTimer, manualVisibility, type ManualFrames } from './test/frames'
import { noticeRegion, openTraffic } from './test/frame'
import { memoryStorage } from './test/storage'
import { documentFromExample } from './workspace/document'

const FINISHED = '끝 값으로 이어 가기'

// 기준 예시(초당 500)에서 모양과 길이만 바꾼 것
function baselineWith(shape: LoadShape, duration = 300): Architecture {
  return {
    ...BASELINE_ARCHITECTURE,
    duration,
    elements: BASELINE_ARCHITECTURE.elements.map((element) =>
      element.kind === 'source' ? { ...element, settings: { ...element.settings, shape } } : element,
    ),
  }
}

function renderApp({ architecture, wide = true }: { architecture?: Architecture; wide?: boolean } = {}): ManualFrames {
  const frames = manualFrames()
  render(
    <App
      initialDocument={architecture && { ...documentFromExample(exampleById('asyncQueue')), architecture }}
      frames={frames}
      visibility={manualVisibility()}
      screenWidth={manualScreenWidth(wide)}
      storage={memoryStorage()}
      timer={manualTimer()}
      pageHide={manualPageHide()}
    />,
  )
  act(() => frames.advance(0))
  return frames
}

// 16배로 계산의 시각 seconds 초(0.6 의 배수로 올림)가 지나게 한다. 한 프레임 37.5ms = 12걸음(상한)
function runFor(frames: ManualFrames, seconds: number): void {
  fireEvent.click(screen.getByRole('radio', { name: '16배' }))
  act(() => {
    // 처음 한 번은 시각만 잡는 프레임일 수 있다(멈췄다 도는 때)
    frames.advance(0)
    for (let frame = 0; frame < Math.ceil(seconds / 0.6); frame += 1) frames.advance(37.5)
  })
}

// 모양과 시험 길이가 있는 곳: 넓은 화면은 트래픽 판(닫혀 있으면 연다, SPEC-014), 좁은 화면은 조작 줄
function loadTestArea(): HTMLElement {
  return screen.queryByRole('region', { name: '조작' }) === null ? screen.getByRole('contentinfo') : openTraffic()
}

function shapeBox(name = '사용자'): HTMLElement {
  return within(loadTestArea()).getByRole('combobox', { name: `${name} 모양` })
}

function lengthBox(): HTMLElement {
  return within(loadTestArea()).getByRole('combobox', { name: '시험 길이' })
}

function choose(box: HTMLElement, label: string): void {
  const option = within(box).getByRole<HTMLOptionElement>('option', { name: label })
  fireEvent.change(box, { target: { value: option.value } })
}

function button(name: string): HTMLElement {
  return screen.getByRole('button', { name })
}

function elapsed(): string {
  return screen.getByRole('timer', { name: '지난 시간' }).textContent ?? ''
}

function noticeText(): string {
  return noticeRegion().textContent ?? ''
}

function sourceBlock(): HTMLElement {
  return screen.getByRole('group', { name: /^사용자,/ })
}

// 위 줄에서 버전 단추 다음이 이름 단추다
function openMenu(): HTMLElement {
  fireEvent.click(within(screen.getByRole('banner')).getAllByRole('button')[1])
  return screen.getByRole('group', { name: '이름 메뉴' })
}

function openFromMenu(name: string): void {
  fireEvent.click(within(openMenu()).getByRole('button', { name }))
}

describe('SPEC-005 부하 테스트 — 조작 줄에서 모양 고르기', () => {
  it('AC-7 발생원마다 이름이 든 모양 칸이 있고 일정·서서히·갑자기·계단·몰아서 가운데 고른다', () => {
    const second = createElement('user', { id: 'second', name: '배치', x: 0, y: 600 })
    renderApp({ architecture: { ...BASELINE_ARCHITECTURE, elements: [...BASELINE_ARCHITECTURE.elements, second] } })

    expect(within(shapeBox()).getAllByRole('option').map((option) => option.textContent)).toEqual(['일정', '서서히', '갑자기', '계단', '몰아서'])
    expect(shapeBox()).toHaveDisplayValue('일정')

    choose(shapeBox('배치'), '계단')
    expect(shapeBox('배치')).toHaveDisplayValue('계단')
    expect(shapeBox()).toHaveDisplayValue('일정')
  })

  it('AC-9 도는 중에 모양을 바꾸면 지난 시간이 이어지고, 발생원 블록이 새 모양의 그 시각 값이 된다', () => {
    const frames = renderApp()
    runFor(frames, 30)
    expect(elapsed()).toContain('0:30')
    expect(sourceBlock()).toHaveAccessibleName('사용자, 괜찮음, 초당 500')

    choose(shapeBox(), '갑자기')
    expect(elapsed()).toContain('0:30')
    runFor(frames, 0.6)
    // 바닥은 꼭대기의 25%
    expect(sourceBlock()).toHaveAccessibleName('사용자, 괜찮음, 초당 125')
    expect(elapsed()).toContain('0:30')
    expect(within(loadTestArea()).getByRole('slider', { name: '사용자 트래픽' })).toHaveValue('500')
  })

  it('AC-11 시각이 시험 길이를 지난 뒤에 모양을 바꾸면 0:00 에서 다시 돈다', () => {
    const frames = renderApp()
    runFor(frames, 312)
    expect(elapsed()).toContain('5:12')

    choose(shapeBox(), '서서히')
    expect(elapsed()).toContain('0:00')
    expect(button('멈춤')).toBeInTheDocument()
    runFor(frames, 6)
    expect(elapsed()).toContain('0:06')
  })

  it('꼭대기를 바꿔도 고른 모양은 그대로다', () => {
    renderApp({ architecture: baselineWith('step') })
    fireEvent.change(screen.getByRole('slider', { name: '사용자 트래픽' }), { target: { value: '900' } })
    expect(shapeBox()).toHaveDisplayValue('계단')
  })
})

describe('SPEC-005 부하 테스트 — 시험 길이 고르기', () => {
  it('AC-8 시험 길이 칸이 하나 있고 처음 값은 5분이다', () => {
    renderApp()
    expect(lengthBox()).toHaveDisplayValue('5분')
    expect(screen.getAllByRole('combobox', { name: '시험 길이' })).toHaveLength(1)
    expect(within(lengthBox()).getAllByRole('option').map((option) => option.textContent)).toEqual(['5분', '10분'])
  })

  it.each([
    ['도는 중이면 돌고', false, '멈춤'],
    ['멈춘 채면 멈춘 채고', true, '이어 가기'],
  ])('AC-10 길이를 바꾸면 지난 시간이 0:00 이 되고, %s 빠르기는 그대로다', (_case, paused, label) => {
    const frames = renderApp()
    runFor(frames, 30)
    if (paused) fireEvent.click(button('멈춤'))

    choose(lengthBox(), '10분')
    expect(elapsed()).toContain('0:00')
    expect(button(label)).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: '16배' })).toBeChecked()
    runFor(frames, 6)
    expect(elapsed()).toContain(paused ? '0:00' : '0:06')
  })
})

describe('SPEC-005 부하 테스트 — 모양·길이의 되돌리기와 좁은 화면', () => {
  it('AC-12 모양과 길이가 각각 되돌리기 한 단계이고, 되돌리면 칸의 값도 돌아온다', () => {
    renderApp()
    choose(shapeBox(), '서서히')
    choose(shapeBox(), '갑자기')
    choose(lengthBox(), '10분')

    fireEvent.click(button('되돌리기'))
    expect(lengthBox()).toHaveDisplayValue('5분')
    expect(shapeBox()).toHaveDisplayValue('갑자기')
    // 모양을 잇달아 바꿔도 하나씩 되돌아간다
    fireEvent.click(button('되돌리기'))
    expect(shapeBox()).toHaveDisplayValue('서서히')
    fireEvent.click(button('되돌리기'))
    expect(shapeBox()).toHaveDisplayValue('일정')
    expect(button('되돌리기')).toBeDisabled()

    for (let count = 0; count < 3; count += 1) fireEvent.click(button('다시 하기'))
    expect(shapeBox()).toHaveDisplayValue('갑자기')
    expect(lengthBox()).toHaveDisplayValue('10분')
  })

  it('AC-13 좁은 화면(보기만)에서도 모양과 길이를 고를 수 있다', () => {
    const frames = renderApp({ wide: false })
    choose(shapeBox(), '계단')
    choose(lengthBox(), '10분')
    expect(shapeBox()).toHaveDisplayValue('계단')
    expect(lengthBox()).toHaveDisplayValue('10분')
    runFor(frames, 0.6)
    expect(sourceBlock()).toHaveAccessibleName('사용자, 괜찮음, 초당 125')
  })
})

describe('SPEC-005 부하 테스트 — 모양이 끝나면', () => {
  it.each([
    ['5분', 300, '5:00'],
    ['10분', 600, '10:00'],
  ])('AC-33 %s 시험이 끝나 멈추면 단추가 "끝 값으로 이어 가기"이고 알림이 뜬다', (label, duration, end) => {
    const frames = renderApp({ architecture: baselineWith('spike', duration) })
    runFor(frames, duration - 6)
    expect(button('멈춤')).toBeInTheDocument()
    expect(noticeText()).toBe('')

    runFor(frames, 12)
    expect(elapsed()).toContain(end)
    expect(button(FINISHED)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '멈춤' })).not.toBeInTheDocument()
    expect(noticeText()).toBe(`${label} 부하 테스트가 끝났습니다`)
  })

  it('AC-34 끝 값으로 이어 가기를 누르면 이어 돌고 단추가 "멈춤"이 된다. 그 뒤의 멈춤은 그냥 "이어 가기"다', () => {
    const frames = renderApp({ architecture: baselineWith('spike') })
    runFor(frames, 306)
    fireEvent.click(button(FINISHED))
    expect(button('멈춤')).toBeInTheDocument()

    runFor(frames, 12)
    expect(elapsed()).toContain('5:12')
    expect(sourceBlock()).toHaveAccessibleName(/초당 125$/)

    fireEvent.click(button('멈춤'))
    expect(button('이어 가기')).toBeInTheDocument()
  })

  it('AC-35 끝나서 멈춘 채 처음부터를 누르면 0:00 에서 바로 돌고, 다시 끝나면 또 알린다', () => {
    const frames = renderApp({ architecture: baselineWith('spike') })
    runFor(frames, 306)

    fireEvent.click(button('처음부터'))
    expect(elapsed()).toContain('0:00')
    expect(button('멈춤')).toBeInTheDocument()
    runFor(frames, 6)
    expect(elapsed()).toContain('0:06')

    runFor(frames, 306)
    expect(elapsed()).toContain('5:00')
    expect(button(FINISHED)).toBeInTheDocument()
    expect(noticeText()).toBe('5분 부하 테스트가 끝났습니다')
  })

  it('AC-35 그냥 멈춘 채 처음부터를 누르면 멈춘 채 0:00 이다', () => {
    const frames = renderApp({ architecture: baselineWith('spike') })
    runFor(frames, 30)
    fireEvent.click(button('멈춤'))

    fireEvent.click(button('처음부터'))
    runFor(frames, 6)
    expect(elapsed()).toContain('0:00')
    expect(button('이어 가기')).toBeInTheDocument()
  })

  it.each([
    ['모양을', () => choose(shapeBox(), '계단')],
    ['길이를', () => choose(lengthBox(), '10분')],
  ])('끝나서 멈춘 채 %s 바꾸면 멈춘 채 0:00 이고 단추는 "이어 가기"다', (_what, change) => {
    const frames = renderApp({ architecture: baselineWith('spike') })
    runFor(frames, 306)

    change()
    runFor(frames, 6)
    expect(elapsed()).toContain('0:00')
    expect(button('이어 가기')).toBeInTheDocument()
  })
})

describe('SPEC-005 부하 테스트 — 끝나서 멈춘 채 다른 것 열기', () => {
  // 고친 문서(방금 것으로 남는다)의 시험이 끝나 멈춘 데까지
  function finishEdited(): ManualFrames {
    const frames = renderApp()
    choose(shapeBox(), '갑자기')
    runFor(frames, 306)
    expect(button(FINISHED)).toBeInTheDocument()
    return frames
  }

  function expectRunningFromStart(frames: ManualFrames): void {
    expect(elapsed()).toContain('0:00')
    expect(button('멈춤')).toBeInTheDocument()
    runFor(frames, 6)
    expect(elapsed()).toContain('0:06')
  }

  it('예시를 열면 연 문서는 돈다', () => {
    const frames = finishEdited()
    openFromMenu('자동 확장하는 API')
    expectRunningFromStart(frames)
    expect(shapeBox()).toHaveDisplayValue('갑자기')
  })

  it('방금 것을 되살리면 되살린 문서는 돈다', () => {
    const frames = finishEdited()
    openFromMenu('자동 확장하는 API')
    runFor(frames, 306)
    expect(button(FINISHED)).toBeInTheDocument()

    openFromMenu('방금 것 되살리기')
    expectRunningFromStart(frames)
  })

  it('파일을 불러오면 연 문서는 돈다', async () => {
    const frames = finishEdited()
    const text = serializeArchitecture(baselineWith('step'), '불러온 것')
    fireEvent.click(within(openMenu()).getByRole('button', { name: '파일 불러오기' }))
    fireEvent.change(screen.getByLabelText('불러올 파일'), { target: { files: [new File([text], 'load.json', { type: 'application/json' })] } })
    await waitFor(() => expect(shapeBox()).toHaveDisplayValue('계단'))
    expectRunningFromStart(frames)
  })

  it('끝난 뒤 이어 가다 사람이 멈춘 채 열면 멈춘 채다', () => {
    const frames = finishEdited()
    fireEvent.click(button(FINISHED))
    runFor(frames, 6)
    fireEvent.click(button('멈춤'))

    openFromMenu('자동 확장하는 API')
    runFor(frames, 6)
    expect(elapsed()).toContain('0:00')
    expect(button('이어 가기')).toBeInTheDocument()
  })
})
