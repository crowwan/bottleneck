// v0.2.0 의 계산(main a6e9502)이 낸 걸음마다의 결과. SPEC-010 AC-12 가 지금 계산과 견준다. 지금 코드로 다시 만들거나 고치지 않는다
// changes: EKS 컴퓨트마다 값이 바뀐 걸음과 그때의 [걸음, 도는 중, 뜨는 중, 자리 없음, 뜬 노드, 뜨는 중인 노드, 상태, 늘어날 것이 남아 있는가]. 적히지 않은 걸음은 앞의 것 그대로다
// totals: 요소마다 모든 걸음의 [나가는 양의 합, 대기열의 합]
export type RecordedRun = {
  readonly seconds: number
  readonly changes: Readonly<Record<string, ReadonlyArray<readonly [number, number, number, number, number, number, string, boolean]>>>
  readonly totals: Readonly<Record<string, readonly [number, number]>>
}

export const V02_RUNS = {
  // 기준 예시(초당 500)
  baseline: {
    seconds: 120,
    changes: {
      api: [
        [0, 16, 0, 0, 4, 0, 'ok', false],
      ],
    },
    totals: { user: [1200500, 0], alb: [1200000, 0], api: [1200000, 0], cache: [1200000, 0], db: [360000.00000000006, 0], queue: [24000, 0], worker: [24000, 0], ai: [24000, 0] },
  },
  // 기준 예시에 초당 3,000
  baselineBusy: {
    seconds: 120,
    changes: {
      api: [
        [0, 16, 0, 0, 4, 0, 'ok', false],
        [1, 16, 0, 0, 4, 0, 'down', false],
      ],
    },
    totals: { user: [7203000, 0], alb: [7200000, 0], api: [3202488.8888889686, 9500373.461888546], cache: [3202488.8888889686, 0], db: [960000, 89483.6587993859], queue: [36000, 1686665.5772533072], worker: [36000, 0], ai: [36000, 0] },
  },
  // 예시 "자동 확장하는 API"를 끝 값으로 10분까지
  autoscaleApi: {
    seconds: 600,
    changes: {
      api: [
        [0, 3, 0, 0, 1, 0, 'ok', true],
        [1200, 3, 0, 0, 1, 0, 'down', true],
        [1500, 3, 1, 3, 1, 1, 'down', true],
        [1800, 3, 1, 5, 1, 2, 'down', true],
        [2100, 4, 0, 5, 1, 2, 'down', true],
        [2700, 4, 4, 1, 2, 1, 'down', true],
        [3000, 4, 5, 0, 3, 0, 'down', true],
        [3300, 8, 1, 0, 3, 0, 'down', true],
        [3419, 8, 1, 0, 3, 0, 'warn', true],
        [3600, 9, 0, 0, 3, 0, 'ok', true],
        [10800, 3, 0, 0, 3, 0, 'ok', true],
        [10801, 3, 0, 0, 1, 0, 'ok', true],
      ],
    },
    totals: { user: [3420150, 0], alb: [3420000, 0], api: [2934000, 2290500], db: [2934000, 0] },
  },
  // 같은 예시를 노드 방식만 Cluster Autoscaler 로
  autoscaleApiClusterAutoscaler: {
    seconds: 600,
    changes: {
      api: [
        [0, 3, 0, 0, 1, 0, 'ok', true],
        [1200, 3, 0, 0, 1, 0, 'down', true],
        [1500, 3, 1, 3, 1, 0, 'down', true],
        [1600, 3, 1, 3, 1, 1, 'down', true],
        [1800, 3, 1, 5, 1, 2, 'down', true],
        [2100, 4, 0, 5, 1, 2, 'down', true],
        [4895, 4, 0, 5, 1, 2, 'ok', true],
        [5200, 4, 4, 1, 2, 1, 'ok', true],
        [5400, 4, 5, 0, 3, 0, 'ok', true],
        [5800, 8, 1, 0, 3, 0, 'ok', true],
        [6000, 9, 0, 0, 3, 0, 'ok', true],
        [10800, 3, 0, 0, 3, 0, 'ok', true],
      ],
    },
    totals: { user: [3420150, 0], alb: [3420000, 0], api: [2634000, 4076100], db: [2634000, 0] },
  },
  // 예시 "쉬다가 깨어나는 워커"를 끝 값으로 10분까지. EKS 둘이 저마다 제 노드를 가졌다
  idleWorker: {
    seconds: 600,
    changes: {
      api: [
        [0, 8, 0, 0, 2, 0, 'ok', false],
      ],
      worker: [
        [0, 0, 0, 0, 1, 0, 'ok', true],
        [1200, 0, 0, 0, 1, 0, 'down', true],
        [1800, 0, 1, 0, 1, 0, 'down', true],
        [2100, 0, 4, 1, 1, 1, 'down', true],
        [2400, 1, 3, 4, 1, 1, 'down', true],
        [2700, 4, 0, 4, 1, 1, 'warn', true],
        [3300, 4, 4, 0, 2, 0, 'warn', true],
        [3900, 8, 0, 0, 2, 0, 'warn', false],
        [4162, 8, 0, 0, 2, 0, 'ok', false],
        [9900, 0, 0, 0, 2, 0, 'ok', true],
        [9901, 0, 0, 0, 1, 0, 'ok', true],
      ],
    },
    totals: { user: [720000, 0], api: [720000, 0], queue: [720000, 38953130], worker: [720000, 0], db: [720000, 0] },
  },
} as const satisfies Record<string, RecordedRun>
