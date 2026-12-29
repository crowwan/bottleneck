// SPEC-014 카드의 구역(#308): 고른 것마다 카드에 무엇이 어느 차례로 있고, 무엇이 늘 보이고 무엇이 접혀 있는가.
// 구역의 틀은 src/layout/Floating.test.tsx, 칸마다의 값과 명령은 src/panel/SelectedPanel.test.tsx, 실제 자리와 스크롤은 e2e/card.spec.ts 가 본다
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { App } from './App'
import { exampleById, type ExampleId } from './sim/examples'
import { withNodes } from './sim/testing'
import { graphButton, queryCard } from './test/frame'
import { manualFrames, manualPageHide, manualScreenWidth, manualTimer, manualVisibility, type ManualFrames } from './test/frames'
import { memoryStorage } from './test/storage'
import { documentFromExample, type WorkDocument } from './workspace/document'

function renderApp(id: ExampleId, change: (document: WorkDocument) => WorkDocument = (document) => document): ManualFrames {
  const frames = manualFrames()
  render(
    <App
      initialDocument={change(documentFromExample(exampleById(id)))}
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

// 조건이 될 때까지 계산의 시각 0.6초씩
function runUntil(frames: ManualFrames, condition: () => boolean): void {
  act(() => frames.advance(0))
  for (let frame = 0; frame < 500; frame += 1) {
    if (condition()) return
    act(() => frames.advance(37.5))
  }
  throw new Error('5분 안에 그 모습이 되지 않았다')
}

const canvas = () => within(screen.getByRole('region', { name: '캔버스' }))
const block = (name: string) => canvas().getByRole('group', { name: new RegExp(`^${name},`) })
const pick = (name: string) => fireEvent.click(block(name))
const pickCluster = () => fireEvent.click(canvas().getByRole('button', { name: /^EKS 클러스터/ }))
const pickConnection = (name: RegExp) => fireEvent.click(canvas().getByRole('img', { name }))

function card(): HTMLElement {
  const shown = queryCard()
  if (shown === null) throw new Error('카드가 없다')
  return shown
}

const body = () => within(card()).getByRole('group', { name: '내용' })
const section = (name: string) => within(body()).getByRole('group', { name })

// 몸의 바로 아래에 있는 구역의 이름, 차례대로. 묶음 "알아보기"의 이름은 제목 단추가 준다
function sections(): string[] {
  return within(body())
    .getAllByRole('group')
    .filter((group) => group.parentElement === body())
    .map((group) => group.getAttribute('aria-label') ?? within(group).getAllByRole('button')[0].textContent?.replace(/▾.*/, '') ?? '')
}

// 묶음 밖에서 늘 보이는 칸(글자 칸 · 고르는 칸)의 이름과, 접힌 묶음의 이름과 요약
function settings(): { fields: string[]; groups: string[] } {
  const found = within(body()).queryByRole('group', { name: '설정' })
  if (found === null) return { fields: [], groups: [] }
  const fields = [...within(found).queryAllByRole('combobox'), ...within(found).queryAllByRole('textbox')]
  const names = fields.map((field) => (field instanceof HTMLInputElement || field instanceof HTMLSelectElement ? field.labels?.[0]?.textContent : null) ?? '')
  const heads = within(found).queryAllByRole('button', { expanded: false })
  return { fields: names, groups: heads.map((head) => (head.textContent ?? '').replace('▾', ': ')) }
}

function now(): Array<[string, string]> {
  const values = within(section('지금')).getAllByRole('definition')
  return within(section('지금'))
    .getAllByRole('term')
    .map((term, index) => [term.textContent ?? '', values[index].textContent ?? ''])
}

describe('SPEC-014 카드의 구역 — 앱', () => {
  it('AC-25 요소의 카드는 지금 → 그래프 → 설정 → 알아보기 차례이고(Deployment 는 알아보기 앞에 Events, SPEC-023), 머리에 이름 칸 · 종류 · 지우기가 있다', () => {
    renderApp('autoscaleApi')
    for (const name of ['API 서버', 'ALB', 'DB']) {
      pick(name)
      expect(sections()).toEqual(['지금', '그래프', '설정', ...(name === 'API 서버' ? ['Events'] : []), '알아보기'])
      expect(within(card()).getByRole('textbox', { name: '이름' })).toHaveValue(name)
      expect(within(body()).queryByRole('textbox', { name: '이름' })).toBeNull()
      expect(within(card()).getByRole('button', { name: '지우기' })).toBeInTheDocument()
      expect(within(body()).queryByRole('button', { name: '지우기' })).toBeNull()
    }
  })

  it('AC-25 그래프가 없는 발생원, 고칠 것이 없는 꺼내기, 읽을 것이 없는 연결은 그 구역을 건너뛴다', () => {
    renderApp('asyncQueue')
    pick('사용자')
    expect(sections()).toEqual(['지금', '설정', '알아보기'])
    pickConnection(/^꺼내기: /)
    expect(sections()).toEqual(['알아보기'])
    pickConnection(/^넣기: /)
    expect(sections()).toEqual(['설정', '알아보기'])
  })

  it('AC-25 "지금"은 올리면 뜨는 정보에서 사용률(블록에 있다)을 뺀 위의 셋이고 도는 계산을 따라간다', () => {
    const frames = renderApp('autoscaleApi')
    pick('API 서버')
    expect(now().map(([term]) => term)).toEqual(['들어오는 양', '처리 한도', '쌓임 · 응답 시간'])
    const before = now()
    runUntil(frames, () => now()[0][1] !== before[0][1])
    pick('사용자')
    expect(now().map(([term]) => term)).toEqual(['보내는 양', '응답 시간', '오류율'])
  })

  it('AC-25 문제가 생기면 머리에 블록과 같은 배지가 붙고, 따라 무너진 요소는 "지금"의 끝에 원인 한 줄이 있다', () => {
    const frames = renderApp('apiDb', (document) => ({
      ...document,
      architecture: {
        ...document.architecture,
        elements: document.architecture.elements.map((element) => (element.kind === 'db' ? { ...element, settings: { concurrency: 1, workTime: 1 } } : element)),
      },
    }))
    pick('API 서버')
    expect(within(card()).queryByText('따라 무너짐')).toBeNull()
    runUntil(frames, () => within(card()).queryByText('따라 무너짐') !== null)
    expect(within(block('API 서버')).getByText('따라 무너짐')).toBeInTheDocument()
    expect(within(body()).queryByText('따라 무너짐')).toBeNull()
    expect(now()).toHaveLength(4)
    expect(now()[3]).toEqual(['원인', 'DB'])
  })

  it('SPEC-016 AC-23 블록에서 빠진 값이 종류마다 "지금"에 이름과 함께 있다', () => {
    const frames = renderApp('asyncQueue')
    runUntil(frames, () => block('ALB').getAttribute('aria-label') === 'ALB, 괜찮음, 사용률 10%')
    const valuesOf = (name: string) => {
      pick(name)
      return Object.fromEntries(now())
    }
    expect(valuesOf('ALB')).toMatchObject({ '들어오는 양': '초당 500' })
    expect(valuesOf('API 서버')).toMatchObject({ '쌓임 · 응답 시간': '0건 · 68ms' })
    expect(valuesOf('캐시')).toMatchObject({ 적중률: '70%' })
    expect(valuesOf('DB')).toMatchObject({ '들어오는 양': '초당 150', '쌓임 · 응답 시간': '0건 · 20ms' })
    expect(valuesOf('큐')).toMatchObject({ '쌓임 · 대기 시간': '0건 · 없음' })
    expect(valuesOf('외부 AI API')).toHaveProperty('들어오는 양', expect.stringMatching(/^분당 /))
  })

  it('AC-26 종류마다 늘 보이는 칸이 표와 같고, 나머지는 요약이 있는 접힌 묶음이다', () => {
    renderApp('autoscaleApi')
    pick('사용자')
    expect(settings()).toEqual({ fields: ['위치'], groups: [] })
    pick('ALB')
    expect(settings()).toEqual({ fields: ['제품', '초당 한도'], groups: [] })
    pick('API 서버')
    expect(settings().fields).toEqual(['제품', 'replicas'])
    expect(settings().groups.map((group) => group.split(': ')[0])).toEqual(['처리', '요청량', '파드 확장', '파드의 한살이', '배포'])
    pick('DB')
    expect(settings().fields).toEqual(['제품'])
    expect(settings().groups).toHaveLength(1)
    pickCluster()
    expect(settings()).toEqual({ fields: ['인스턴스 종류'], groups: ['노드 확장: Karpenter · 뜨는 데 60초'] })
    pickConnection(/^호출: ALB에서/)
    expect(settings()).toEqual({ fields: ['비율'], groups: ['호출: 타임아웃 3초 · 재시도 0번'] })
  })

  it('AC-26 묶음의 펼침은 다른 종류를 골라도 이어진다', () => {
    renderApp('autoscaleApi')
    pick('API 서버')
    fireEvent.click(within(section('설정')).getByRole('button', { name: '처리' }))
    expect(within(section('설정')).getByRole('textbox', { name: '하나당 동시 처리 수' })).toBeInTheDocument()
    pick('DB')
    expect(within(section('설정')).getByRole('textbox', { name: '동시 처리 수' })).toBeInTheDocument()
  })

  it('AC-27 EKS 컴퓨트와 클러스터의 "지금" 끝에 접힌 "클러스터"가 "파드 N · 노드 N" 한 줄로 있고, 펼치면 클러스터 칸이다. 그래프 판에는 없다', () => {
    renderApp('autoscaleApi')
    const groupHead = () => within(section('지금')).getByRole('button', { name: '클러스터' })
    const picture = () => within(card()).queryByRole('img', { name: /^EKS 클러스터\. / })
    for (const choose of [() => pick('API 서버'), pickCluster]) {
      choose()
      expect(groupHead()).toHaveAttribute('aria-expanded', 'false')
      expect(groupHead()).toHaveAccessibleDescription('파드 3 · 노드 1')
      expect(picture()).toBeNull()
      fireEvent.click(groupHead())
      expect(picture()).toBeInTheDocument()
      fireEvent.click(graphButton())
      expect(screen.getAllByRole('img', { name: /^EKS 클러스터\. / })).toHaveLength(1)
      fireEvent.click(graphButton())
      fireEvent.click(groupHead())
    }
    pick('DB')
    expect(within(card()).queryByRole('button', { name: '클러스터' })).toBeNull()
  })

  it('AC-27 걸린 까닭이 있으면 접힌 한 줄의 뒤에 붙는다', () => {
    const frames = renderApp('autoscaleApi', (document) => ({
      ...document,
      architecture: withNodes(document.architecture, { max: 1 }),
    }))
    pick('API 서버')
    const line = () => within(card()).getByRole('button', { name: '클러스터' })
    runUntil(frames, () => /노드 최대/.test(line().textContent ?? ''))
    expect(line()).toHaveAccessibleDescription(/^파드 \d+ · 노드 1 · 노드 최대$/)
  })

  it('AC-29 접힌 묶음의 칸을 고치면 되돌리기 한 단계이고, 받지 않는 값은 칸 아래에 알린다', () => {
    renderApp('autoscaleApi')
    pick('API 서버')
    fireEvent.click(within(card()).getByRole('button', { name: '처리' }))
    const field = () => within(card()).getByRole('textbox', { name: '하나당 동시 처리 수' })
    const before = field().getAttribute('value') ?? ''
    const enter = (text: string) => {
      fireEvent.change(field(), { target: { value: text } })
      fireEvent.keyDown(field(), { key: 'Enter' })
    }
    enter('-1')
    expect(field()).toBeInvalid()
    expect(field()).toHaveAccessibleDescription(/받습니다$/)
    expect(screen.getByRole('button', { name: '되돌리기' })).toBeDisabled()
    enter('7')
    expect(field()).toHaveValue('7')
    fireEvent.click(screen.getByRole('button', { name: '되돌리기' }))
    expect(field()).toHaveValue(before)
    expect(screen.getByRole('button', { name: '되돌리기' })).toBeDisabled()
  })
})
