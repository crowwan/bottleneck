// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { createConnection, type Architecture, type Connection } from '../sim/architecture'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
import { createElement, DEFAULT_CLUSTER } from '../sim/products'
import { connectionLinesOf, ENQUEUE_NOTE, DEQUEUE_NOTE, type ConnectionLine } from './connectionLines'
import { screenText } from './units'

function connectionOf(architecture: Architecture, id: string): Connection {
  const connection = architecture.connections.find((candidate) => candidate.id === id)
  if (!connection) throw new Error(`${id} 연결이 없다`)
  return connection
}

// 줄을 사람이 보는 모양으로: "레이블 값 단위", 설명은 글자 그대로, 지금 몫은 "몫 개수 비율"
function shown(lines: readonly ConnectionLine[]): string[] {
  return lines.map((line) => {
    if (line.type === 'note') return line.text
    if (line.type === 'share') return `몫 ${line.count}개 ${Math.round(line.share * 100)}%`
    return [line.label, screenText(line.value, line.unit), line.unit].filter(Boolean).join(' ')
  })
}

// 기준 예시의 ALB 에서 API 서버 셋으로 나가는 호출(c2, c8, c9)
const ALB_TO_THREE: Architecture = {
  duration: 300,
  cluster: DEFAULT_CLUSTER,
  elements: [
    ...BASELINE_ARCHITECTURE.elements,
    createElement('eks', { id: 'api2', name: 'API 서버 2', x: 400, y: 360 }),
    createElement('eks', { id: 'api3', name: 'API 서버 3', x: 400, y: 540 }),
  ],
  connections: [...BASELINE_ARCHITECTURE.connections, createConnection('c8', 'alb', 'api2'), createConnection('c9', 'alb', 'api3')],
}

describe('SPEC-003 설정 패널: 연결 — 방식마다의 줄', () => {
  it('AC-21 호출은 비율(%, 슬라이더)·타임아웃(초)·재시도(번) 세 줄', () => {
    const lines = connectionLinesOf(BASELINE_ARCHITECTURE, connectionOf(BASELINE_ARCHITECTURE, 'c7'))

    expect(shown(lines)).toEqual(['비율 100 %', '타임아웃 30 초', '재시도 0 번'])
    expect(lines.map((line) => (line.type === 'number' ? [line.field, line.slider] : line.type))).toEqual([
      ['share', 'percent'],
      ['timeout', null],
      ['retries', null],
    ])
  })

  it('AC-21 넣기는 비율(%, 슬라이더)과 "넣기에는 타임아웃·재시도가 없습니다" 한 줄', () => {
    expect(shown(connectionLinesOf(BASELINE_ARCHITECTURE, connectionOf(BASELINE_ARCHITECTURE, 'c5')))).toEqual([
      '비율 2 %',
      ENQUEUE_NOTE,
    ])
    expect(ENQUEUE_NOTE).toBe('넣기에는 타임아웃·재시도가 없습니다')
  })

  it('AC-21 꺼내기는 값 없이 "꺼내는 쪽이 자기 처리 한도만큼 가져갑니다" 한 줄', () => {
    expect(shown(connectionLinesOf(BASELINE_ARCHITECTURE, connectionOf(BASELINE_ARCHITECTURE, 'c6')))).toEqual([DEQUEUE_NOTE])
    expect(DEQUEUE_NOTE).toBe('꺼내는 쪽이 자기 처리 한도만큼 가져갑니다')
  })

  it('AC-21 로드 밸런서에서 나가는 호출은 비율 줄 아래에 지금 몫(나가는 호출 수와 이 연결의 몫)이 있다', () => {
    expect(shown(connectionLinesOf(ALB_TO_THREE, connectionOf(ALB_TO_THREE, 'c8')))).toEqual([
      '비율 100 %',
      '몫 3개 33%',
      '타임아웃 3 초',
      '재시도 0 번',
    ])
  })

  it('AC-21 지금 몫은 계산과 같이 비율의 합으로 나눈 값이다(비율을 바꾸면 몫이 따라 바뀐다)', () => {
    const halved: Architecture = {
      ...ALB_TO_THREE,
      connections: ALB_TO_THREE.connections.map((connection) => (connection.id === 'c2' ? { ...connection, share: 0.5 } : connection)),
    }
    // 0.5 : 1 : 1 → 20% · 40% · 40%
    expect(shown(connectionLinesOf(halved, connectionOf(halved, 'c2')))[1]).toBe('몫 3개 20%')
    expect(shown(connectionLinesOf(halved, connectionOf(halved, 'c9')))[1]).toBe('몫 3개 40%')
  })

  it('AC-21 로드 밸런서에서 나가는 호출이 하나뿐이어도 몫(100%)을 보인다. 로드 밸런서가 아닌 앞에서 나가는 호출에는 몫이 없다', () => {
    expect(shown(connectionLinesOf(BASELINE_ARCHITECTURE, connectionOf(BASELINE_ARCHITECTURE, 'c2')))[1]).toBe('몫 1개 100%')
    expect(connectionLinesOf(BASELINE_ARCHITECTURE, connectionOf(BASELINE_ARCHITECTURE, 'c3')).some((line) => line.type === 'share')).toBe(false)
  })

  it('값을 바꾸면 그 값만 바꾼 연결 값(비율·타임아웃·재시도) 통째로를 돌려준다', () => {
    const lines = connectionLinesOf(BASELINE_ARCHITECTURE, connectionOf(BASELINE_ARCHITECTURE, 'c7'))
    const changes = lines.flatMap((line) => (line.type === 'number' ? [line.change(line.field === 'retries' ? 2 : 0.5)] : []))

    expect(changes).toEqual([
      { share: 0.5, timeout: 30, retries: 0 },
      { share: 1, timeout: 0.5, retries: 0 },
      { share: 1, timeout: 30, retries: 2 },
    ])
  })
})
