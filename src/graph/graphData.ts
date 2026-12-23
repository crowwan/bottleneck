// 그래프가 그릴 값의 타입(SPEC-005 "그래프 띠"). 그래프 부품은 이 값만 받고 계산·아키텍처를 모른다.
// 시각은 모두 계산의 시각(초), 값은 화면 단위로 바꾸지 않은 수다(양은 초당, 쌓인 것은 건, 응답 시간은 초).
// 이름표의 글자만 받는 쪽이 만들어 준다(숫자 표기는 src/display 가 기준)

// 점 하나: (시각, 값). 목록은 시각 순서
export type GraphPoint = readonly [at: number, value: number]

// 시각의 구간(못 따라간 동안, 먼저 무너진 곳이 있는 동안). to 는 그친 시각, 아직 그치지 않았으면 마지막 점의 시각
export type GraphSpan = { readonly from: number; readonly to: number }

// 노드가 뜬 시각의 표시(SPEC-006). 글자("노드 2")가 앞의 것과 겹치면 받는 쪽이 null 로 주고, 선만 긋는다.
// side 는 글자가 놓이는 쪽(선만 그을 때는 쓰지 않는다)
export type GraphNodeUp = { readonly at: number; readonly label: string | null; readonly side: 'left' | 'right' }

// 시간 축: 왼쪽 끝과 오른쪽 끝의 시각, 눈금의 시각. 시험 길이를 넘어 도는 동안은 받는 쪽이 셋을 함께 민다
export type GraphAxis = { readonly start: number; readonly end: number; readonly ticks: readonly number[] }

// 고른 요소에 따라 위 칸에 더 그리는 것
export type PickedLines =
  // 처리량이 있는 요소. 처리 한도가 없는 요소는 limit·behind 가 빈 목록
  | {
      readonly kind: 'load'
      readonly incoming: readonly GraphPoint[] // 들어오는 양. 같은 시각의 점은 하나
      readonly limit: readonly GraphPoint[] // 처리 한도. 다음 점까지 그 값인 계단으로 그린다
      readonly behind: readonly GraphSpan[] // 못 따라간 동안. 이 안에서 들어오는 양이 한도 위인 곳만 칠한다
    }
  // 큐. 단위가 달라 제 눈금(max)을 갖는다
  | { readonly kind: 'queue'; readonly waiting: readonly GraphPoint[]; readonly max: number }

// 그래프의 선과 면. 새 점이 들어오거나 올 모양이 바뀔 때만 새 객체로 준다(같은 객체면 선을 다시 그리지 않는다)
export type GraphData = {
  readonly axis: GraphAxis
  readonly max: number // 위 칸(초당 양) 세로 눈금의 끝. 여유를 더한 값. 0 이면 선이 바닥에 붙는다
  readonly traffic: readonly GraphPoint[] // 트래픽, 지난 것
  readonly upcoming: readonly GraphPoint[] // 올 모양, 지금부터 축 끝까지. 바로 뛰는 곳은 같은 시각의 점 둘
  readonly picked: PickedLines | null
  readonly response: {
    readonly lines: ReadonlyArray<readonly GraphPoint[]> // 값이 없는 때(보내는 요청이 없음)에서 끊긴 선들
    readonly max: number // 아래 칸 세로 눈금의 끝
    readonly down: readonly GraphSpan[] // 먼저 무너진 곳이 있는 동안
  }
  readonly nodeUps: readonly GraphNodeUp[] // 고른 컴퓨트의 노드가 뜬 시각(SPEC-006). 표시할 것이 없으면 빈 목록
  // 앞 시험의 선(SPEC-008): 고른 요소의 앞 시험 처리 한도(계단), 큐면 쌓인 것. picked 와 같은 눈금이고 picked 가 없으면 그리지 않는다.
  // 축 밖의 점은 보이지 않는다(앞 시험이 더 길었으면 지금 축에 드는 데까지). 없으면 주지 않는다
  readonly previous?: readonly GraphPoint[]
}

// 못 따라간 동안의 길이(초, SPEC-008 띠의 머리). previous 는 앞 시험의 길이, 앞 시험이 없거나 그 요소가 없었으면 null
export type BehindTime = { readonly now: number; readonly previous: number | null }

// 범례 한 항목: 그래프의 어느 선인가와 그 이름
export type LegendItem = { readonly line: 'traffic' | 'upcoming' | 'incoming' | 'limit' | 'behind' | 'waiting' | 'previous'; readonly label: string }

// 세로 선 하나와 그 옆 이름표. 지금 선과 포인터 선이 같은 모양을 쓴다
export type GraphMarkerData = {
  readonly at: number
  readonly rate: readonly string[] // 위 칸의 글자, 한 줄에 하나. 첫 줄이 굵다("초당 1,200", "처리 한도 1,000 · 파드 10+2", "Pending 2")
  readonly response: string | null // 아래 칸의 글자("응답 3.0초 · 오류 20%"). 지나지 않은 시각이면 null
  readonly down: boolean // 먼저 무너진 곳이 있는 때인가(아래 칸 글자가 빨강)
}
