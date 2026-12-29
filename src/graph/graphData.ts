// 그래프가 그릴 값의 타입(SPEC-005 "그래프 띠", SPEC-014 "그래프"). 기록 하나에서 둘을 만든다: 시험 전체(OverviewData)와 고른 요소(ElementData). 그래프 부품은 이 값만 받고 계산·아키텍처를 모른다.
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

// 시험 전체: 트래픽과 응답 시간. 그래프 판 · 작은 그래프 · 좁은 화면의 그래프 띠가 그린다. 고른 것과 상관없다.
// 새 점이 들어오거나 올 모양이 바뀔 때만 새 객체로 준다(같은 객체면 선을 다시 그리지 않는다)
export type OverviewData = {
  readonly axis: GraphAxis
  readonly max: number // 위 칸(초당 양) 세로 눈금의 끝. 여유를 더한 값. 0 이면 선이 바닥에 붙는다
  readonly traffic: readonly GraphPoint[] // 트래픽, 지난 것
  readonly upcoming: readonly GraphPoint[] // 올 모양, 지금부터 축 끝까지. 바로 뛰는 곳은 같은 시각의 점 둘
  readonly response: {
    readonly lines: ReadonlyArray<readonly GraphPoint[]> // 값이 없는 때(보내는 요청이 없음)에서 끊긴 선들
    readonly max: number // 아래 칸 세로 눈금의 끝
    readonly down: readonly GraphSpan[] // 먼저 무너진 곳이 있는 동안
  }
  readonly outage?: OutageData // 리전의 장애(SPEC-020). 장애를 건 리전이 없으면 주지 않는다
}

// 리전의 장애(SPEC-020). 두 리전에 걸 수 있어 목록이고 순서는 상관없다. 축 밖의 것은 그리는 쪽이 자른다
export type OutageData = {
  readonly spans: readonly GraphSpan[] // 장애의 구간. "끝까지"면 to 는 Infinity(시험의 끝을 넘겨 돌아도 끝나지 않는다). 돌리기 전에도 준다
  readonly marks: readonly OutageMark[] // 세로선. 돌리기 전이거나 일어나지 않으면(시험의 끝 뒤도) 넣지 않는다
}

// 장애의 세로선 하나: 판정 · 다 넘어감 · 다시 건강함 · 다 돌아옴. checks 는 판정에 이른 상태 확인의 번 수(실패 임계값)
export type OutageMark =
  | { readonly kind: 'judged' | 'healthy'; readonly at: number; readonly checks: number }
  | { readonly kind: 'moved' | 'returned'; readonly at: number }

// 고른 요소의 선. max 는 세로 눈금의 끝(앞 시험의 선까지 담는다)
export type PickedLines =
  // 처리량이 있는 요소. 처리 한도가 없는 요소는 limit·behind 가 빈 목록
  | {
      readonly kind: 'load'
      readonly max: number
      readonly incoming: readonly GraphPoint[] // 들어오는 양. 같은 시각의 점은 하나
      readonly limit: readonly GraphPoint[] // 처리 한도. 다음 점까지 그 값인 계단으로 그린다
      readonly behind: readonly GraphSpan[] // 못 따라간 동안. 이 안에서 들어오는 양이 한도 위인 곳만 칠한다
    }
  | { readonly kind: 'queue'; readonly max: number; readonly waiting: readonly GraphPoint[] }

// 고른 요소 하나(카드의 요소 그래프). 새 점이 들어오거나 고른 요소가 바뀔 때만 새 객체로 준다
export type ElementData = {
  readonly axis: GraphAxis
  readonly picked: PickedLines
  readonly nodeUps: readonly GraphNodeUp[] // 고른 컴퓨트의 노드가 뜬 시각(SPEC-006). 표시할 것이 없으면 빈 목록
  readonly rollout?: RolloutData // 고른 Deployment 의 배포(SPEC-024). 보일 것이 없으면 주지 않는다
  // 앞 시험의 선(SPEC-008): 앞 시험의 처리 한도(계단), 큐면 쌓인 것. picked 와 같은 눈금이다.
  // 축 밖의 점은 보이지 않는다(앞 시험이 더 길었으면 지금 축에 드는 데까지). 없으면 주지 않는다
  readonly previous?: readonly GraphPoint[]
}

// 고른 Deployment 의 배포(SPEC-024). 축 밖의 것은 그리는 쪽이 자른다
export type RolloutData = {
  readonly spans: readonly GraphSpan[] // 한 배포의 구간, 시작한 차례
  readonly planned: number | null // 적어 둔 시작. 그 시각이 지났거나 배포를 켜지 않았으면 null
}

// 못 따라간 동안의 길이(초, SPEC-008). previous 는 앞 시험의 길이, 앞 시험이 없거나 그 요소가 없었으면 null
export type BehindTime = { readonly now: number; readonly previous: number | null }

// 이름이 있는 선. 이름 앞의 견본(LineKey)을 그래프와 같은 모양으로 그린다
export type NamedLine = 'traffic' | 'upcoming' | 'incoming' | 'limit' | 'behind' | 'waiting' | 'previous'

// 이름표의 한 줄. line 이 있으면 그 선의 이름이라 견본이 붙는다
export type LabelLine = { readonly line?: NamedLine; readonly text: string }

// 세로 선 하나와 그 옆 이름표. 지금 선과 포인터 선이 같은 모양을 쓴다
export type GraphMarkerData = {
  readonly at: number
  readonly rate: readonly LabelLine[] // 위 칸의 글자, 한 줄에 하나
  readonly response: string | null // 아래 칸의 글자("응답 3.0초 · 오류 20%"). 아래 칸이 없거나 지나지 않은 시각이면 null
  readonly down: boolean // 먼저 무너진 곳이 있는 때인가(아래 칸 글자가 빨강)
}
