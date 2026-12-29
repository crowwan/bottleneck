// SPEC-024 AC-17 고른 Deployment 의 그래프에 깔리는 배포의 구간과 적어 둔 시작
import { act, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { setLanguage } from '../language/language'
import { compute, db } from '../sim/testing'
import { ElementGraph } from './ElementGraph'
import type { ElementData, RolloutData } from './graphData'
import { plannedStartOf, rolloutDataOf } from './rolloutBand'

const DATA: ElementData = {
  axis: { start: 0, end: 300, ticks: [0, 60, 120, 180, 240, 300] },
  picked: { kind: 'load', max: 1000, incoming: [[0, 700], [200, 700]], limit: [[0, 800], [200, 800]], behind: [] },
  nodeUps: [],
}

const show = (rollout?: RolloutData, change: Partial<ElementData> = {}) => render(<ElementGraph label="요소 그래프" data={{ ...DATA, ...change, rollout }} now={null} />)
const graph = () => screen.getByRole('img', { name: '요소 그래프' })
// 면과 선에는 역할이 없어 클래스로 찾는다
const bands = () => [...graph().querySelectorAll<HTMLElement>('.graph-rollout')]
const starts = () => [...graph().querySelectorAll<HTMLElement>('.graph-rollout-start')]

describe('SPEC-024 요소 그래프의 배포', () => {
  it('AC-17 배포의 구간이 그 시각의 자리에 선보다 뒤에 깔리고 글자는 "배포" 하나다', () => {
    show({ spans: [{ from: 60, to: 150 }], planned: null })
    expect(bands().map(({ style }) => [style.left, style.width])).toEqual([['20%', '30%']])
    expect(screen.getAllByText('배포')).toHaveLength(1)
    expect(bands()[0].compareDocumentPosition(graph().querySelector('.graph-lane') ?? document.body)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(starts()).toHaveLength(0)
  })

  it('AC-17 배포가 여럿이어도 글자는 앞의 것에 하나이고, 앞의 것이 축 밖으로 밀리면 다음 것에 있다', () => {
    const spans = [{ from: 60, to: 90 }, { from: 120, to: 150 }]
    const { unmount } = show({ spans, planned: null })
    expect(bands().map((band) => [band.style.left, band.textContent])).toEqual([['40%', ''], ['20%', '배포']])
    unmount()
    show({ spans, planned: null }, { axis: { start: 100, end: 400, ticks: [] } })
    expect(bands().map(({ textContent }) => textContent)).toEqual(['배포'])
  })

  it('AC-17 글자는 선이 바닥 가까이를 지나면 칸의 위로 간다', () => {
    show({ spans: [{ from: 60, to: 150 }], planned: null })
    expect(bands()[0].dataset.word).toBe('bottom')
    show({ spans: [{ from: 60, to: 150 }], planned: null }, { picked: { kind: 'load', max: 1000, incoming: [[0, 100], [200, 100]], limit: [], behind: [] } })
    expect(document.querySelectorAll<HTMLElement>('.graph-rollout')[1].dataset.word).toBe('top')
  })

  it('AC-17 돌리기 전에는 적어 둔 시작에 세로 점선 하나이고 글자는 없다', () => {
    show({ spans: [], planned: 60 }, { picked: { kind: 'load', max: 0, incoming: [], limit: [], behind: [] } })
    expect(starts().map(({ style }) => style.left)).toEqual(['20%'])
    expect(bands()).toHaveLength(0)
    expect(screen.queryByText('배포')).toBeNull()
  })

  it('AC-20 언어를 바꾸면 구간의 글자도 바뀐다', () => {
    show({ spans: [{ from: 60, to: 150 }], planned: null })
    act(() => setLanguage('en'))
    expect(bands()[0]).toHaveTextContent('Rollout')
  })
})

describe('SPEC-024 요소 그래프의 배포 — 그릴 값', () => {
  const RECORD = { from: 60, to: 95, failed: 10 }

  it('AC-17 적어 둔 시작은 그 시각이 올 때까지만 있다. 0초는 돌리기 전에만이다', () => {
    expect([0, 30, 59, 60, 100].map((now) => rolloutDataOf([], 60, now)?.planned)).toEqual([60, 60, 60, undefined, undefined])
    expect([0, 1].map((now) => rolloutDataOf([], 0, now)?.planned)).toEqual([0, undefined])
    expect(rolloutDataOf([RECORD], 60, 95)).toEqual({ spans: [{ from: 60, to: 95 }], planned: null })
    expect(rolloutDataOf([RECORD], 120, 95)).toEqual({ spans: [{ from: 60, to: 95 }], planned: 120 }) // 단추로 먼저 건 것
  })

  it('AC-17 적어 둔 시작은 배포를 켠 Deployment 에만 있다', () => {
    const rollout = { enabled: true, start: 60, maxSurge: 25, maxUnavailable: 25 }
    expect(plannedStartOf(compute('api', { rollout }))).toBe(60)
    expect(plannedStartOf(compute('api', { rollout: { ...rollout, enabled: false } }))).toBeNull()
    expect(plannedStartOf(compute('fn', {}, 'lambda'))).toBeNull()
    expect(plannedStartOf(db('db'))).toBeNull()
  })
})
