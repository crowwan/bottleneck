// 저장 형식 판 6 때의 계산(리전이 하나이고 지연이 없던 것, main a25aa00)이 낸 걸음마다의 결과. SPEC-018 AC-1 이 지금 계산과 견준다. 지금 코드로 다시 만들거나 고치지 않는다
// 적는 법은 recordRun.ts. 문서의 글자는 savedV6.ts
import type { ClusterRun, SourceTotals } from './recordRun'

export const V6_RUNS = {
  apiDb: {
    run: {
      seconds: 600,
      changes: [
        [0,"1:api4 2:api4 3:api4 4:api4 |","api:ok"],
      ],
      totals: {"user":[2400200,0],"alb":[2400000,0],"api":[2400000,0],"db":[2400000,0]},
    },
    sources: {"user":[960.0000000001959,0]},
  },
  cachedApi: {
    run: {
      seconds: 600,
      changes: [
        [0,"1:api4 2:api4 3:api4 4:api4 |","api:ok"],
      ],
      totals: {"user":[6000500,0],"alb":[6000000,0],"api":[6000000,0],"cache":[6000000,0],"db":[1800000.0000000002,0]},
    },
    sources: {"user":[815.9999999998851,0]},
  },
  asyncQueue: {
    run: {
      seconds: 600,
      changes: [
        [0,"1:api4 2:api4 3:api4 4:api4 |","api:ok"],
      ],
      totals: {"user":[6000500,0],"alb":[6000000,0],"api":[6000000,0],"cache":[6000000,0],"db":[1800000.0000000002,0],"queue":[120000,0],"worker":[120000,0],"ai":[120000,0]},
    },
    sources: {"user":[815.9999999998851,0]},
  },
  autoscaleApi: {
    run: {
      seconds: 600,
      changes: [
        [0,"1:api3 |","api:ok+"],
        [1200,"1:api3 |","api:down+"],
        [1500,"1:api3,api1+ 2~135.00: | api3","api:down+"],
        [1800,"1:api3,api1+ 2~135.00: 3~150.00: | api5","api:down+"],
        [2100,"1:api4 2~135.00: 3~150.00: | api5","api:down+"],
        [2700,"1:api4 2:api4+ 3~150.00: | api1","api:down+"],
        [3000,"1:api4 2:api4+ 3:api1+ |","api:down+"],
        [3300,"1:api4 2:api4 3:api1+ |","api:down+"],
        [3419,"1:api4 2:api4 3:api1+ |","api:warn+"],
        [3600,"1:api4 2:api4 3:api1 |","api:ok+"],
        [10800,"1:api3 2: 3: |","api:ok+"],
        [10801,"1:api3 |","api:ok+"],
      ],
      totals: {"user":[3420150,0],"alb":[3420000,0],"api":[2934000,2290500],"db":[2934000,0]},
    },
    sources: {"user":[7088.794999999366,810.0000000000286]},
  },
  idleWorker: {
    run: {
      seconds: 600,
      changes: [
        [0,"1:api4 2:api4 3: |","api:ok worker:ok+"],
        [1200,"1:api4 2:api4 3: |","api:ok worker:down+"],
        [1800,"1:api4 2:api4 3:worker1+ |","api:ok worker:down+"],
        [2100,"1:api4 2:api4 3:worker4+ 4~165.00: | worker1","api:ok worker:down+"],
        [2400,"1:api4 2:api4 3:worker1,worker3+ 4~165.00: | worker4","api:ok worker:down+"],
        [2700,"1:api4 2:api4 3:worker4 4~165.00: | worker4","api:ok worker:warn+"],
        [3300,"1:api4 2:api4 3:worker4 4:worker4+ |","api:ok worker:warn+"],
        [3900,"1:api4 2:api4 3:worker4 4:worker4 |","api:ok worker:warn"],
        [4162,"1:api4 2:api4 3:worker4 4:worker4 |","api:ok worker:ok"],
        [9900,"1:api4 2:api4 3: 4: |","api:ok worker:ok+"],
        [9901,"1:api4 2:api4 3: |","api:ok worker:ok+"],
      ],
      totals: {"user":[720000,0],"api":[720000,0],"queue":[720000,38953130],"worker":[720000,0],"db":[720000,0]},
    },
    sources: {"user":[719.9999999998287,0]},
  },
  sharedNodes: {
    run: {
      seconds: 600,
      changes: [
        [0,"1:api2,worker2 2:worker4 |","api:ok+ worker:ok"],
        [1200,"1:api2,worker2 2:worker4 |","api:down+ worker:ok"],
        [1500,"1:api2,worker2 2:worker4 3~135.00: | api4","api:down+ worker:ok"],
        [2700,"1:api2,worker2 2:worker4 3:api4+ |","api:down+ worker:ok"],
        [3300,"1:api2,worker2 2:worker4 3:api4 |","api:down+ worker:warn"],
        [3353,"1:api2,worker2 2:worker4 3:api4 |","api:ok+ worker:warn"],
        [3354,"1:api2,worker2 2:worker4 3:api4 |","api:ok+ worker:ok"],
        [10800,"1:api2,worker2 2:worker4 3: |","api:ok+ worker:ok"],
        [10801,"1:api2,worker2 2:worker4 |","api:ok+ worker:ok"],
      ],
      totals: {"user":[2850125,0],"alb":[2850000,0],"api":[2375999.999999988,1673905],"queue":[2375999.999999988,0],"worker":[2375999.999999988,0]},
    },
    sources: {"user":[6822.851250003463,948.000000000046]},
  },
  memoryWorker: {
    run: {
      seconds: 600,
      changes: [
        [0,"1:worker2 2:worker2 |","worker:ok+"],
        [1200,"1:worker2 2:worker2 |","worker:warn+"],
        [1500,"1:worker2 2:worker2 3~135.00: 4~135.00: | worker4","worker:warn+"],
        [1800,"1:worker2 2:worker2 3~135.00: 4~135.00: 5~150.00: | worker6","worker:warn+"],
        [2571,"1:worker2 2:worker2 3~135.00: 4~135.00: 5~150.00: | worker6","worker:down+"],
        [2700,"1:worker2 2:worker2 3:worker2+ 4:worker2+ 5~150.00: | worker2","worker:down+"],
        [3000,"1:worker2 2:worker2 3:worker2+ 4:worker2+ 5:worker2+ |","worker:down+"],
        [3300,"1:worker2 2:worker2 3:worker2 4:worker2 5:worker2+ |","worker:warn+"],
        [3600,"1:worker2 2:worker2 3:worker2 4:worker2 5:worker2 |","worker:warn"],
        [5317,"1:worker2 2:worker2 3:worker2 4:worker2 5:worker2 |","worker:ok"],
        [11100,"1:worker2 2:worker2 3: 4: 5: |","worker:ok+"],
        [11101,"1:worker2 2:worker2 |","worker:ok+"],
      ],
      totals: {"user":[5700250,0],"intake":[5700000,0],"queue":[5700000.000000165,118836925],"worker":[5700000.000000165,0]},
    },
    sources: {"user":[2400.000000000008,0]},
  },
  storedCurrent: {
    run: {
      seconds: 600,
      changes: [
        [0,"1:api8 2: |","api:ok worker:ok+"],
        [1200,"1:api8 2: |","api:ok worker:down+"],
        [1800,"1:api8 2:worker1+ |","api:ok worker:down+"],
        [2100,"1:api8 2:worker5+ |","api:ok worker:down+"],
        [2400,"1:api8 2:worker1,worker7+ |","api:ok worker:down+"],
        [2700,"1:api8 2:worker5,worker3+ |","api:ok worker:warn+"],
        [3000,"1:api8 2:worker8 |","api:ok worker:warn"],
        [3675,"1:api8 2:worker8 |","api:ok worker:ok"],
        [9600,"1:api8 2: |","api:ok worker:ok+"],
      ],
      totals: {"user":[720000,0],"api":[720000,0],"queue":[720000,28912500],"worker":[720000,0],"db":[720000,0]},
    },
    sources: {"user":[719.9999999998287,0]},
  },
} as const satisfies Record<string, { readonly run: ClusterRun; readonly sources: SourceTotals }>
