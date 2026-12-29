// 앱이 실제로 쓴 저장 형식 판 10 의 글자. SPEC-024 AC-12 가 이 글자가 앞 판과 같은 결과로 열리는지 본다.
// 형식을 판 11 로 바꾸기 전의 main(7082b9e)의 serializeArchitecture 와 saveWorkspace 로 뽑았다. 지금 코드로 다시 만들거나 고치지 않는다

// 내보낸 파일: 예시 아홉
export const V10_EXAMPLE_TEXTS = {
  apiDb: `{
  "version": 10,
  "name": "API 서버 + DB",
  "duration": 300,
  "regions": [
    {
      "cluster": {
        "nodes": {
          "callInterval": 1,
          "emptyWait": 0,
          "instanceType": "m7g.large",
          "max": 10,
          "method": "karpenter",
          "min": 1,
          "startupTime": 60
        }
      },
      "code": "ap-northeast-2",
      "id": "r0"
    }
  ],
  "elements": [
    {
      "id": "user",
      "kind": "source",
      "name": "사용자",
      "product": "user",
      "settings": {
        "location": "korea",
        "requestsPerSecond": 200,
        "shape": "flat"
      },
      "x": 0,
      "y": 0
    },
    {
      "id": "alb",
      "kind": "loadBalancer",
      "name": "ALB",
      "product": "alb",
      "region": "r0",
      "settings": {
        "limit": 5000
      },
      "x": 220,
      "y": 0
    },
    {
      "id": "api",
      "kind": "compute",
      "name": "API 서버",
      "product": "eks",
      "region": "r0",
      "settings": {
        "autoscale": {
          "enabled": false,
          "interval": 15,
          "max": 30,
          "method": "utilization",
          "min": 2,
          "perPod": 5,
          "readyTime": 10,
          "scaleDownWait": 300,
          "startupTime": 20,
          "step": "double",
          "targetUtilization": 0.7,
          "terminationTime": 5,
          "wakeInterval": 30
        },
        "concurrency": 8,
        "count": 16,
        "requests": {
          "cpu": 450,
          "memory": 1024
        },
        "workTime": 0.06
      },
      "x": 480,
      "y": 0
    },
    {
      "id": "db",
      "kind": "db",
      "name": "DB",
      "product": "rdsSmall",
      "region": "r0",
      "settings": {
        "concurrency": 8,
        "workTime": 0.02
      },
      "x": 740,
      "y": 0
    }
  ],
  "connections": [
    {
      "from": "user",
      "id": "c1",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "alb",
      "weight": 100
    },
    {
      "from": "alb",
      "id": "c2",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "api",
      "weight": 100
    },
    {
      "from": "api",
      "id": "c3",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "db",
      "weight": 100
    }
  ]
}`,
  cachedApi: `{
  "version": 10,
  "name": "캐시를 둔 API",
  "duration": 300,
  "regions": [
    {
      "cluster": {
        "nodes": {
          "callInterval": 1,
          "emptyWait": 0,
          "instanceType": "m7g.large",
          "max": 10,
          "method": "karpenter",
          "min": 1,
          "startupTime": 60
        }
      },
      "code": "ap-northeast-2",
      "id": "r0"
    }
  ],
  "elements": [
    {
      "id": "user",
      "kind": "source",
      "name": "사용자",
      "product": "user",
      "settings": {
        "location": "korea",
        "requestsPerSecond": 500,
        "shape": "flat"
      },
      "x": 0,
      "y": 0
    },
    {
      "id": "alb",
      "kind": "loadBalancer",
      "name": "ALB",
      "product": "alb",
      "region": "r0",
      "settings": {
        "limit": 5000
      },
      "x": 220,
      "y": 0
    },
    {
      "id": "api",
      "kind": "compute",
      "name": "API 서버",
      "product": "eks",
      "region": "r0",
      "settings": {
        "autoscale": {
          "enabled": false,
          "interval": 15,
          "max": 30,
          "method": "utilization",
          "min": 2,
          "perPod": 5,
          "readyTime": 10,
          "scaleDownWait": 300,
          "startupTime": 20,
          "step": "double",
          "targetUtilization": 0.7,
          "terminationTime": 5,
          "wakeInterval": 30
        },
        "concurrency": 8,
        "count": 16,
        "requests": {
          "cpu": 450,
          "memory": 1024
        },
        "workTime": 0.06
      },
      "x": 480,
      "y": 0
    },
    {
      "id": "cache",
      "kind": "cache",
      "name": "캐시",
      "product": "elasticache",
      "region": "r0",
      "settings": {
        "hitRate": 0.7,
        "limit": 20000,
        "workTime": 0.002
      },
      "x": 740,
      "y": 0
    },
    {
      "id": "db",
      "kind": "db",
      "name": "DB",
      "product": "rdsSmall",
      "region": "r0",
      "settings": {
        "concurrency": 8,
        "workTime": 0.02
      },
      "x": 940,
      "y": 0
    }
  ],
  "connections": [
    {
      "from": "user",
      "id": "c1",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "alb",
      "weight": 100
    },
    {
      "from": "alb",
      "id": "c2",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "api",
      "weight": 100
    },
    {
      "from": "api",
      "id": "c3",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "cache",
      "weight": 100
    },
    {
      "from": "cache",
      "id": "c4",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "db",
      "weight": 100
    }
  ]
}`,
  asyncQueue: `{
  "version": 10,
  "name": "큐로 나눈 비동기 작업",
  "duration": 300,
  "regions": [
    {
      "cluster": {
        "nodes": {
          "callInterval": 1,
          "emptyWait": 0,
          "instanceType": "m7g.large",
          "max": 10,
          "method": "karpenter",
          "min": 1,
          "startupTime": 60
        }
      },
      "code": "ap-northeast-2",
      "id": "r0"
    }
  ],
  "elements": [
    {
      "id": "user",
      "kind": "source",
      "name": "사용자",
      "product": "user",
      "settings": {
        "location": "korea",
        "requestsPerSecond": 500,
        "shape": "flat"
      },
      "x": 0,
      "y": 0
    },
    {
      "id": "alb",
      "kind": "loadBalancer",
      "name": "ALB",
      "product": "alb",
      "region": "r0",
      "settings": {
        "limit": 5000
      },
      "x": 220,
      "y": 0
    },
    {
      "id": "api",
      "kind": "compute",
      "name": "API 서버",
      "product": "eks",
      "region": "r0",
      "settings": {
        "autoscale": {
          "enabled": false,
          "interval": 15,
          "max": 30,
          "method": "utilization",
          "min": 2,
          "perPod": 5,
          "readyTime": 10,
          "scaleDownWait": 300,
          "startupTime": 20,
          "step": "double",
          "targetUtilization": 0.7,
          "terminationTime": 5,
          "wakeInterval": 30
        },
        "concurrency": 8,
        "count": 16,
        "requests": {
          "cpu": 450,
          "memory": 1024
        },
        "workTime": 0.06
      },
      "x": 480,
      "y": 0
    },
    {
      "id": "cache",
      "kind": "cache",
      "name": "캐시",
      "product": "elasticache",
      "region": "r0",
      "settings": {
        "hitRate": 0.7,
        "limit": 20000,
        "workTime": 0.002
      },
      "x": 740,
      "y": 0
    },
    {
      "id": "db",
      "kind": "db",
      "name": "DB",
      "product": "rdsSmall",
      "region": "r0",
      "settings": {
        "concurrency": 8,
        "workTime": 0.02
      },
      "x": 940,
      "y": 0
    },
    {
      "id": "queue",
      "kind": "queue",
      "name": "큐",
      "product": "sqs",
      "region": "r0",
      "settings": {
        "maxWait": 60
      },
      "x": 240,
      "y": 380
    },
    {
      "id": "worker",
      "kind": "compute",
      "name": "작업 처리",
      "product": "lambda",
      "region": "r0",
      "settings": {
        "autoscale": null,
        "concurrency": 1,
        "count": 30,
        "requests": {
          "cpu": 450,
          "memory": 1024
        },
        "workTime": 0
      },
      "x": 480,
      "y": 180
    },
    {
      "id": "ai",
      "kind": "externalApi",
      "name": "외부 AI API",
      "product": "externalAi",
      "settings": {
        "limitPerMinute": 1800,
        "workTime": 2
      },
      "x": 1160,
      "y": 180
    }
  ],
  "connections": [
    {
      "from": "user",
      "id": "c1",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "alb",
      "weight": 100
    },
    {
      "from": "alb",
      "id": "c2",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "api",
      "weight": 100
    },
    {
      "from": "api",
      "id": "c3",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "cache",
      "weight": 100
    },
    {
      "from": "cache",
      "id": "c4",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "db",
      "weight": 100
    },
    {
      "from": "api",
      "id": "c5",
      "primary": false,
      "retries": 0,
      "share": 0.02,
      "timeout": 3,
      "to": "queue",
      "weight": 100
    },
    {
      "from": "queue",
      "id": "c6",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "worker",
      "weight": 100
    },
    {
      "from": "worker",
      "id": "c7",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 30,
      "to": "ai",
      "weight": 100
    }
  ]
}`,
  autoscaleApi: `{
  "version": 10,
  "name": "자동 확장하는 API",
  "duration": 300,
  "regions": [
    {
      "cluster": {
        "nodes": {
          "callInterval": 1,
          "emptyWait": 0,
          "instanceType": "m7g.large",
          "max": 10,
          "method": "karpenter",
          "min": 1,
          "startupTime": 60
        }
      },
      "code": "ap-northeast-2",
      "id": "r0"
    }
  ],
  "elements": [
    {
      "id": "user",
      "kind": "source",
      "name": "사용자",
      "product": "user",
      "settings": {
        "location": "korea",
        "requestsPerSecond": 600,
        "shape": "spike"
      },
      "x": 0,
      "y": 0
    },
    {
      "id": "alb",
      "kind": "loadBalancer",
      "name": "ALB",
      "product": "alb",
      "region": "r0",
      "settings": {
        "limit": 5000
      },
      "x": 220,
      "y": 0
    },
    {
      "id": "api",
      "kind": "compute",
      "name": "API 서버",
      "product": "eks",
      "region": "r0",
      "settings": {
        "autoscale": {
          "enabled": true,
          "interval": 15,
          "max": 30,
          "method": "utilization",
          "min": 2,
          "perPod": 5,
          "readyTime": 10,
          "scaleDownWait": 300,
          "startupTime": 20,
          "step": "double",
          "targetUtilization": 0.7,
          "terminationTime": 5,
          "wakeInterval": 30
        },
        "concurrency": 8,
        "count": 3,
        "requests": {
          "cpu": 450,
          "memory": 1024
        },
        "workTime": 0.06
      },
      "x": 480,
      "y": 0
    },
    {
      "id": "db",
      "kind": "db",
      "name": "DB",
      "product": "rdsLarge",
      "region": "r0",
      "settings": {
        "concurrency": 32,
        "workTime": 0.02
      },
      "x": 740,
      "y": 0
    }
  ],
  "connections": [
    {
      "from": "user",
      "id": "c1",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "alb",
      "weight": 100
    },
    {
      "from": "alb",
      "id": "c2",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "api",
      "weight": 100
    },
    {
      "from": "api",
      "id": "c3",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "db",
      "weight": 100
    }
  ]
}`,
  idleWorker: `{
  "version": 10,
  "name": "쉬다가 깨어나는 워커",
  "duration": 300,
  "regions": [
    {
      "cluster": {
        "nodes": {
          "callInterval": 1,
          "emptyWait": 0,
          "instanceType": "m7g.large",
          "max": 20,
          "method": "karpenter",
          "min": 3,
          "startupTime": 60
        }
      },
      "code": "ap-northeast-2",
      "id": "r0"
    }
  ],
  "elements": [
    {
      "id": "user",
      "kind": "source",
      "name": "사용자",
      "product": "user",
      "settings": {
        "location": "korea",
        "requestsPerSecond": 300,
        "shape": "burst"
      },
      "x": 0,
      "y": 0
    },
    {
      "id": "api",
      "kind": "compute",
      "name": "API 서버",
      "product": "eks",
      "region": "r0",
      "settings": {
        "autoscale": {
          "enabled": false,
          "interval": 15,
          "max": 30,
          "method": "utilization",
          "min": 2,
          "perPod": 5,
          "readyTime": 10,
          "scaleDownWait": 300,
          "startupTime": 20,
          "step": "double",
          "targetUtilization": 0.7,
          "terminationTime": 5,
          "wakeInterval": 30
        },
        "concurrency": 8,
        "count": 8,
        "requests": {
          "cpu": 450,
          "memory": 1024
        },
        "workTime": 0.06
      },
      "x": 420,
      "y": 0
    },
    {
      "id": "queue",
      "kind": "queue",
      "name": "큐",
      "product": "sqs",
      "region": "r0",
      "settings": {
        "maxWait": 60
      },
      "x": 180,
      "y": 400
    },
    {
      "id": "worker",
      "kind": "compute",
      "name": "워커",
      "product": "eks",
      "region": "r0",
      "settings": {
        "autoscale": {
          "enabled": true,
          "interval": 15,
          "max": 8,
          "method": "queue",
          "min": 0,
          "perPod": 5,
          "readyTime": 10,
          "scaleDownWait": 300,
          "startupTime": 20,
          "step": "double",
          "targetUtilization": 0.7,
          "terminationTime": 5,
          "wakeInterval": 30
        },
        "concurrency": 8,
        "count": 0,
        "requests": {
          "cpu": 450,
          "memory": 1024
        },
        "workTime": 0.06
      },
      "x": 420,
      "y": 180
    },
    {
      "id": "db",
      "kind": "db",
      "name": "DB",
      "product": "rdsLarge",
      "region": "r0",
      "settings": {
        "concurrency": 32,
        "workTime": 0.02
      },
      "x": 680,
      "y": 180
    }
  ],
  "connections": [
    {
      "from": "user",
      "id": "c1",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "api",
      "weight": 100
    },
    {
      "from": "api",
      "id": "c2",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "queue",
      "weight": 100
    },
    {
      "from": "queue",
      "id": "c3",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "worker",
      "weight": 100
    },
    {
      "from": "worker",
      "id": "c4",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "db",
      "weight": 100
    }
  ]
}`,
  sharedNodes: `{
  "version": 10,
  "name": "노드를 나눠 쓰는 API 와 워커",
  "duration": 300,
  "regions": [
    {
      "cluster": {
        "nodes": {
          "callInterval": 1,
          "emptyWait": 0,
          "instanceType": "m7g.large",
          "max": 10,
          "method": "karpenter",
          "min": 1,
          "startupTime": 60
        }
      },
      "code": "ap-northeast-2",
      "id": "r0"
    }
  ],
  "elements": [
    {
      "id": "user",
      "kind": "source",
      "name": "사용자",
      "product": "user",
      "settings": {
        "location": "korea",
        "requestsPerSecond": 500,
        "shape": "spike"
      },
      "x": 0,
      "y": 0
    },
    {
      "id": "alb",
      "kind": "loadBalancer",
      "name": "ALB",
      "product": "alb",
      "region": "r0",
      "settings": {
        "limit": 5000
      },
      "x": 220,
      "y": 0
    },
    {
      "id": "api",
      "kind": "compute",
      "name": "api",
      "product": "eks",
      "region": "r0",
      "settings": {
        "autoscale": {
          "enabled": true,
          "interval": 15,
          "max": 30,
          "method": "utilization",
          "min": 2,
          "perPod": 5,
          "readyTime": 10,
          "scaleDownWait": 300,
          "startupTime": 20,
          "step": "double",
          "targetUtilization": 0.7,
          "terminationTime": 5,
          "wakeInterval": 30
        },
        "concurrency": 8,
        "count": 2,
        "requests": {
          "cpu": 450,
          "memory": 1024
        },
        "workTime": 0.06
      },
      "x": 480,
      "y": 0
    },
    {
      "id": "queue",
      "kind": "queue",
      "name": "큐",
      "product": "sqs",
      "region": "r0",
      "settings": {
        "maxWait": 60
      },
      "x": 240,
      "y": 400
    },
    {
      "id": "worker",
      "kind": "compute",
      "name": "worker",
      "product": "eks",
      "region": "r0",
      "settings": {
        "autoscale": {
          "enabled": false,
          "interval": 15,
          "max": 30,
          "method": "utilization",
          "min": 2,
          "perPod": 5,
          "readyTime": 10,
          "scaleDownWait": 300,
          "startupTime": 20,
          "step": "double",
          "targetUtilization": 0.7,
          "terminationTime": 5,
          "wakeInterval": 30
        },
        "concurrency": 8,
        "count": 6,
        "requests": {
          "cpu": 450,
          "memory": 1024
        },
        "workTime": 0.06
      },
      "x": 480,
      "y": 180
    }
  ],
  "connections": [
    {
      "from": "user",
      "id": "c1",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "alb",
      "weight": 100
    },
    {
      "from": "alb",
      "id": "c2",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "api",
      "weight": 100
    },
    {
      "from": "api",
      "id": "c3",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "queue",
      "weight": 100
    },
    {
      "from": "queue",
      "id": "c4",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "worker",
      "weight": 100
    }
  ]
}`,
  memoryWorker: `{
  "version": 10,
  "name": "메모리가 먼저 차는 워커",
  "duration": 300,
  "regions": [
    {
      "cluster": {
        "nodes": {
          "callInterval": 1,
          "emptyWait": 0,
          "instanceType": "m7g.large",
          "max": 10,
          "method": "karpenter",
          "min": 1,
          "startupTime": 60
        }
      },
      "code": "ap-northeast-2",
      "id": "r0"
    }
  ],
  "elements": [
    {
      "id": "user",
      "kind": "source",
      "name": "사용자",
      "product": "user",
      "settings": {
        "location": "korea",
        "requestsPerSecond": 1000,
        "shape": "spike"
      },
      "x": 0,
      "y": 0
    },
    {
      "id": "intake",
      "kind": "compute",
      "name": "접수",
      "product": "lambda",
      "region": "r0",
      "settings": {
        "autoscale": null,
        "concurrency": 1,
        "count": 1000,
        "requests": {
          "cpu": 450,
          "memory": 1024
        },
        "workTime": 0.2
      },
      "x": 420,
      "y": 0
    },
    {
      "id": "queue",
      "kind": "queue",
      "name": "큐",
      "product": "sqs",
      "region": "r0",
      "settings": {
        "maxWait": 60
      },
      "x": 180,
      "y": 400
    },
    {
      "id": "worker",
      "kind": "compute",
      "name": "워커",
      "product": "eks",
      "region": "r0",
      "settings": {
        "autoscale": {
          "enabled": true,
          "interval": 15,
          "max": 10,
          "method": "queue",
          "min": 4,
          "perPod": 5,
          "readyTime": 10,
          "scaleDownWait": 300,
          "startupTime": 20,
          "step": "double",
          "targetUtilization": 0.7,
          "terminationTime": 5,
          "wakeInterval": 30
        },
        "concurrency": 8,
        "count": 4,
        "requests": {
          "cpu": 250,
          "memory": 3072
        },
        "workTime": 0.06
      },
      "x": 520,
      "y": 180
    }
  ],
  "connections": [
    {
      "from": "user",
      "id": "c1",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "intake",
      "weight": 100
    },
    {
      "from": "intake",
      "id": "c2",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "queue",
      "weight": 100
    },
    {
      "from": "queue",
      "id": "c3",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "worker",
      "weight": 100
    }
  ]
}`,
  twoRegions: `{
  "version": 10,
  "name": "두 리전에 나눈 서비스",
  "duration": 300,
  "regions": [
    {
      "cluster": {
        "nodes": {
          "callInterval": 1,
          "emptyWait": 0,
          "instanceType": "m7g.large",
          "max": 10,
          "method": "karpenter",
          "min": 1,
          "startupTime": 60
        }
      },
      "code": "ap-northeast-2",
      "id": "r0"
    },
    {
      "cluster": {
        "nodes": {
          "callInterval": 1,
          "emptyWait": 0,
          "instanceType": "m7g.large",
          "max": 10,
          "method": "karpenter",
          "min": 1,
          "startupTime": 60
        }
      },
      "code": "us-east-1",
      "id": "r1"
    }
  ],
  "elements": [
    {
      "id": "korea",
      "kind": "source",
      "name": "한국 사용자",
      "product": "user",
      "settings": {
        "location": "korea",
        "requestsPerSecond": 300,
        "shape": "flat"
      },
      "x": 0,
      "y": 100
    },
    {
      "id": "us",
      "kind": "source",
      "name": "미국 사용자",
      "product": "user",
      "settings": {
        "location": "usEast",
        "requestsPerSecond": 200,
        "shape": "flat"
      },
      "x": 0,
      "y": 280
    },
    {
      "id": "dns",
      "kind": "dns",
      "name": "Route 53",
      "product": "route53",
      "settings": {
        "healthCheck": {
          "enabled": true,
          "interval": 30,
          "threshold": 3
        },
        "policy": "latency"
      },
      "x": 200,
      "y": 180
    },
    {
      "id": "seoul-alb",
      "kind": "loadBalancer",
      "name": "ALB",
      "product": "alb",
      "region": "r0",
      "settings": {
        "limit": 5000
      },
      "x": 420,
      "y": 0
    },
    {
      "id": "seoul-api",
      "kind": "compute",
      "name": "API 서버",
      "product": "eks",
      "region": "r0",
      "settings": {
        "autoscale": {
          "enabled": false,
          "interval": 15,
          "max": 30,
          "method": "utilization",
          "min": 2,
          "perPod": 5,
          "readyTime": 10,
          "scaleDownWait": 300,
          "startupTime": 20,
          "step": "double",
          "targetUtilization": 0.7,
          "terminationTime": 5,
          "wakeInterval": 30
        },
        "concurrency": 8,
        "count": 8,
        "requests": {
          "cpu": 450,
          "memory": 1024
        },
        "workTime": 0.06
      },
      "x": 680,
      "y": 0
    },
    {
      "id": "seoul-db",
      "kind": "db",
      "name": "DB",
      "product": "rdsSmall",
      "region": "r0",
      "settings": {
        "concurrency": 8,
        "workTime": 0.02
      },
      "x": 940,
      "y": 0
    },
    {
      "id": "virginia-alb",
      "kind": "loadBalancer",
      "name": "ALB",
      "product": "alb",
      "region": "r1",
      "settings": {
        "limit": 5000
      },
      "x": 420,
      "y": 360
    },
    {
      "id": "virginia-api",
      "kind": "compute",
      "name": "API 서버",
      "product": "eks",
      "region": "r1",
      "settings": {
        "autoscale": {
          "enabled": false,
          "interval": 15,
          "max": 30,
          "method": "utilization",
          "min": 2,
          "perPod": 5,
          "readyTime": 10,
          "scaleDownWait": 300,
          "startupTime": 20,
          "step": "double",
          "targetUtilization": 0.7,
          "terminationTime": 5,
          "wakeInterval": 30
        },
        "concurrency": 8,
        "count": 8,
        "requests": {
          "cpu": 450,
          "memory": 1024
        },
        "workTime": 0.06
      },
      "x": 680,
      "y": 360
    },
    {
      "id": "virginia-db",
      "kind": "db",
      "name": "DB",
      "product": "rdsSmall",
      "region": "r1",
      "settings": {
        "concurrency": 8,
        "workTime": 0.02
      },
      "x": 940,
      "y": 360
    }
  ],
  "connections": [
    {
      "from": "korea",
      "id": "c-korea",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "dns",
      "weight": 100
    },
    {
      "from": "us",
      "id": "c-us",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "dns",
      "weight": 100
    },
    {
      "from": "dns",
      "id": "c-to-seoul",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "seoul-alb",
      "weight": 100
    },
    {
      "from": "dns",
      "id": "c-to-virginia",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "virginia-alb",
      "weight": 100
    },
    {
      "from": "seoul-alb",
      "id": "c-seoul-api",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "seoul-api",
      "weight": 100
    },
    {
      "from": "seoul-api",
      "id": "c-seoul-db",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "seoul-db",
      "weight": 100
    },
    {
      "from": "virginia-alb",
      "id": "c-virginia-api",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "virginia-api",
      "weight": 100
    },
    {
      "from": "virginia-api",
      "id": "c-virginia-db",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "virginia-db",
      "weight": 100
    }
  ]
}`,
  regionOutage: `{
  "version": 10,
  "name": "리전 하나가 죽는 서비스",
  "duration": 300,
  "regions": [
    {
      "cluster": {
        "nodes": {
          "callInterval": 1,
          "emptyWait": 0,
          "instanceType": "m7g.large",
          "max": 10,
          "method": "karpenter",
          "min": 1,
          "startupTime": 60
        }
      },
      "code": "ap-northeast-2",
      "id": "r0",
      "outage": {
        "length": null,
        "start": 60
      }
    },
    {
      "cluster": {
        "nodes": {
          "callInterval": 1,
          "emptyWait": 0,
          "instanceType": "m7g.large",
          "max": 10,
          "method": "karpenter",
          "min": 2,
          "startupTime": 60
        }
      },
      "code": "us-east-1",
      "id": "r1"
    }
  ],
  "elements": [
    {
      "id": "korea",
      "kind": "source",
      "name": "한국 사용자",
      "product": "user",
      "settings": {
        "location": "korea",
        "requestsPerSecond": 300,
        "shape": "flat"
      },
      "x": 0,
      "y": 100
    },
    {
      "id": "us",
      "kind": "source",
      "name": "미국 사용자",
      "product": "user",
      "settings": {
        "location": "usEast",
        "requestsPerSecond": 200,
        "shape": "flat"
      },
      "x": 0,
      "y": 280
    },
    {
      "id": "dns",
      "kind": "dns",
      "name": "Route 53",
      "product": "route53",
      "settings": {
        "healthCheck": {
          "enabled": true,
          "interval": 30,
          "threshold": 3
        },
        "policy": "latency"
      },
      "x": 200,
      "y": 180
    },
    {
      "id": "seoul-alb",
      "kind": "loadBalancer",
      "name": "ALB",
      "product": "alb",
      "region": "r0",
      "settings": {
        "limit": 5000
      },
      "x": 420,
      "y": 0
    },
    {
      "id": "seoul-api",
      "kind": "compute",
      "name": "API 서버",
      "product": "eks",
      "region": "r0",
      "settings": {
        "autoscale": {
          "enabled": false,
          "interval": 15,
          "max": 30,
          "method": "utilization",
          "min": 2,
          "perPod": 5,
          "readyTime": 10,
          "scaleDownWait": 300,
          "startupTime": 20,
          "step": "double",
          "targetUtilization": 0.7,
          "terminationTime": 5,
          "wakeInterval": 30
        },
        "concurrency": 8,
        "count": 8,
        "requests": {
          "cpu": 450,
          "memory": 1024
        },
        "workTime": 0.06
      },
      "x": 680,
      "y": 0
    },
    {
      "id": "seoul-db",
      "kind": "db",
      "name": "DB",
      "product": "rdsSmall",
      "region": "r0",
      "settings": {
        "concurrency": 8,
        "workTime": 0.02
      },
      "x": 940,
      "y": 0
    },
    {
      "id": "virginia-alb",
      "kind": "loadBalancer",
      "name": "ALB",
      "product": "alb",
      "region": "r1",
      "settings": {
        "limit": 5000
      },
      "x": 420,
      "y": 360
    },
    {
      "id": "virginia-api",
      "kind": "compute",
      "name": "API 서버",
      "product": "eks",
      "region": "r1",
      "settings": {
        "autoscale": {
          "enabled": true,
          "interval": 15,
          "max": 30,
          "method": "utilization",
          "min": 4,
          "perPod": 5,
          "readyTime": 10,
          "scaleDownWait": 300,
          "startupTime": 20,
          "step": "double",
          "targetUtilization": 0.7,
          "terminationTime": 5,
          "wakeInterval": 30
        },
        "concurrency": 8,
        "count": 4,
        "requests": {
          "cpu": 450,
          "memory": 1024
        },
        "workTime": 0.06
      },
      "x": 680,
      "y": 360
    },
    {
      "id": "virginia-db",
      "kind": "db",
      "name": "DB",
      "product": "rdsMedium",
      "region": "r1",
      "settings": {
        "concurrency": 16,
        "workTime": 0.02
      },
      "x": 940,
      "y": 360
    }
  ],
  "connections": [
    {
      "from": "korea",
      "id": "c-korea",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "dns",
      "weight": 100
    },
    {
      "from": "us",
      "id": "c-us",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "dns",
      "weight": 100
    },
    {
      "from": "dns",
      "id": "c-to-seoul",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "seoul-alb",
      "weight": 100
    },
    {
      "from": "dns",
      "id": "c-to-virginia",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "virginia-alb",
      "weight": 100
    },
    {
      "from": "seoul-alb",
      "id": "c-seoul-api",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "seoul-api",
      "weight": 100
    },
    {
      "from": "seoul-api",
      "id": "c-seoul-db",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "seoul-db",
      "weight": 100
    },
    {
      "from": "virginia-alb",
      "id": "c-virginia-api",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "virginia-api",
      "weight": 100
    },
    {
      "from": "virginia-api",
      "id": "c-virginia-db",
      "primary": false,
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "virginia-db",
      "weight": 100
    }
  ]
}`,
} as const

// 브라우저에 저장된 것: 지금 문서(파드의 한살이를 고친, 노드를 나눠 쓰며 늘고 주는 두 Deployment 와 리전 장애)와 방금 것
export const V10_STORED_CURRENT = String.raw`{"modified":true,"file":"{\n  \"version\": 10,\n  \"name\": \"늘고 주는 두 Deployment\",\n  \"duration\": 300,\n  \"regions\": [\n    {\n      \"cluster\": {\n        \"nodes\": {\n          \"callInterval\": 1,\n          \"emptyWait\": 7,\n          \"instanceType\": \"m7g.large\",\n          \"max\": 4,\n          \"method\": \"karpenter\",\n          \"min\": 1,\n          \"startupTime\": 20\n        }\n      },\n      \"code\": \"ap-northeast-2\",\n      \"id\": \"r0\",\n      \"outage\": {\n        \"length\": 30,\n        \"start\": 95\n      }\n    },\n    {\n      \"cluster\": {\n        \"nodes\": {\n          \"callInterval\": 1,\n          \"emptyWait\": 0,\n          \"instanceType\": \"m7g.large\",\n          \"max\": 10,\n          \"method\": \"karpenter\",\n          \"min\": 1,\n          \"startupTime\": 60\n        }\n      },\n      \"code\": \"us-east-1\",\n      \"id\": \"r1\"\n    }\n  ],\n  \"elements\": [\n    {\n      \"id\": \"user\",\n      \"kind\": \"source\",\n      \"name\": \"사용자\",\n      \"product\": \"user\",\n      \"settings\": {\n        \"location\": \"korea\",\n        \"requestsPerSecond\": 900,\n        \"shape\": \"burst\"\n      },\n      \"x\": 0,\n      \"y\": 0\n    },\n    {\n      \"id\": \"alb\",\n      \"kind\": \"loadBalancer\",\n      \"name\": \"ALB\",\n      \"product\": \"alb\",\n      \"region\": \"r0\",\n      \"settings\": {\n        \"limit\": 5000\n      },\n      \"x\": 220,\n      \"y\": 0\n    },\n    {\n      \"id\": \"api\",\n      \"kind\": \"compute\",\n      \"name\": \"주문 API\",\n      \"product\": \"eks\",\n      \"region\": \"r0\",\n      \"settings\": {\n        \"autoscale\": {\n          \"enabled\": true,\n          \"interval\": 15,\n          \"max\": 12,\n          \"method\": \"utilization\",\n          \"min\": 2,\n          \"perPod\": 5,\n          \"readyTime\": 7,\n          \"scaleDownWait\": 20,\n          \"startupTime\": 12.5,\n          \"step\": \"double\",\n          \"targetUtilization\": 0.7,\n          \"terminationTime\": 9,\n          \"wakeInterval\": 30\n        },\n        \"concurrency\": 8,\n        \"count\": 3,\n        \"requests\": {\n          \"cpu\": 450,\n          \"memory\": 1024\n        },\n        \"workTime\": 0.06\n      },\n      \"x\": 480,\n      \"y\": 0\n    },\n    {\n      \"id\": \"queue\",\n      \"kind\": \"queue\",\n      \"name\": \"큐\",\n      \"product\": \"sqs\",\n      \"region\": \"r0\",\n      \"settings\": {\n        \"maxWait\": 60\n      },\n      \"x\": 240,\n      \"y\": 400\n    },\n    {\n      \"id\": \"worker\",\n      \"kind\": \"compute\",\n      \"name\": \"워커\",\n      \"product\": \"eks\",\n      \"region\": \"r0\",\n      \"settings\": {\n        \"autoscale\": {\n          \"enabled\": true,\n          \"interval\": 15,\n          \"max\": 8,\n          \"method\": \"queue\",\n          \"min\": 0,\n          \"perPod\": 5,\n          \"readyTime\": 0,\n          \"scaleDownWait\": 0,\n          \"startupTime\": 25,\n          \"step\": \"double\",\n          \"targetUtilization\": 0.7,\n          \"terminationTime\": 14.2,\n          \"wakeInterval\": 30\n        },\n        \"concurrency\": 8,\n        \"count\": 0,\n        \"requests\": {\n          \"cpu\": 700,\n          \"memory\": 2048\n        },\n        \"workTime\": 0.06\n      },\n      \"x\": 480,\n      \"y\": 180\n    },\n    {\n      \"id\": \"us\",\n      \"kind\": \"source\",\n      \"name\": \"미국 사용자\",\n      \"product\": \"user\",\n      \"settings\": {\n        \"location\": \"usEast\",\n        \"requestsPerSecond\": 200,\n        \"shape\": \"flat\"\n      },\n      \"x\": 0,\n      \"y\": 360\n    },\n    {\n      \"id\": \"usApi\",\n      \"kind\": \"compute\",\n      \"name\": \"API 2\",\n      \"product\": \"eks\",\n      \"region\": \"r1\",\n      \"settings\": {\n        \"autoscale\": {\n          \"enabled\": false,\n          \"interval\": 15,\n          \"max\": 30,\n          \"method\": \"utilization\",\n          \"min\": 2,\n          \"perPod\": 5,\n          \"readyTime\": 10,\n          \"scaleDownWait\": 300,\n          \"startupTime\": 20,\n          \"step\": \"double\",\n          \"targetUtilization\": 0.7,\n          \"terminationTime\": 5,\n          \"wakeInterval\": 30\n        },\n        \"concurrency\": 8,\n        \"count\": 8,\n        \"requests\": {\n          \"cpu\": 450,\n          \"memory\": 1024\n        },\n        \"workTime\": 0.06\n      },\n      \"x\": 480,\n      \"y\": 700\n    }\n  ],\n  \"connections\": [\n    {\n      \"from\": \"user\",\n      \"id\": \"c1\",\n      \"primary\": false,\n      \"retries\": 0,\n      \"share\": 1,\n      \"timeout\": 3,\n      \"to\": \"alb\",\n      \"weight\": 100\n    },\n    {\n      \"from\": \"alb\",\n      \"id\": \"c2\",\n      \"primary\": false,\n      \"retries\": 0,\n      \"share\": 1,\n      \"timeout\": 3,\n      \"to\": \"api\",\n      \"weight\": 100\n    },\n    {\n      \"from\": \"api\",\n      \"id\": \"c3\",\n      \"primary\": false,\n      \"retries\": 0,\n      \"share\": 1,\n      \"timeout\": 3,\n      \"to\": \"queue\",\n      \"weight\": 100\n    },\n    {\n      \"from\": \"queue\",\n      \"id\": \"c4\",\n      \"primary\": false,\n      \"retries\": 0,\n      \"share\": 1,\n      \"timeout\": 3,\n      \"to\": \"worker\",\n      \"weight\": 100\n    },\n    {\n      \"from\": \"us\",\n      \"id\": \"c5\",\n      \"primary\": false,\n      \"retries\": 0,\n      \"share\": 1,\n      \"timeout\": 3,\n      \"to\": \"usApi\",\n      \"weight\": 100\n    }\n  ]\n}"}`
export const V10_STORED_KEPT = String.raw`{"modified":false,"file":"{\n  \"version\": 10,\n  \"name\": \"큐로 나눈 비동기 작업\",\n  \"duration\": 300,\n  \"regions\": [\n    {\n      \"cluster\": {\n        \"nodes\": {\n          \"callInterval\": 1,\n          \"emptyWait\": 0,\n          \"instanceType\": \"m7g.large\",\n          \"max\": 10,\n          \"method\": \"karpenter\",\n          \"min\": 1,\n          \"startupTime\": 60\n        }\n      },\n      \"code\": \"ap-northeast-2\",\n      \"id\": \"r0\"\n    }\n  ],\n  \"elements\": [\n    {\n      \"id\": \"user\",\n      \"kind\": \"source\",\n      \"name\": \"사용자\",\n      \"product\": \"user\",\n      \"settings\": {\n        \"location\": \"korea\",\n        \"requestsPerSecond\": 500,\n        \"shape\": \"flat\"\n      },\n      \"x\": 0,\n      \"y\": 0\n    },\n    {\n      \"id\": \"alb\",\n      \"kind\": \"loadBalancer\",\n      \"name\": \"ALB\",\n      \"product\": \"alb\",\n      \"region\": \"r0\",\n      \"settings\": {\n        \"limit\": 5000\n      },\n      \"x\": 220,\n      \"y\": 0\n    },\n    {\n      \"id\": \"api\",\n      \"kind\": \"compute\",\n      \"name\": \"API 서버\",\n      \"product\": \"eks\",\n      \"region\": \"r0\",\n      \"settings\": {\n        \"autoscale\": {\n          \"enabled\": false,\n          \"interval\": 15,\n          \"max\": 30,\n          \"method\": \"utilization\",\n          \"min\": 2,\n          \"perPod\": 5,\n          \"readyTime\": 10,\n          \"scaleDownWait\": 300,\n          \"startupTime\": 20,\n          \"step\": \"double\",\n          \"targetUtilization\": 0.7,\n          \"terminationTime\": 5,\n          \"wakeInterval\": 30\n        },\n        \"concurrency\": 8,\n        \"count\": 16,\n        \"requests\": {\n          \"cpu\": 450,\n          \"memory\": 1024\n        },\n        \"workTime\": 0.06\n      },\n      \"x\": 480,\n      \"y\": 0\n    },\n    {\n      \"id\": \"cache\",\n      \"kind\": \"cache\",\n      \"name\": \"캐시\",\n      \"product\": \"elasticache\",\n      \"region\": \"r0\",\n      \"settings\": {\n        \"hitRate\": 0.7,\n        \"limit\": 20000,\n        \"workTime\": 0.002\n      },\n      \"x\": 740,\n      \"y\": 0\n    },\n    {\n      \"id\": \"db\",\n      \"kind\": \"db\",\n      \"name\": \"DB\",\n      \"product\": \"rdsSmall\",\n      \"region\": \"r0\",\n      \"settings\": {\n        \"concurrency\": 8,\n        \"workTime\": 0.02\n      },\n      \"x\": 940,\n      \"y\": 0\n    },\n    {\n      \"id\": \"queue\",\n      \"kind\": \"queue\",\n      \"name\": \"큐\",\n      \"product\": \"sqs\",\n      \"region\": \"r0\",\n      \"settings\": {\n        \"maxWait\": 60\n      },\n      \"x\": 240,\n      \"y\": 380\n    },\n    {\n      \"id\": \"worker\",\n      \"kind\": \"compute\",\n      \"name\": \"작업 처리\",\n      \"product\": \"lambda\",\n      \"region\": \"r0\",\n      \"settings\": {\n        \"autoscale\": null,\n        \"concurrency\": 1,\n        \"count\": 30,\n        \"requests\": {\n          \"cpu\": 450,\n          \"memory\": 1024\n        },\n        \"workTime\": 0\n      },\n      \"x\": 480,\n      \"y\": 180\n    },\n    {\n      \"id\": \"ai\",\n      \"kind\": \"externalApi\",\n      \"name\": \"외부 AI API\",\n      \"product\": \"externalAi\",\n      \"settings\": {\n        \"limitPerMinute\": 1800,\n        \"workTime\": 2\n      },\n      \"x\": 1160,\n      \"y\": 180\n    }\n  ],\n  \"connections\": [\n    {\n      \"from\": \"user\",\n      \"id\": \"c1\",\n      \"primary\": false,\n      \"retries\": 0,\n      \"share\": 1,\n      \"timeout\": 3,\n      \"to\": \"alb\",\n      \"weight\": 100\n    },\n    {\n      \"from\": \"alb\",\n      \"id\": \"c2\",\n      \"primary\": false,\n      \"retries\": 0,\n      \"share\": 1,\n      \"timeout\": 3,\n      \"to\": \"api\",\n      \"weight\": 100\n    },\n    {\n      \"from\": \"api\",\n      \"id\": \"c3\",\n      \"primary\": false,\n      \"retries\": 0,\n      \"share\": 1,\n      \"timeout\": 3,\n      \"to\": \"cache\",\n      \"weight\": 100\n    },\n    {\n      \"from\": \"cache\",\n      \"id\": \"c4\",\n      \"primary\": false,\n      \"retries\": 0,\n      \"share\": 1,\n      \"timeout\": 3,\n      \"to\": \"db\",\n      \"weight\": 100\n    },\n    {\n      \"from\": \"api\",\n      \"id\": \"c5\",\n      \"primary\": false,\n      \"retries\": 0,\n      \"share\": 0.02,\n      \"timeout\": 3,\n      \"to\": \"queue\",\n      \"weight\": 100\n    },\n    {\n      \"from\": \"queue\",\n      \"id\": \"c6\",\n      \"primary\": false,\n      \"retries\": 0,\n      \"share\": 1,\n      \"timeout\": 3,\n      \"to\": \"worker\",\n      \"weight\": 100\n    },\n    {\n      \"from\": \"worker\",\n      \"id\": \"c7\",\n      \"primary\": false,\n      \"retries\": 0,\n      \"share\": 1,\n      \"timeout\": 30,\n      \"to\": \"ai\",\n      \"weight\": 100\n    }\n  ]\n}"}`
