// SPEC-008 확장 방식 설정(#177): 도는 계산에 이은 앱에서 방식을 바꾸는 것과, 펼침이 앱의 것이라 이어지는 것.
// 줄과 값의 규칙은 src/panel 의 테스트, 실제 높이와 넘침은 e2e/panel.spec.ts 가 본다
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { App } from './App'
import { exampleById } from './sim/examples'
import { manualFrames, manualPageHide, manualScreenWidth, manualTimer, manualVisibility, type ManualFrames } from './test/frames'
import { openGroup } from './test/frame'
import { memoryStorage } from './test/storage'
import { documentFromExample } from './workspace/document'

function renderApp(): ManualFrames {
  const frames = manualFrames()
  render(
    <App
      initialDocument={documentFromExample(exampleById('autoscaleApi'))}
      frames={frames}
      visibility={manualVisibility()}
      screenWidth={manualScreenWidth(true)}
      storage={memoryStorage()}
      timer={manualTimer()}
      pageHide={manualPageHide()}
    />,
  )
  act(() => frames.advance(0))
  fireEvent.click(screen.getByRole('radio', { name: '16배' }))
  return frames
}

// 16배로 한 프레임 37.5ms = 계산의 0.6초
function runFrames(frames: ManualFrames, count: number): void {
  act(() => {
    frames.advance(0)
    for (let frame = 0; frame < count; frame += 1) frames.advance(37.5)
  })
}

function pick(name: string): void {
  fireEvent.click(within(screen.getByRole('region', { name: '캔버스' })).getByRole('group', { name: new RegExp(`^${name},`) }))
}

// 노드 설정은 클러스터를 고른 패널에 있다(SPEC-010). 틀의 머리를 누른다
function pickCluster(): void {
  fireEvent.click(within(screen.getByRole('region', { name: '캔버스' })).getByRole('button', { name: /^EKS 클러스터/ }))
}

function group(title: string): HTMLElement {
  return within(screen.getByRole('region', { name: '고른 것' })).getByRole('group', { name: title })
}

function toggleGroup(title: string): void {
  fireEvent.click(within(group(title)).getByRole('button', { name: title }))
}

function chooseMethod(title: string, method: string): void {
  fireEvent.change(within(group(title)).getByRole('combobox', { name: '방식' }), { target: { value: method } })
}

function clusterSummary(): string {
  return screen.getByRole('img', { name: /^EKS 클러스터\. / }).getAttribute('aria-label') ?? ''
}

function elapsedSeconds(): number {
  const [minutes, seconds] = (screen.getByRole('timer', { name: '지난 시간' }).textContent ?? '').split(':').map(Number)
  return minutes * 60 + seconds
}

describe('SPEC-008 확장 방식 — 앱', () => {
  it('AC-22 도는 중에 파드·노드의 방식을 바꾸면 파드와 노드가 그대로이고 지난 시간이 이어진다', () => {
    const frames = renderApp()
    pick('API 서버')
    openGroup('클러스터')
    toggleGroup('파드 확장')
    const atStart = clusterSummary()
    // 1:00 에 뛰어 파드가 늘고 노드를 기다리는 1:39. 다음 확인(1:45)까지 몇 초가 남아 방식의 차이가 아직 나오지 않는다
    runFrames(frames, 165)
    const before = { summary: clusterSummary(), elapsed: elapsedSeconds() }
    expect(before.summary).not.toBe(atStart)
    expect(before.summary).toMatch(/ContainerCreating|Pending/)

    chooseMethod('파드 확장', 'queue')
    pickCluster()
    toggleGroup('노드 확장')
    chooseMethod('노드 확장', 'clusterAutoscaler')
    expect(clusterSummary()).toBe(before.summary)
    expect(elapsedSeconds()).toBe(before.elapsed)

    runFrames(frames, 3)
    expect(clusterSummary()).toBe(before.summary)
    expect(elapsedSeconds()).toBeGreaterThan(before.elapsed)
    expect(elapsedSeconds()).toBeLessThanOrEqual(before.elapsed + 2)
  })

  it('AC-19 펼침은 다른 요소를 골랐다 돌아와도, 다른 것을 열어도 이어지고 되돌릴 것을 만들지 않는다', () => {
    renderApp()
    const head = (title: string) => within(group(title)).getByRole('button', { name: title })
    pick('API 서버')
    toggleGroup('파드 확장')
    pickCluster()
    // 클러스터의 묶음도 접힌 채 시작한다(SPEC-014 AC-26)
    expect(head('노드 확장')).toHaveAttribute('aria-expanded', 'false')
    toggleGroup('노드 확장')
    pick('DB')
    pick('API 서버')
    expect(head('파드 확장')).toHaveAttribute('aria-expanded', 'true')
    pickCluster()
    expect(head('노드 확장')).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('button', { name: '되돌리기' })).toBeDisabled()

    fireEvent.click(within(screen.getByRole('banner')).getByRole('button', { name: /자동 확장하는 API/ }))
    fireEvent.click(within(screen.getByRole('group', { name: '이름 메뉴' })).getByRole('button', { name: 'API 서버 + DB' }))
    pick('API 서버')
    expect(head('파드 확장')).toHaveAttribute('aria-expanded', 'true')
    pickCluster()
    expect(head('노드 확장')).toHaveAttribute('aria-expanded', 'true')
  })
})
