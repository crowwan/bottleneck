// 그래프 견본의 값. 부하 테스트(LoadSections) · 클러스터(ClusterSections) · 확장 방식(ScaleSections) · 뜬 화면 틀(FloatingSections)의 견본이 같이 쓴다
import type { ElementData, GraphAxis, GraphMarkerData, GraphPoint, OverviewData } from '../graph/graphData'

export const OVERVIEW_LABEL = '시간에 따른 트래픽과 응답 시간'
export const ELEMENT_LABEL = '시간에 따른 들어오는 양과 처리 한도'
export const AXIS: GraphAxis = { start: 0, end: 300, ticks: [0, 60, 120, 180, 240, 300] }

// "갑자기", 꼭대기 1,200, 2:15 까지 돈 것
export const NOW = 135
export const TRAFFIC: readonly GraphPoint[] = [[0, 300], [59, 300], [60, 1200], [NOW, 1200]]
export const FINE: OverviewData = {
  axis: AXIS,
  max: 1500,
  traffic: TRAFFIC,
  upcoming: [[NOW, 1200], [240, 1200], [240, 300], [300, 300]],
  response: { lines: [[[0, 0.06], [NOW, 0.06]]], max: 3.5, down: [] },
}
export const RESPONSE: readonly GraphPoint[] = [[0, 0.06], [59, 0.06], [64, 1.4], [72, 3], [NOW, 3]]
// 1:00 부터 무너져 있다
export const BROKEN: OverviewData = { ...FINE, response: { lines: [RESPONSE], max: 3.5, down: [{ from: 60, to: NOW }] } }
export const FINE_NOW: GraphMarkerData = { at: NOW, rate: [{ line: 'traffic', text: '트래픽' }, { line: 'upcoming', text: '올 모양' }], response: '응답 60ms', down: false }
export const BROKEN_NOW: GraphMarkerData = { ...FINE_NOW, response: '응답 3.0초 · 오류 20%', down: true }

// API 서버를 골랐을 때: 1:00 부터 못 따라가고 개수가 15초마다 는다. 따라잡지 못한 채 무너져 있다
export const ELEMENT: ElementData = {
  axis: AXIS,
  picked: {
    kind: 'load',
    max: 1500,
    incoming: TRAFFIC,
    limit: [[0, 500], [90, 600], [105, 700], [120, 900], [NOW, 1000]],
    behind: [{ from: 59, to: NOW }],
  },
  nodeUps: [],
}
export const ELEMENT_NOW: GraphMarkerData = { at: NOW, rate: [{ line: 'incoming', text: '들어오는 양' }, { line: 'limit', text: '처리 한도' }], response: null, down: false }
export const PREVIOUS_NOW: GraphMarkerData = { ...ELEMENT_NOW, rate: [...ELEMENT_NOW.rate, { line: 'previous', text: '앞 시험' }] }
