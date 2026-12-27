// SPEC-018 리전마다 그리기(#360): 리전이 둘인 문서에서 틀 · 이름표 · 클러스터 고르기와 들어가기 · 비용 내역 · 리전을 건너는 연결.
// 네모는 src/frames/diagramRects.test.ts, 실제 배치 · 포인터 · 글자 수는 e2e/regions.spec.ts
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { App } from './App'
import type { Architecture } from './sim/architecture'
import { twoRegions } from './test/architectures'
import { openGroup, queryCard } from './test/frame'
import { manualFrames, manualPageHide, manualScreenWidth, manualTimer, manualVisibility } from './test/frames'
import { memoryStorage } from './test/storage'
import { exampleById } from './sim/examples'
import { documentFromExample } from './workspace/document'

const NAME = '두 리전'

function renderApp({ architecture = twoRegions(), wide = true }: { architecture?: Architecture; wide?: boolean } = {}) {
  const frames = manualFrames()
  render(
    <App
      initialDocument={{ ...documentFromExample(exampleById('autoscaleApi')), name: NAME, architecture }}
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

const region = (name: string) => screen.getByRole('region', { name })
const canvas = () => within(region('캔버스'))
const card = () => within(region('고른 것'))
const head = (name: string) => canvas().getByRole('button', { name: new RegExp(`^${name} · EKS 클러스터, 노드`) })
const enter = (name: string) => canvas().getByRole('button', { name: `${name} 클러스터 안으로 들어가기` })
const picture = (name: string) => screen.queryByRole('img', { name: new RegExp(`^${name} · EKS 클러스터\\. `) })
const place = () => within(region('문서')).getByText(/EKS 클러스터$/).textContent
const press = (key: string, code: string) => fireEvent.keyDown(document.activeElement ?? document.body, { key, code })
const pressE = () => press('e', 'KeyE')
const undoButton = () => screen.getByRole('button', { name: '되돌리기' })
// 그 리전의 API 서버. 블록은 아키텍처의 차례대로 있다(서울, 버지니아)
const api = (index: number) => canvas().getAllByRole('group', { name: /^API 서버,/ })[index]
const instanceType = () => card().getByRole<HTMLSelectElement>('combobox', { name: '인스턴스 종류' })

describe('SPEC-018 리전마다 그리기 — 틀과 이름표', () => {
  it('AC-16 리전마다 이름표와 가용 영역, 클러스터 틀이 따로 있다', () => {
    renderApp()
    for (const name of ['리전 ap-northeast-2 · 서울', '리전 us-east-1 · 버지니아', '가용 영역 2a · 2b · 2c', '가용 영역 1a · 1b · 1c']) {
      expect(canvas().getByRole('button', { name })).toBeInTheDocument()
    }
    for (const name of ['VPC', '퍼블릭 서브넷', '프라이빗 서브넷', '데이터 서브넷']) expect(canvas().getAllByRole('button', { name })).toHaveLength(2)
    expect(canvas().getAllByRole('button', { name: /^가용 영역마다의 노드/ }).map((band) => band.textContent)).toEqual(['2a2b2c', '1a1b1c'])
    // 틀 안의 글자는 리전의 틀이 이미 말하므로 그대로다
    expect(canvas().getAllByText('EKS 클러스터')).toHaveLength(2)
  })

  it('AC-20 리전이 하나면 이름표 · 클러스터의 이름 · 들어가는 단추가 앞 그대로다', () => {
    renderApp({ architecture: exampleById('autoscaleApi').architecture })
    expect(canvas().getByRole('button', { name: '리전 ap-northeast-2' })).toBeInTheDocument()
    expect(canvas().getByRole('button', { name: /^EKS 클러스터, 노드/ })).toBeInTheDocument()
    expect(canvas().getByRole('button', { name: '클러스터 안으로 들어가기' })).toBeInTheDocument()
  })

  it('AC-18 틀의 머리를 누르면 그 리전의 클러스터만 골라지고, 카드의 칸은 그 리전만 고친다', () => {
    renderApp()
    fireEvent.click(head('버지니아'))
    expect(head('버지니아')).toHaveAccessibleName(/, 고름$/)
    expect(head('서울')).not.toHaveAccessibleName(/고름/)
    expect(card().getByRole('heading', { name: '버지니아 · EKS 클러스터' })).toBeInTheDocument()

    fireEvent.change(instanceType(), { target: { value: 'm7g.xlarge' } })
    expect(instanceType()).toHaveValue('m7g.xlarge')
    fireEvent.click(head('서울'))
    expect(card().getByRole('heading', { name: '서울 · EKS 클러스터' })).toBeInTheDocument()
    expect(instanceType()).toHaveValue('m7g.large')
    fireEvent.click(undoButton())
    fireEvent.click(head('버지니아'))
    expect(instanceType()).toHaveValue('m7g.large')
  })

  it('AC-18 Deployment 의 카드에서 "클러스터 설정"은 그것이 든 리전의 클러스터를 고른다', () => {
    renderApp()
    fireEvent.click(api(1))
    fireEvent.click(card().getByRole('button', { name: '클러스터 설정' }))
    expect(card().getByRole('heading', { name: '버지니아 · EKS 클러스터' })).toHaveFocus()
  })

  it('AC-18 클러스터를 고른 채 그 리전의 Deployment 를 Lambda 로 바꾼 것으로 돌아가면(다시 하기) 고른 것이 풀린다', () => {
    renderApp()
    fireEvent.click(api(1))
    fireEvent.change(card().getByRole('combobox', { name: '제품' }), { target: { value: 'lambda' } })
    fireEvent.click(undoButton())
    fireEvent.click(head('버지니아'))
    fireEvent.click(screen.getByRole('button', { name: '다시 하기' }))
    expect(queryCard()).toBeNull()
    expect(head('서울')).toBeInTheDocument()
  })
})

describe('SPEC-018 리전마다 그리기 — 클러스터 안', () => {
  it.each(['서울', '버지니아'])('AC-18 %s 틀의 단추로 그 클러스터 안으로 들어가고 경로에 리전이 적힌다. 나오면 그 단추로 돌아온다', (name) => {
    renderApp()
    fireEvent.click(enter(name))
    expect(picture(name)).toBeInTheDocument()
    expect(place()).toBe(`${name} · EKS 클러스터`)
    expect(card().getByRole('heading', { name: `${name} · EKS 클러스터` })).toBeInTheDocument()

    press('Escape', 'Escape')
    expect(picture(name)).toBeNull()
    expect(enter(name)).toHaveFocus()
  })

  it.each([
    ['클러스터', () => fireEvent.click(head('버지니아'))],
    ['Deployment', () => fireEvent.click(api(1))],
  ])('AC-18 버지니아의 %s 를 고르고 E 를 누르면 버지니아의 안이고, 다시 누르면 나온다', (_, pick) => {
    renderApp()
    pick()
    pressE()
    expect(place()).toBe('버지니아 · EKS 클러스터')
    expect(picture('버지니아')).toBeInTheDocument()
    pressE()
    expect(picture('버지니아')).toBeNull()
  })

  it('AC-18 바깥에서 서울의 Deployment 를 고른 채 버지니아의 단추로 들어가면 버지니아의 것만 있다. 안의 카드에서 고른 것도 버지니아의 것이다', () => {
    renderApp()
    fireEvent.click(api(0))
    fireEvent.click(enter('버지니아'))
    expect(picture('버지니아')).toBeInTheDocument()
    fireEvent.click(card().getByRole('button', { name: /^노드$/ }))
    fireEvent.click(card().getByRole('button', { name: /^노드 1/ }))
    expect(card().getByText(/^us-east-1a/)).toBeInTheDocument()

    fireEvent.click(card().getByRole('button', { name: '클러스터 설정' }))
    fireEvent.change(instanceType(), { target: { value: 'r7g.large' } })
    press('Escape', 'Escape')
    fireEvent.click(head('서울'))
    expect(instanceType()).toHaveValue('m7g.large')
  })

  it('AC-18 안에 있는 동안 그 리전의 Deployment 가 없어지면(되돌리기) 다른 리전에 남아 있어도 나온다', () => {
    const two = twoRegions()
    renderApp({ architecture: { ...two, elements: two.elements.map((element) => (element.id === 'virginia-api' && element.kind === 'compute' ? { ...element, product: 'lambda' } : element)) } })
    fireEvent.click(canvas().getAllByRole('group', { name: /^API 서버,/ })[1])
    fireEvent.change(card().getByRole('combobox', { name: '제품' }), { target: { value: 'eks' } })
    fireEvent.click(enter('버지니아'))
    fireEvent.click(undoButton())
    expect(picture('버지니아')).toBeNull()
    expect(within(region('문서')).queryByText(/EKS 클러스터$/)).toBeNull()
  })

  it('AC-18 카드의 묶음 "클러스터"와 Deployment · 파드의 수는 고른 리전의 것이다', () => {
    const two = twoRegions()
    const virginia = two.elements.find(({ id }) => id === 'virginia-api')
    if (virginia === undefined) throw new Error('버지니아의 API 서버가 없다')
    renderApp({ architecture: { ...two, elements: [...two.elements, { ...virginia, id: 'virginia-worker', name: '워커', y: 540 }] } })
    fireEvent.click(head('서울'))
    expect(card().getByText(/^Deployment 1개/)).toBeInTheDocument()
    fireEvent.click(head('버지니아'))
    expect(card().getByText(/^Deployment 2개/)).toBeInTheDocument()
    openGroup('클러스터')
    expect(picture('버지니아')).toHaveAccessibleName(/워커 파드/)
  })

  it('AC-18 좁은 화면의 그래프 띠에는 리전마다 클러스터 칸이 있다', () => {
    renderApp({ wide: false })
    fireEvent.click(screen.getByRole('button', { name: '그래프' }))
    for (const name of ['서울', '버지니아']) expect(picture(name)).toBeInTheDocument()
  })
})

describe('SPEC-018 리전마다 그리기 — 비용과 연결', () => {
  it('AC-19 비용 내역이 리전마다 묶이고 위 줄의 값은 그 합이다', () => {
    renderApp()
    const button = screen.getByRole('button', { name: /^비용 시간당/ })
    fireEvent.click(button)
    const breakdown = within(screen.getByRole('group', { name: '비용 내역' }))
    const amounts = ['서울', '버지니아'].map((name) => {
      const list = breakdown.getByRole('list', { name: `${name} 요소마다의 비용` })
      expect(within(list).getAllByRole('listitem')).toHaveLength(3)
      return Number(/\$([\d.]+)/.exec(list.previousElementSibling?.textContent ?? '')?.[1])
    })
    const total = Number(/\$([\d.]+)/.exec(button.textContent ?? '')?.[1])
    // 화면의 값은 소수 둘째 자리까지라 저마다 반올림한 만큼 어긋날 수 있다
    expect(Math.abs(amounts[0] + amounts[1] - total)).toBeLessThanOrEqual(0.0151)
  })

  it('AC-19 리전이 하나면 묶음의 머리가 없고 목록은 하나다', () => {
    renderApp({ architecture: exampleById('autoscaleApi').architecture })
    fireEvent.click(screen.getByRole('button', { name: /^비용 시간당/ }))
    const breakdown = within(screen.getByRole('group', { name: '비용 내역' }))
    expect(breakdown.getAllByRole('list')).toHaveLength(1)
    expect(breakdown.queryByText('서울')).toBeNull()
  })
})
