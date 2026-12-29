// 저장 형식 판 10 때의 계산(배포가 없던 것, main 7082b9e)이 낸 걸음마다의 결과. SPEC-024 AC-12 가 지금 계산과 견준다. 지금 코드로 다시 만들거나 고치지 않는다
// 적는 법은 recordRun.ts. 문서의 글자는 savedV10.ts
import type { ClusterRun, SourceTotals } from './recordRun'

export const V10_RUNS = {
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
        [10800,"1:api3,api1+ 2:api4+ 3:api1+ |","api:ok+"],
        [10900,"1:api3 2: 3: |","api:ok+"],
        [10901,"1:api3 |","api:ok+"],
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
        [2200,"1:api4 2:api4 3:worker1+,worker3+ 4~165.00: | worker1","api:ok worker:down+"],
        [2400,"1:api4 2:api4 3:worker1,worker3+ 4~165.00: | worker4","api:ok worker:down+"],
        [2700,"1:api4 2:api4 3:worker4 4~165.00: | worker4","api:ok worker:warn+"],
        [3300,"1:api4 2:api4 3:worker4 4:worker4+ |","api:ok worker:warn+"],
        [3900,"1:api4 2:api4 3:worker4 4:worker4 |","api:ok worker:warn"],
        [4162,"1:api4 2:api4 3:worker4 4:worker4 |","api:ok worker:ok"],
        [9900,"1:api4 2:api4 3:worker4+ 4:worker4+ |","api:ok worker:ok+"],
        [10000,"1:api4 2:api4 3: 4: |","api:ok worker:ok+"],
        [10001,"1:api4 2:api4 3: |","api:ok worker:ok+"],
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
        [10800,"1:api2,worker2 2:worker4 3:api4+ |","api:ok+ worker:ok"],
        [10900,"1:api2,worker2 2:worker4 3: |","api:ok+ worker:ok"],
        [10901,"1:api2,worker2 2:worker4 |","api:ok+ worker:ok"],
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
        [11100,"1:worker2 2:worker2 3:worker2+ 4:worker2+ 5:worker2+ |","worker:ok+"],
        [11200,"1:worker2 2:worker2 3: 4: 5: |","worker:ok+"],
        [11201,"1:worker2 2:worker2 |","worker:ok+"],
      ],
      totals: {"user":[5700250,0],"intake":[5700000,0],"queue":[5700000.000000165,118836925],"worker":[5700000.000000165,0]},
    },
    sources: {"user":[2400.000000000008,0]},
  },
  twoRegions: {
    run: {
      seconds: 600,
      changes: [
        [0,"1:seoul-api4 2:seoul-api4 |","seoul-api:ok virginia-api:ok"],
      ],
      totals: {"korea":[3600300,0],"us":[2400200,0],"dns":[6000000,0],"seoul-alb":[3600000,0],"seoul-api":[3600000,0],"seoul-db":[3600000,0],"virginia-alb":[2400000,0],"virginia-api":[2400000,0],"virginia-db":[2400000,0]},
    },
    sources: {"korea":[960.0000000001959,0],"us":[960.0000000001959,0]},
  },
  regionOutage: {
    run: {
      seconds: 600,
      changes: [
        [0,"1:seoul-api4 2:seoul-api4 |","seoul-api:ok virginia-api:ok+"],
        [3320,"1:seoul-api4 2:seoul-api4 |","seoul-api:ok virginia-api:warn+"],
        [3800,"1:seoul-api4 2:seoul-api4 |","seoul-api:ok virginia-api:down+"],
        [4599,"1:seoul-api4 2:seoul-api4 |","seoul-api:ok virginia-api:warn+"],
        [4800,"1:seoul-api4 2:seoul-api4 |","seoul-api:ok virginia-api:ok+"],
      ],
      totals: {"korea":[3600300,0],"us":[2400200,0],"dns":[6000000,0],"seoul-alb":[359700,0],"seoul-api":[359700,0],"seoul-db":[359700,0],"virginia-alb":[4920150,0],"virginia-api":[4920150,481834.99999999994],"virginia-db":[4920150,0]},
    },
    sources: {"korea":[3229.6774460569886,2400.5],"us":[1962.1919642851976,0]},
  },
  storedCurrent: {
    run: {
      seconds: 600,
      changes: [
        [0,"1:api3 |","api:ok+ worker:ok+ usApi:ok"],
        [600,"1:api2,api1+ |","api:ok+ worker:ok+ usApi:ok"],
        [780,"1:api2 |","api:ok+ worker:ok+ usApi:ok"],
        [1200,"1:api2 |","api:down+ worker:down+ usApi:ok"],
        [1500,"1:api2,api2+ 2~125.00: | api2","api:down+ worker:down+ usApi:ok"],
        [1800,"1:api2,api2+ 2~125.00: 3~140.00: | api6 worker1","api:down+ worker:down+ usApi:ok"],
        [1890,"1:api4 2~125.00: 3~140.00: | api6 worker1","api:down+ worker:down+ usApi:ok"],
        [1900,"1:api4 2~125.00: 3~140.00: | api6 worker1","api:ok worker:ok usApi:ok"],
        [2500,"1:api4 2:api4+ 3~140.00: | api2 worker1","api:down+ worker:down+ usApi:ok"],
        [2700,"1:api4 2:api4+ 3~140.00: 4~155.00: | api2 worker5","api:down+ worker:down+ usApi:ok"],
        [2800,"1:api4 2:api4+ 3:api2+,worker1+ 4~155.00: | worker4","api:down+ worker:down+ usApi:ok"],
        [2890,"1:api4 2:api4 3:api2+,worker1+ 4~155.00: | worker4","api:down+ worker:down+ usApi:ok"],
        [3000,"1:api4 2:api4 3:api2+,worker1+ 4~155.00: | worker4 api2 worker3","api:down+ worker:down+ usApi:ok"],
        [3081,"1:api4 2:api4 3:api2+,worker1+ 4~155.00: | worker4 api2 worker3","api:warn+ worker:down+ usApi:ok"],
        [3100,"1:api4 2:api4 3:api2+,worker1+ 4:worker2+,api1+ | worker2 api1 worker3","api:warn+ worker:down+ usApi:ok"],
        [3190,"1:api4 2:api4 3:api2,worker1+ 4:worker2+,api1+ | worker2 api1 worker3","api:ok+ worker:down+ usApi:ok"],
        [3300,"1:api4 2:api4 3:api2,worker1 4:worker2+,api1+ | worker2 api1 worker3","api:ok+ worker:down+ usApi:ok"],
        [3490,"1:api4 2:api4 3:api2,worker1 4:worker2+,api1 | worker2 api1 worker3","api:ok worker:down+ usApi:ok"],
        [3600,"1:api4 2:api4 3:api2,worker1 4:worker2,api1 | worker2 api1 worker3","api:ok worker:down usApi:ok"],
        [3900,"1:api4 2:api4 3:api2,worker1 4:worker2,api1+ | worker5","api:ok+ worker:down usApi:ok"],
        [4080,"1:api4 2:api4 3:api2,worker1 4:worker2 | worker5","api:ok+ worker:down usApi:ok"],
        [4200,"1:api2,api2+ 2:api4+ 3:api2+,worker1 4:worker2 | worker5","api:ok+ worker:down+ usApi:ok"],
        [4380,"1:api2,worker1+ 2:worker2+ 3:worker1,worker1+ 4:worker2 | worker1","api:ok+ worker:down+ usApi:ok"],
        [4880,"1:api2,worker1 2:worker2 3:worker2 4:worker2 | worker1","api:ok+ worker:warn usApi:ok"],
        [5433,"1:api2,worker1 2:worker2 3:worker2 4:worker2 | worker1","api:ok+ worker:ok usApi:ok"],
        [5700,"1:api2,worker1+ 2:worker2+ 3:worker2+ 4:worker2+ |","api:ok+ worker:ok+ usApi:ok"],
        [5984,"1:api2 2: 3: 4: |","api:ok+ worker:ok+ usApi:ok"],
        [6124,"1:api2 |","api:ok+ worker:ok+ usApi:ok"],
      ],
      totals: {"user":[2160000,0],"alb":[1620000,0],"api":[1068333.3333333284,1908035.0000000123],"queue":[1068333.3333333514,97367728.33333574],"worker":[1068333.3333333514,0],"us":[2400200,0],"usApi":[2400000,0]},
    },
    sources: {"user":[3967.4718749995054,1212.9629629629535],"us":[719.9999999998287,0]},
  },
} as const satisfies Record<string, { readonly run: ClusterRun; readonly sources: SourceTotals }>
