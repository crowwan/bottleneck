// 그래프 견본의 값. 부하 테스트(LoadSections)와 클러스터(ClusterSections)의 견본이 같이 쓴다
import type { GraphAxis, GraphData, GraphMarkerData, GraphPoint, LegendItem } from '../graph/graphData'

export const GRAPH_LABEL = '시간에 따른 트래픽과 응답 시간'
const AXIS: GraphAxis = { start: 0, end: 300, ticks: [0, 60, 120, 180, 240, 300] }

// "갑자기", 꼭대기 1,200, 2:15 까지 돈 것
export const NOW = 135
export const TRAFFIC: readonly GraphPoint[] = [[0, 300], [59, 300], [60, 1200], [NOW, 1200]]
export const TRAFFIC_ONLY: GraphData = {
  axis: AXIS,
  max: 1500,
  traffic: TRAFFIC,
  upcoming: [[NOW, 1200], [240, 1200], [240, 300], [300, 300]],
  picked: null,
  response: { lines: [[[0, 0.06], [NOW, 0.06]]], max: 3.5, down: [] },
  nodeUps: [],
}
export const RESPONSE: readonly GraphPoint[] = [[0, 0.06], [59, 0.06], [64, 1.4], [72, 3], [NOW, 3]]
// API 서버를 골랐을 때: 1:00 부터 못 따라가고 개수가 15초마다 는다. 따라잡지 못한 채 무너져 있다
export const PICKED: GraphData = {
  ...TRAFFIC_ONLY,
  picked: {
    kind: 'load',
    incoming: TRAFFIC,
    limit: [[0, 500], [90, 600], [105, 700], [120, 900], [NOW, 1000]],
    behind: [{ from: 59, to: NOW }],
  },
  response: { lines: [RESPONSE], max: 3.5, down: [{ from: 60, to: NOW }] },
}
export const TRAFFIC_NOW: GraphMarkerData = { at: NOW, rate: ['초당 1,200'], response: '응답 60ms', down: false }
export const PICKED_NOW: GraphMarkerData = { at: NOW, rate: ['초당 1,200', '처리 한도 1,000 · 개수 10+2'], response: '응답 3.0초 · 오류 20%', down: true }

export const TRAFFIC_LEGEND: readonly LegendItem[] = [
  { line: 'traffic', label: '트래픽' },
  { line: 'upcoming', label: '올 모양' },
]
export const PICKED_LEGEND: readonly LegendItem[] = [
  ...TRAFFIC_LEGEND,
  { line: 'incoming', label: '들어오는 양' },
  { line: 'limit', label: '처리 한도' },
  { line: 'behind', label: '못 따라간 동안' },
]

