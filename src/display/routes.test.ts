// @vitest-environment node
// SPEC-019 리전에 나누기: Route 53 의 카드의 줄, 나가는 선과 사용자의 뜨는 정보에 적는 글자
import { describe, expect, it } from 'vitest'
import { FIRST_REGION_ID, type Architecture, type Connection, type RoutingPolicy } from '../sim/architecture'
import { readResult, type SimResult } from '../sim/step'
import { applyCommand } from '../edit/commands'
import { validateArchitecture } from '../sim/validate'
import { ONE_SECOND, run } from '../sim/testing'
import { regionOutage, routedRegions } from '../test/architectures'
import { destinationsOf, destinationRegionOf, routeAmountOf, routeRowsOf, userLinesOf, type RouteValue } from './routes'
import { tipOf } from './tips'

const after = (architecture: Architecture, seconds = 5): SimResult => readResult(run(architecture, seconds * ONE_SECOND))

function withConnections(architecture: Architecture, change: Readonly<Record<string, Partial<Connection>>>): Architecture {
  return { ...architecture, connections: architecture.connections.map((connection) => ({ ...connection, ...change[connection.id] })) }
}

const weighted = (seoul: number, virginia: number) => withConnections(routedRegions('weighted'), { 'c-to-seoul': { weight: seoul }, 'c-to-virginia': { weight: virginia } })
const without = (architecture: Architecture, ...ids: string[]): Architecture => ({
  ...architecture,
  elements: architecture.elements.filter(({ id }) => !ids.includes(id)),
  connections: architecture.connections.filter(({ id, from, to }) => ![id, from, to].some((gone) => ids.includes(gone))),
})
// 이름과 값 사이는 줄이 바뀌지 않는 빈칸이다. 견주기 쉽게 보통 빈칸으로
const plain = (text: string) => text.replaceAll('\u00a0', ' ')
const plainValue = (value: RouteValue): RouteValue => (value.type === 'latency' ? { ...value, text: value.text && plain(value.text) } : value.type === 'weighted' ? { ...value, share: plain(value.share) } : value)
const rowsOf = (architecture: Architecture) => routeRowsOf(architecture, 'dns').map(({ name, value }) => [name, plainValue(value)])

describe('SPEC-019 보기 — 카드의 리전마다의 줄', () => {
  it('견본은 검사를 통과하고, 지연 기반으로 돌리면 무너지는 곳이 없다', () => {
    expect(validateArchitecture(routedRegions())).toEqual([])
    expect(after(routedRegions(), 60).firstDown).toBeNull()
  })

  it('AC-10 지연 기반은 줄마다 사용자 위치마다의 지연이다. 같은 위치의 사용자가 여럿이어도 한 번만 적는다', () => {
    const expected = [
      ['서울', { type: 'latency', text: '한국 같은 곳 · 미국 동부 177ms' }],
      ['버지니아', { type: 'latency', text: '한국 177ms · 미국 동부 같은 곳' }],
    ]
    const architecture = routedRegions()
    expect(rowsOf(architecture)).toEqual(expected)
    const [korea, line] = [architecture.elements.find(({ id }) => id === 'korea'), architecture.connections[0]]
    if (korea === undefined) throw new Error('사용자가 없다')
    expect(rowsOf({ ...architecture, elements: [...architecture.elements, { ...korea, id: 'korea2' }], connections: [...architecture.connections, { ...line, id: 'c-korea2', from: 'korea2' }] })).toEqual(expected)
  })

  it('AC-10 이어진 사용자가 없으면 지연을 적지 않는다. 리전이 하나여도 이름이 있다', () => {
    const alone = without(routedRegions(), 'korea', 'us', 'virginia-alb', 'virginia-api', 'virginia-db')
    expect(rowsOf({ ...alone, regions: alone.regions.slice(0, 1) })).toEqual([['서울', { type: 'latency', text: null }]])
  })

  it('AC-10 가중치는 줄마다 가중치와 그 비율이고, 모두 0 이면 비율이 고르다', () => {
    const values = (seoul: number, virginia: number) => routeRowsOf(weighted(seoul, virginia), 'dns').map(({ value }) => plainValue(value))
    expect(values(60, 40)).toEqual([{ type: 'weighted', weight: 60, share: '60%' }, { type: 'weighted', weight: 40, share: '40%' }])
    expect(values(0, 0)).toEqual([{ type: 'weighted', weight: 0, share: '50%' }, { type: 'weighted', weight: 0, share: '50%' }])
    // 조금이라도 가면 0% 로 적지 않는다
    expect(values(255, 1)[1]).toEqual({ type: 'weighted', weight: 1, share: '1% 미만' })
    expect(values(255, 0)[1]).toEqual({ type: 'weighted', weight: 0, share: '0%' })
  })

  it('AC-10 장애 조치는 주 하나와 예비다. 고르지 않았으면 먼저 이은 쪽이 주다', () => {
    const architecture = routedRegions('failover')
    expect(rowsOf(architecture)).toEqual([['서울', { type: 'failover', primary: true }], ['버지니아', { type: 'failover', primary: false }]])
    expect(rowsOf(withConnections(architecture, { 'c-to-virginia': { primary: true } }))).toEqual([['서울', { type: 'failover', primary: false }], ['버지니아', { type: 'failover', primary: true }]])
  })

  it('AC-10 줄의 가는 양은 그 연결에 흐르는 양이다', () => {
    const amounts = (architecture: Architecture) => ['c-to-seoul', 'c-to-virginia'].map((id) => routeAmountOf(architecture, after(architecture), id))
    expect(amounts(routedRegions())).toEqual(['초당 300', '초당 200'])
    expect(amounts(weighted(100, 100))).toEqual(['초당 250', '초당 250'])
  })

  it('나가는 연결이 없으면 줄이 없다', () => {
    expect(rowsOf(without(routedRegions(), 'c-to-seoul', 'c-to-virginia'))).toEqual([])
  })
})

describe('SPEC-019 보기 — 뜨는 정보', () => {
  const linesOf = (policy: RoutingPolicy, id: string) => userLinesOf(routedRegions(policy), after(routedRegions(policy)), id)

  it('AC-11 나가는 연결에는 그 길로 가는 사용자마다 한 줄이고, 가지 않는 사용자는 없다', () => {
    expect(linesOf('latency', 'c-to-seoul')).toEqual(['한국 사용자 초당 300'])
    expect(linesOf('weighted', 'c-to-virginia')).toEqual(['한국 사용자 초당 150', '미국 사용자 초당 100'])
    expect(linesOf('failover', 'c-to-virginia')).toEqual([])
    expect(linesOf('latency', 'c-korea')).toEqual([])
    expect(linesOf('latency', 'c-seoul-api')).toEqual([])
  })

  it('AC-12 사용자의 가는 곳: 하나면 "서울 100%", 나뉘면 리전마다 몫을 적는다. 이름과 몫은 줄이 바뀌어도 떨어지지 않는다', () => {
    const goes = (architecture: Architecture, id = 'korea') => plain(destinationsOf(architecture, after(architecture), id) ?? '')
    expect(goes(routedRegions())).toBe('서울 100%')
    expect(goes(routedRegions(), 'us')).toBe('버지니아 100%')
    expect(goes(routedRegions('weighted'))).toBe('서울 50% · 버지니아 50%')
    expect(destinationsOf(routedRegions(), after(routedRegions()), 'korea')).toBe('서울\u00a0100%')
    expect(goes(weighted(60, 40))).toBe('서울 60% · 버지니아 40%')
  })

  it('AC-12 Route 53 둘에 이어진 사용자의 몫은 합쳐서 100% 다', () => {
    const architecture = routedRegions()
    const second = architecture.elements.flatMap((element) => (element.id === 'dns' ? [{ ...element, id: 'dns2' }] : []))
    const both = { ...architecture, elements: [...architecture.elements, ...second], connections: [...architecture.connections, { ...architecture.connections[0], id: 'c2', to: 'dns2' }, { ...architecture.connections[3], id: 'c3', from: 'dns2' }] }
    expect(plain(destinationsOf(both, after(both), 'korea') ?? '')).toBe('서울 50% · 버지니아 50%')
  })

  it('AC-12 SPEC-020 서울에 장애를 걸면 넘어간 뒤 "가는 곳"과 나가는 선의 사용자가 버지니아로 바뀐다. 카드의 비율은 적어 둔 값 그대로다', () => {
    const struck = applyCommand(routedRegions('weighted'), { type: 'setOutage', region: FIRST_REGION_ID, outage: { start: 10, length: 200 } }, 1)
    if (!struck.ok) throw new Error('장애를 걸지 못했다')
    const { architecture } = struck
    const goesAt = (seconds: number) => plain(destinationsOf(architecture, after(architecture, seconds), 'korea') ?? '')
    expect(goesAt(9)).toBe('서울 50% · 버지니아 50%')
    // 넘어가는 데 30초 × 3번 + TTL 60초
    const moved = after(architecture, 10 + 150 + 10)
    expect(plain(destinationsOf(architecture, moved, 'korea') ?? '')).toBe('버지니아 100%')
    expect(userLinesOf(architecture, moved, 'c-to-seoul')).toEqual([])
    expect(rowsOf(architecture)).toEqual([['서울', { type: 'weighted', weight: 100, share: '50%' }], ['버지니아', { type: 'weighted', weight: 100, share: '50%' }]])
  })

  it('AC-12 요소의 내용의 끝 줄이 "가는 곳"이고, Route 53 에 이어지지 않은 사용자에게는 없다', () => {
    const rows = (architecture: Architecture) => tipOf(architecture, after(architecture), 'korea')?.rows ?? []
    expect(rows(routedRegions()).at(-1)?.map(plain)).toEqual(['가는 곳', '서울 100%'])
    expect(rows(routedRegions()).map(([term]) => term)).toEqual(['보내는 양', '응답 시간', '오류율', '위치', '가는 곳'])
    expect(rows(without(routedRegions(), 'dns')).map(([term]) => term)).not.toContain('가는 곳')
    // 나가는 연결이 없는 Route 53 이면 갈 곳이 없다
    expect(rows(without(routedRegions(), 'c-to-seoul', 'c-to-virginia')).map(([term]) => term)).not.toContain('가는 곳')
  })
})

describe('SPEC-020 보기 — 리전의 건강함', () => {
  const amounts = (architecture: Architecture, seconds: number): string[] => {
    const result = after(architecture, seconds)
    return ['c-to-seoul', 'c-to-virginia'].map((id) => routeAmountOf(architecture, result, id))
  }

  it('AC-15 가는 양에 이어 적는다: 확인 중이면 실패한 확인의 수, 판정되면 "건강하지 않음". 건강하면 적지 않는다', () => {
    const architecture = regionOutage()
    expect(amounts(architecture, 59)).toEqual(['초당 300', '초당 200'])
    expect(amounts(architecture, 70)).toEqual(['초당 300 · 확인 중 0/3', '초당 200'])
    expect(amounts(architecture, 125)).toEqual(['초당 300 · 확인 중 2/3', '초당 200'])
    expect(amounts(architecture, 215)).toEqual(['초당 0 · 건강하지 않음', '초당 500'])
  })

  it('AC-15 나가는 연결이 가는 리전은 리전이 둘 이상일 때만 이름이 있다. Route 53 밖의 연결에는 없다', () => {
    const architecture = routedRegions()
    expect(destinationRegionOf(architecture, 'c-to-virginia')).toBe('버지니아')
    expect(destinationRegionOf(architecture, 'c-korea')).toBeNull()
    expect(destinationRegionOf({ ...architecture, regions: architecture.regions.slice(0, 1) }, 'c-to-seoul')).toBeNull()
  })
})
