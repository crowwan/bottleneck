// SPEC-016 정리와 맞는 자리(#328, #329): 앱에서 단추 · 알림 · 되돌리기. 자리의 규칙은 src/edit/tidy.test.ts · fit.test.ts, 끌기는 e2e/frame-placement.spec.ts
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { App } from './App'
import { misfitsOf } from './edit/fit'
import { RELEASE_NOTES } from './release/notes'
import { SEEN_VERSION_KEY } from './release/seen'
import type { Architecture } from './sim/architecture'
import { serializeArchitecture } from './sim/format'
import { BASELINE_BEFORE_FRAMES } from './test/examplesBeforeFrames'
import { BASELINE_ARCHITECTURE } from './sim/baseline'
import { manualFrames, manualPageHide, manualScreenWidth, manualTimer, manualVisibility } from './test/frames'
import { memoryStorage } from './test/storage'
import { SAVE_DELAY_MS } from './workspace/deferredSaver'
import { CURRENT_KEY, loadWorkspace, type KeyValueStorage } from './workspace/storage'

const saved = (architecture: Architecture, seen = RELEASE_NOTES[0].version) =>
  memoryStorage({ [CURRENT_KEY]: JSON.stringify({ modified: true, file: serializeArchitecture(architecture, '내 것') }), [SEEN_VERSION_KEY]: seen })

// 저장된 것으로 앱을 연다. 돌려주는 것은 지금 저장된 아키텍처를 읽는 함수
function open(storage: KeyValueStorage, wide = true): () => Architecture {
  const frames = manualFrames()
  const timer = manualTimer()
  render(<App frames={frames} visibility={manualVisibility()} screenWidth={manualScreenWidth(wide)} storage={storage} timer={timer} pageHide={manualPageHide()} />)
  act(() => frames.advance(0))
  return () => {
    act(() => timer.advance(SAVE_DELAY_MS))
    return loadWorkspace(storage).workspace.current.architecture
  }
}

const notice = () => screen.getAllByRole('status').find((each) => each.classList.contains('notice-text'))
const tidyButtons = () => screen.queryAllByRole('button', { name: '정리' })
const undoButton = () => screen.getByRole<HTMLButtonElement>('button', { name: '되돌리기' })
const placesOf = ({ elements }: Architecture) => elements.map(({ id, x, y }) => [id, x, y])
const block = (name: string) => within(screen.getByRole('region', { name: '캔버스' })).getByRole('group', { name: new RegExp(`^${name},`) })

describe('SPEC-016 정리 — 단추', () => {
  it('AC-16 · AC-18 "전체 보기" 옆의 "정리"를 누르면 구성도 모양이 되고, 되돌리기 한 번에 전의 자리로 간다', () => {
    const architecture = open(saved(BASELINE_BEFORE_FRAMES))
    const [button] = tidyButtons()
    expect(button.previousElementSibling).toHaveTextContent('전체 보기')
    fireEvent.click(button)
    expect(placesOf(architecture())).toEqual(placesOf(BASELINE_ARCHITECTURE))
    fireEvent.click(undoButton())
    expect(placesOf(architecture())).toEqual(placesOf(BASELINE_BEFORE_FRAMES))
    expect(undoButton()).toBeDisabled()
  })

  it('AC-17 이미 그 모양이면 눌러도 되돌리기에 쌓이지 않는다', () => {
    open(saved(BASELINE_ARCHITECTURE))
    fireEvent.click(tidyButtons()[0])
    expect(undoButton()).toBeDisabled()
  })

  it('좁은 화면에도 "정리"가 있다', () => {
    const architecture = open(saved(BASELINE_BEFORE_FRAMES), false)
    fireEvent.click(tidyButtons()[0])
    expect(misfitsOf(architecture()).size).toBe(0)
  })
})

describe('SPEC-016 정리 — 어긋난 문서를 열 때', () => {
  it('AC-19 자리는 그대로이고 알림 "틀이 겹칩니다"와 단추 "정리"가 뜬다. 단추를 누르면 정리되고 알림이 사라진다', () => {
    const architecture = open(saved(BASELINE_BEFORE_FRAMES))
    expect(notice()).toHaveTextContent('틀이 겹칩니다')
    expect(placesOf(architecture())).toEqual(placesOf(BASELINE_BEFORE_FRAMES))
    const buttons = tidyButtons()
    expect(buttons).toHaveLength(2) // 캔버스의 단추와 알림의 단추
    fireEvent.click(buttons.find((button) => button.classList.contains('notice-action')) ?? buttons[0])
    expect(placesOf(architecture())).toEqual(placesOf(BASELINE_ARCHITECTURE))
    expect(notice()).toBeEmptyDOMElement()
    expect(tidyButtons()).toHaveLength(1)
  })

  it('AC-19 닫으면 다시 열어도 뜨지 않는다. 닫지 않았으면 다시 뜬다', () => {
    const storage = saved(BASELINE_BEFORE_FRAMES)
    open(storage)
    document.body.replaceChildren()
    const architecture = open(storage)
    expect(notice()).toHaveTextContent('틀이 겹칩니다')
    fireEvent.click(screen.getByRole('button', { name: '알림 닫기' }))
    expect(notice()).toBeEmptyDOMElement()
    architecture() // 저장될 때까지
    document.body.replaceChildren()
    open(storage)
    expect(notice()).toBeEmptyDOMElement()
  })

  it('AC-19 새 버전 알림이 먼저 뜨고, 그것을 닫으면 뜬다', () => {
    open(saved(BASELINE_BEFORE_FRAMES, '0.0'))
    expect(screen.getByRole('button', { name: '보기' })).toBeInTheDocument()
    expect(notice()).not.toHaveTextContent('틀이 겹칩니다')
    fireEvent.click(screen.getByRole('button', { name: '알림 닫기' }))
    expect(notice()).toHaveTextContent('틀이 겹칩니다')
  })

  it('클러스터 안에는 "정리"가 없다: 알림까지 거두고, 화살표와 숫자 키도 바깥의 자리를 바꾸지 않는다. 나오면 알림이 다시 뜬다', () => {
    const architecture = open(saved(BASELINE_BEFORE_FRAMES))
    fireEvent.click(block('API 서버'))
    fireEvent.keyDown(document.body, { key: 'e', code: 'KeyE' })
    expect(screen.getByRole('button', { name: /흐름으로/ })).toBeInTheDocument()
    expect(tidyButtons()).toHaveLength(0)
    expect(notice()).toBeEmptyDOMElement()
    fireEvent.keyDown(document.body, { key: 'ArrowRight', code: 'ArrowRight' })
    fireEvent.keyDown(document.body, { key: '3', code: 'Digit3' })
    expect(placesOf(architecture())).toEqual(placesOf(BASELINE_BEFORE_FRAMES))
    expect(undoButton()).toBeDisabled()

    fireEvent.click(screen.getByRole('button', { name: /흐름으로/ }))
    expect(notice()).toHaveTextContent('틀이 겹칩니다')
    expect(tidyButtons()).toHaveLength(2)
  })

  it('캔버스의 "정리"를 눌러도 알림이 사라지고, 어긋나지 않은 문서를 열면 뜨지 않는다', () => {
    open(saved(BASELINE_BEFORE_FRAMES))
    fireEvent.click(tidyButtons()[0])
    expect(notice()).toBeEmptyDOMElement()
    document.body.replaceChildren()
    open(saved(BASELINE_ARCHITECTURE))
    expect(notice()).toBeEmptyDOMElement()
  })
})

describe('SPEC-016 정리 — 정리한 문서', () => {
  it('캔버스의 "정리"를 누른 문서에서는 되돌리거나 다시 열어 틀이 어긋나 있어도 알림이 다시 뜨지 않는다', () => {
    const storage = saved(BASELINE_BEFORE_FRAMES)
    const architecture = open(storage)
    fireEvent.click(tidyButtons()[0])
    fireEvent.click(undoButton())
    expect(misfitsOf(architecture()).size).toBeGreaterThan(0)
    expect(notice()).toBeEmptyDOMElement()
    document.body.replaceChildren()
    open(storage)
    expect(notice()).toBeEmptyDOMElement()
  })
})

describe('SPEC-016 맞는 자리 — 화살표', () => {
  it('그쪽에 맞는 자리가 없으면 움직이지 않고 알림이 뜬다', () => {
    const architecture = open(saved(BASELINE_ARCHITECTURE))
    fireEvent.click(block('사용자'))
    block('사용자').focus()
    // 리전의 왼쪽 끝(160)에 닿을 때까지 두 칸
    for (let count = 0; count < 3; count += 1) fireEvent.keyDown(block('사용자'), { key: 'ArrowRight' })
    expect(notice()).toHaveTextContent('그쪽 가까이에는 맞는 자리가 없습니다')
    expect(placesOf(architecture())[0]).toEqual(['user', 40, 0])
  })
})
