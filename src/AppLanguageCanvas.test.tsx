// SPEC-021 캔버스의 글자(#389): 멈춘 채로 언어를 바꿔도 뜨는 정보 · 길의 이름표 · 틀 · 리전 장애 · 그래프 · 클러스터에 앞 언어가 남지 않는다.
// 언어 단추와 블록 · 요약은 src/AppLanguage.test.tsx, 예시 아홉의 영어 화면은 e2e/language-canvas.spec.ts
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { App } from './App'
import { ProblemList } from './canvas/ProblemList'
import { CanvasEmpty } from './canvas/CanvasEmpty'
import { setLanguage } from './language/language'
import type { Architecture } from './sim/architecture'
import { exampleById, type ExampleId } from './sim/examples'
import { PRODUCTS } from './sim/products'
import { baselineAt, regionOutage } from './test/architectures'
import { koreanLeft } from './test/koreanLeft'
import { manualFrames, manualPageHide, manualScreenWidth, manualTimer, manualVisibility } from './test/frames'
import { memoryStorage } from './test/storage'

const TO_DB = '호출: API 서버에서 DB까지'

// 그 구성을 seconds 초 돌리고 멈춘다
function renderPaused(opened: ExampleId | Architecture, seconds: number, wide = true) {
  const architecture = typeof opened === 'string' ? exampleById(opened).architecture : opened
  const frames = manualFrames()
  const timer = manualTimer()
  render(
    <App
      initialDocument={{ name: 'Test', architecture, modified: false }}
      frames={frames}
      visibility={manualVisibility()}
      screenWidth={manualScreenWidth(wide)}
      storage={memoryStorage()}
      timer={timer}
      pageHide={manualPageHide()}
    />,
  )
  act(() => {
    frames.advance(0)
    for (let count = 0; count < seconds * 2; count += 1) frames.advance(500)
  })
  press('멈춤')
  return { timer, names: architecture.elements.map(({ name }) => name) }
}

const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const toEnglish = () => press('Switch to English')
const toKorean = () => press('한국어로 바꾸기')
// 캔버스의 이름은 아직 한국어다(#392 가 옮긴다)
const canvas = () => within(screen.getByRole('region', { name: '캔버스' }))
const block = (name: string) => canvas().getByRole('group', { name: new RegExp(`^${name},`) })

// 그 안의 보이는 글자와 읽히는 이름
function textsIn(root: Element | null): string[] {
  if (root === null) throw new Error('찾는 것이 없다')
  const all = [root, ...root.querySelectorAll('*')]
  return all.flatMap((element) => [
    ...[...element.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE).map((node) => node.textContent ?? ''),
    ...['aria-label', 'title'].map((name) => element.getAttribute(name) ?? ''),
  ])
}

describe('SPEC-021 영어로 보기 — 멈춘 채로 바꾼 캔버스', () => {
  it('AC-5 블록에 떠 있는 정보의 이름과 값이 바뀐다', () => {
    const { names } = renderPaused(baselineAt(1500), 60)
    fireEvent.pointerEnter(block('DB'), { pointerType: 'mouse', clientX: 10, clientY: 10 })
    fireEvent.pointerMove(block('DB'), { pointerType: 'mouse', clientX: 11, clientY: 10 })
    expect(screen.getByRole('tooltip')).toHaveTextContent(/동시 \d+들어오는 양초당 [\d,]+처리 한도초당 [\d,]+사용률/)

    toEnglish()

    const tip = screen.getByRole('tooltip')
    expect(tip).toHaveTextContent(/Database · .* · Concurrency \d+Incoming[\d,]+ req\/sCapacity[\d,]+ req\/sUtilization\d+%Backlog[\d,]+Response time/)
    // 제품의 이름("RDS 보통")은 #390 이 옮긴다
    expect(koreanLeft(textsIn(tip), [...names, ...Object.values(PRODUCTS).map(({ name }) => name)])).toEqual([])
    toKorean()
    expect(screen.getByRole('tooltip')).toHaveTextContent('들어오는 양초당')
  })

  it('AC-5 연결에 떠 있는 정보와 넘침의 이름표, 연결의 읽히는 이름이 바뀐다', () => {
    const { architecture } = exampleById('apiDb')
    const loud = { ...architecture, elements: architecture.elements.map((element) => (element.kind === 'source' ? { ...element, settings: { ...element.settings, requestsPerSecond: 500 } } : element)) }
    const { names } = renderPaused(loud, 20)
    expect(canvas().getByRole('img', { name: '초당 500 · 한도 400' })).toBeInTheDocument()
    fireEvent.pointerMove(within(canvas().getByRole('img', { name: TO_DB })).getByTestId('connection'), { pointerType: 'mouse', clientX: 100, clientY: 120 })
    expect(screen.getByRole('tooltip')).toHaveTextContent('초당 500 · 100 은 못 받음')

    toEnglish()

    expect(canvas().getByRole('img', { name: '500 req/s · Capacity 400' })).toBeInTheDocument()
    expect(canvas().getByRole('img', { name: 'Call: API 서버 to DB' })).toBeInTheDocument()
    expect(screen.getByRole('tooltip')).toHaveTextContent('Call500 req/s · 100 dropped')
    expect(koreanLeft(textsIn(screen.getByRole('tooltip')), names)).toEqual([])
  })

  it('AC-5 떠 있는 바꾼 흔적의 이름표가 바뀌고, 사라지는 때는 그대로다', () => {
    const { timer } = renderPaused('apiDb', 2)
    fireEvent.click(canvas().getByRole('img', { name: TO_DB }))
    fireEvent.keyDown(document.body, { code: 'Digit5', key: '5' })
    expect(canvas().getByRole('img', { name: '초당 200 → 60' })).toBeInTheDocument()
    act(() => timer.advance(3000))

    toEnglish()

    expect(canvas().getByRole('img', { name: '200 req/s → 60' }).textContent).toBe('200 req/s\n→ 60')
    expect(canvas().queryByRole('img', { name: '초당 200 → 60' })).toBeNull()
    act(() => timer.advance(2999))
    expect(canvas().getByRole('img', { name: '200 req/s → 60' })).toBeInTheDocument()
    act(() => timer.advance(1))
    expect(canvas().queryByRole('img', { name: '200 req/s → 60' })).toBeNull()
  })

  it('AC-5 틀의 이름표와 클러스터 틀의 머리 · 영역 띠, 리전 복제와 들어가기 단추가 바뀐다. 장애 중인 리전도 그렇다', () => {
    const { names } = renderPaused(regionOutage('latency', { start: 5, length: null }), 10)
    expect(canvas().getByRole('button', { name: '리전 ap-northeast-2 · 서울 · 장애' })).toBeInTheDocument()

    toEnglish()

    for (const name of ['Region ap-northeast-2 · Seoul · Outage', 'Region us-east-1 · N. Virginia', 'Duplicate region N. Virginia', 'Enter cluster in N. Virginia', /^N\. Virginia · EKS cluster, Nodes \d+$/]) {
      expect(canvas().getByRole('button', { name })).toBeInTheDocument()
    }
    for (const name of ['VPC', 'Public subnet', 'Private subnet', 'Data subnet', /^Availability Zones 1a · 1b · 1c$/, /^Nodes per Availability Zone: 1a \d/]) {
      expect(canvas().getAllByRole('button', { name }).length).toBeGreaterThan(0)
    }
    const frames = [...document.querySelectorAll('.diagram-frame, .cluster-frame')]
    expect(koreanLeft(frames.flatMap(textsIn), names)).toEqual([])
  })

  it('AC-5 그래프의 이름표 · 장애의 구간과 세로선이 바뀐다. 포인터를 올려 둔 값도 그렇다', () => {
    renderPaused(regionOutage('latency', { start: 5, length: null }), 120)
    press('그래프')
    const sheet = () => document.querySelector('.sheet[data-place="graph"]')
    expect(sheet()).toHaveTextContent('올 모양')

    toEnglish()

    expect(screen.getByRole('img', { name: 'Traffic and response time over time' })).toHaveTextContent(/Outage.*TrafficUpcoming load.*Response /)
    expect(within(screen.getByRole('group', { name: 'Outage timeline' })).getAllByRole('button').map((mark) => mark.getAttribute('aria-label'))).toEqual([
      expect.stringMatching(/^Marked unhealthy \d:\d\d — \d failed health checks$/),
      expect.stringMatching(/^Failover complete \d:\d\d — all DNS caches expired$/),
    ])
    // 판의 이름 "그래프"는 영역을 찾는 데 쓰는 이름이라 남아 있다(#392)
    expect(koreanLeft(textsIn(sheet()).slice(1), []).filter((text) => text !== '그래프')).toEqual([])
  })

  it('AC-5 고른 요소의 그래프: 선의 이름, 노드가 뜬 시각, 못 따라간 동안', () => {
    renderPaused('autoscaleApi', 170)
    fireEvent.click(block('API 서버'))
    const graph = () => document.querySelector('.card .card-section .graph')
    expect(graph()).toHaveTextContent(/노드 \d/)
    expect(document.querySelector('.card')).toHaveTextContent('못 따라간 동안')

    toEnglish()

    expect(graph()).toHaveTextContent(/Node \d/)
    expect(graph()).toHaveAccessibleName('Incoming requests and capacity over time')
    expect(document.querySelector('.graph-names')).toHaveTextContent('IncomingCapacity')
    expect(document.querySelector('.graph-behind-time')).toHaveTextContent(/^Scaling lag \d/)
    expect(koreanLeft(['.graph-names', '.graph-behind-time'].flatMap((part) => textsIn(document.querySelector(part))).concat(textsIn(graph())), [])).toEqual([])
    expect(canvas().getByRole('button', { name: 'Add next element' })).toBeInTheDocument()
  })

  it('AC-5 클러스터의 안쪽 화면과 돌아가는 단추가 바뀐다', () => {
    const { names } = renderPaused('autoscaleApi', 105)
    press('클러스터 안으로 들어가기')
    const inside = () => document.querySelector('.inside-stage')
    expect(inside()).toHaveTextContent(/노드 1/)

    toEnglish()

    expect(within(document.body).getByRole('button', { name: 'Back to diagram' })).toBeInTheDocument()
    expect(inside()?.querySelector('svg')).toHaveAccessibleName(/^EKS cluster\. Nodes \d.*\. CPU \d+%, Memory \d+%\. API 서버 pods Running \d/)
    expect(inside()).toHaveTextContent(/Node 1/)
    expect(koreanLeft(textsIn(inside()), names)).toEqual([])
    expect(koreanLeft(textsIn(document.querySelector('.bar-legend')), [])).toEqual([])
  })

  it('AC-5 좁은 화면: 단추 줄 · 그래프 띠의 범례 · 클러스터 칸', () => {
    const { names } = renderPaused('autoscaleApi', 105, false)
    press('그래프')
    const cluster = () => document.querySelector('.cluster')
    expect(cluster()).toHaveTextContent('위 막대 CPU아래 막대 메모리')

    toEnglish()

    expect(canvas().getByRole('button', { name: 'Zoom to fit' })).toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: 'Legend' })).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Traffic', 'Upcoming load'])
    expect(cluster()).toHaveTextContent('Top bar: CPUBottom bar: Memory')
    expect(koreanLeft(textsIn(cluster()), names)).toEqual([])
  })
})

describe('SPEC-021 영어로 보기 — 캔버스의 안내', () => {
  it('AC-9 빈 캔버스의 안내와 문제 목록의 머리가 영어다', () => {
    setLanguage('en')
    render(<><CanvasEmpty editable /><CanvasEmpty editable={false} /><ProblemList problems={[]} /></>)
    expect(koreanLeft(textsIn(document.body), [])).toEqual([])
    expect(screen.getByRole('heading', { name: 'The baseline example cannot be drawn' })).toBeInTheDocument()
  })
})
