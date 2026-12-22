// v0.2.0 이 실제로 쓴 저장 형식 판 4 의 글자. SPEC-010 AC-37·38 이 이 글자가 그대로 열리는지 본다.
// 형식을 판 5 로 바꾸기 전의 main(a6e9502)의 serializeArchitecture 와 saveWorkspace 로 뽑았다. 지금 코드로 다시 만들거나 고치지 않는다

// 내보낸 파일: 예시 다섯
export const V4_EXAMPLE_TEXTS = {
  apiDb: `{
  "version": 4,
  "name": "API 서버 + DB",
  "duration": 300,
  "elements": [
    {
      "id": "user",
      "kind": "source",
      "name": "사용자",
      "product": "user",
      "settings": {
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
      "settings": {
        "limit": 5000
      },
      "x": 200,
      "y": 0
    },
    {
      "id": "api",
      "kind": "compute",
      "name": "API 서버",
      "product": "eks",
      "settings": {
        "autoscale": {
          "enabled": false,
          "interval": 15,
          "max": 30,
          "method": "utilization",
          "min": 2,
          "perPod": 5,
          "scaleDownWait": 300,
          "startupTime": 30,
          "step": "double",
          "targetUtilization": 0.7,
          "wakeInterval": 30
        },
        "concurrency": 8,
        "count": 16,
        "nodes": {
          "callInterval": 1,
          "emptyWait": 0,
          "max": 10,
          "method": "karpenter",
          "min": 1,
          "podsPerNode": 4,
          "startupTime": 60
        },
        "workTime": 0.06
      },
      "x": 400,
      "y": 0
    },
    {
      "id": "db",
      "kind": "db",
      "name": "DB",
      "product": "rdsSmall",
      "settings": {
        "concurrency": 8,
        "workTime": 0.02
      },
      "x": 600,
      "y": 0
    }
  ],
  "connections": [
    {
      "from": "user",
      "id": "c1",
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "alb"
    },
    {
      "from": "alb",
      "id": "c2",
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "api"
    },
    {
      "from": "api",
      "id": "c3",
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "db"
    }
  ]
}`,
  cachedApi: `{
  "version": 4,
  "name": "캐시를 둔 API",
  "duration": 300,
  "elements": [
    {
      "id": "user",
      "kind": "source",
      "name": "사용자",
      "product": "user",
      "settings": {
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
      "settings": {
        "limit": 5000
      },
      "x": 200,
      "y": 0
    },
    {
      "id": "api",
      "kind": "compute",
      "name": "API 서버",
      "product": "eks",
      "settings": {
        "autoscale": {
          "enabled": false,
          "interval": 15,
          "max": 30,
          "method": "utilization",
          "min": 2,
          "perPod": 5,
          "scaleDownWait": 300,
          "startupTime": 30,
          "step": "double",
          "targetUtilization": 0.7,
          "wakeInterval": 30
        },
        "concurrency": 8,
        "count": 16,
        "nodes": {
          "callInterval": 1,
          "emptyWait": 0,
          "max": 10,
          "method": "karpenter",
          "min": 1,
          "podsPerNode": 4,
          "startupTime": 60
        },
        "workTime": 0.06
      },
      "x": 400,
      "y": 0
    },
    {
      "id": "cache",
      "kind": "cache",
      "name": "캐시",
      "product": "elasticache",
      "settings": {
        "hitRate": 0.7,
        "limit": 20000,
        "workTime": 0.002
      },
      "x": 600,
      "y": 0
    },
    {
      "id": "db",
      "kind": "db",
      "name": "DB",
      "product": "rdsSmall",
      "settings": {
        "concurrency": 8,
        "workTime": 0.02
      },
      "x": 800,
      "y": 0
    }
  ],
  "connections": [
    {
      "from": "user",
      "id": "c1",
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "alb"
    },
    {
      "from": "alb",
      "id": "c2",
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "api"
    },
    {
      "from": "api",
      "id": "c3",
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "cache"
    },
    {
      "from": "cache",
      "id": "c4",
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "db"
    }
  ]
}`,
  asyncQueue: `{
  "version": 4,
  "name": "큐로 나눈 비동기 작업",
  "duration": 300,
  "elements": [
    {
      "id": "user",
      "kind": "source",
      "name": "사용자",
      "product": "user",
      "settings": {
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
      "settings": {
        "limit": 5000
      },
      "x": 200,
      "y": 0
    },
    {
      "id": "api",
      "kind": "compute",
      "name": "API 서버",
      "product": "eks",
      "settings": {
        "autoscale": {
          "enabled": false,
          "interval": 15,
          "max": 30,
          "method": "utilization",
          "min": 2,
          "perPod": 5,
          "scaleDownWait": 300,
          "startupTime": 30,
          "step": "double",
          "targetUtilization": 0.7,
          "wakeInterval": 30
        },
        "concurrency": 8,
        "count": 16,
        "nodes": {
          "callInterval": 1,
          "emptyWait": 0,
          "max": 10,
          "method": "karpenter",
          "min": 1,
          "podsPerNode": 4,
          "startupTime": 60
        },
        "workTime": 0.06
      },
      "x": 400,
      "y": 0
    },
    {
      "id": "cache",
      "kind": "cache",
      "name": "캐시",
      "product": "elasticache",
      "settings": {
        "hitRate": 0.7,
        "limit": 20000,
        "workTime": 0.002
      },
      "x": 600,
      "y": 0
    },
    {
      "id": "db",
      "kind": "db",
      "name": "DB",
      "product": "rdsSmall",
      "settings": {
        "concurrency": 8,
        "workTime": 0.02
      },
      "x": 800,
      "y": 0
    },
    {
      "id": "queue",
      "kind": "queue",
      "name": "큐",
      "product": "sqs",
      "settings": {
        "maxWait": 60
      },
      "x": 400,
      "y": 180
    },
    {
      "id": "worker",
      "kind": "compute",
      "name": "작업 처리",
      "product": "lambda",
      "settings": {
        "autoscale": null,
        "concurrency": 1,
        "count": 30,
        "nodes": null,
        "workTime": 0
      },
      "x": 600,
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
      "x": 800,
      "y": 180
    }
  ],
  "connections": [
    {
      "from": "user",
      "id": "c1",
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "alb"
    },
    {
      "from": "alb",
      "id": "c2",
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "api"
    },
    {
      "from": "api",
      "id": "c3",
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "cache"
    },
    {
      "from": "cache",
      "id": "c4",
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "db"
    },
    {
      "from": "api",
      "id": "c5",
      "retries": 0,
      "share": 0.02,
      "timeout": 3,
      "to": "queue"
    },
    {
      "from": "queue",
      "id": "c6",
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "worker"
    },
    {
      "from": "worker",
      "id": "c7",
      "retries": 0,
      "share": 1,
      "timeout": 30,
      "to": "ai"
    }
  ]
}`,
  autoscaleApi: `{
  "version": 4,
  "name": "자동 확장하는 API",
  "duration": 300,
  "elements": [
    {
      "id": "user",
      "kind": "source",
      "name": "사용자",
      "product": "user",
      "settings": {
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
      "settings": {
        "limit": 5000
      },
      "x": 200,
      "y": 0
    },
    {
      "id": "api",
      "kind": "compute",
      "name": "API 서버",
      "product": "eks",
      "settings": {
        "autoscale": {
          "enabled": true,
          "interval": 15,
          "max": 30,
          "method": "utilization",
          "min": 2,
          "perPod": 5,
          "scaleDownWait": 300,
          "startupTime": 30,
          "step": "double",
          "targetUtilization": 0.7,
          "wakeInterval": 30
        },
        "concurrency": 8,
        "count": 3,
        "nodes": {
          "callInterval": 1,
          "emptyWait": 0,
          "max": 10,
          "method": "karpenter",
          "min": 1,
          "podsPerNode": 4,
          "startupTime": 60
        },
        "workTime": 0.06
      },
      "x": 400,
      "y": 0
    },
    {
      "id": "db",
      "kind": "db",
      "name": "DB",
      "product": "rdsLarge",
      "settings": {
        "concurrency": 32,
        "workTime": 0.02
      },
      "x": 600,
      "y": 0
    }
  ],
  "connections": [
    {
      "from": "user",
      "id": "c1",
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "alb"
    },
    {
      "from": "alb",
      "id": "c2",
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "api"
    },
    {
      "from": "api",
      "id": "c3",
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "db"
    }
  ]
}`,
  idleWorker: `{
  "version": 4,
  "name": "쉬다가 깨어나는 워커",
  "duration": 300,
  "elements": [
    {
      "id": "user",
      "kind": "source",
      "name": "사용자",
      "product": "user",
      "settings": {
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
      "settings": {
        "autoscale": {
          "enabled": false,
          "interval": 15,
          "max": 30,
          "method": "utilization",
          "min": 2,
          "perPod": 5,
          "scaleDownWait": 300,
          "startupTime": 30,
          "step": "double",
          "targetUtilization": 0.7,
          "wakeInterval": 30
        },
        "concurrency": 8,
        "count": 8,
        "nodes": {
          "callInterval": 1,
          "emptyWait": 0,
          "max": 10,
          "method": "karpenter",
          "min": 1,
          "podsPerNode": 4,
          "startupTime": 60
        },
        "workTime": 0.06
      },
      "x": 200,
      "y": 0
    },
    {
      "id": "queue",
      "kind": "queue",
      "name": "큐",
      "product": "sqs",
      "settings": {
        "maxWait": 60
      },
      "x": 400,
      "y": 0
    },
    {
      "id": "worker",
      "kind": "compute",
      "name": "워커",
      "product": "eks",
      "settings": {
        "autoscale": {
          "enabled": true,
          "interval": 15,
          "max": 8,
          "method": "queue",
          "min": 0,
          "perPod": 5,
          "scaleDownWait": 300,
          "startupTime": 30,
          "step": "double",
          "targetUtilization": 0.7,
          "wakeInterval": 30
        },
        "concurrency": 8,
        "count": 0,
        "nodes": {
          "callInterval": 1,
          "emptyWait": 0,
          "max": 10,
          "method": "karpenter",
          "min": 1,
          "podsPerNode": 4,
          "startupTime": 60
        },
        "workTime": 0.06
      },
      "x": 600,
      "y": 0
    },
    {
      "id": "db",
      "kind": "db",
      "name": "DB",
      "product": "rdsLarge",
      "settings": {
        "concurrency": 32,
        "workTime": 0.02
      },
      "x": 800,
      "y": 0
    }
  ],
  "connections": [
    {
      "from": "user",
      "id": "c1",
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "api"
    },
    {
      "from": "api",
      "id": "c2",
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "queue"
    },
    {
      "from": "queue",
      "id": "c3",
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "worker"
    },
    {
      "from": "worker",
      "id": "c4",
      "retries": 0,
      "share": 1,
      "timeout": 3,
      "to": "db"
    }
  ]
}`,
} as const

// 브라우저에 저장된 값: 지금 문서(EKS 둘의 노드 설정을 서로 다르게 고친 "쉬다가 깨어나는 워커")와 방금 것(손대지 않은 예시)
export const V4_STORED_CURRENT = String.raw`{"modified":true,"file":"{\n  \"version\": 4,\n  \"name\": \"고친 워커\",\n  \"duration\": 300,\n  \"elements\": [\n    {\n      \"id\": \"user\",\n      \"kind\": \"source\",\n      \"name\": \"사용자\",\n      \"product\": \"user\",\n      \"settings\": {\n        \"requestsPerSecond\": 300,\n        \"shape\": \"burst\"\n      },\n      \"x\": 0,\n      \"y\": 0\n    },\n    {\n      \"id\": \"api\",\n      \"kind\": \"compute\",\n      \"name\": \"API 서버\",\n      \"product\": \"eks\",\n      \"settings\": {\n        \"autoscale\": {\n          \"enabled\": false,\n          \"interval\": 15,\n          \"max\": 30,\n          \"method\": \"utilization\",\n          \"min\": 2,\n          \"perPod\": 5,\n          \"scaleDownWait\": 300,\n          \"startupTime\": 30,\n          \"step\": \"double\",\n          \"targetUtilization\": 0.7,\n          \"wakeInterval\": 30\n        },\n        \"concurrency\": 8,\n        \"count\": 8,\n        \"nodes\": {\n          \"callInterval\": 20,\n          \"emptyWait\": 300,\n          \"max\": 12,\n          \"method\": \"clusterAutoscaler\",\n          \"min\": 2,\n          \"podsPerNode\": 6,\n          \"startupTime\": 90\n        },\n        \"workTime\": 0.06\n      },\n      \"x\": 200,\n      \"y\": 0\n    },\n    {\n      \"id\": \"queue\",\n      \"kind\": \"queue\",\n      \"name\": \"큐\",\n      \"product\": \"sqs\",\n      \"settings\": {\n        \"maxWait\": 60\n      },\n      \"x\": 400,\n      \"y\": 0\n    },\n    {\n      \"id\": \"worker\",\n      \"kind\": \"compute\",\n      \"name\": \"워커\",\n      \"product\": \"eks\",\n      \"settings\": {\n        \"autoscale\": {\n          \"enabled\": true,\n          \"interval\": 15,\n          \"max\": 8,\n          \"method\": \"queue\",\n          \"min\": 0,\n          \"perPod\": 5,\n          \"scaleDownWait\": 300,\n          \"startupTime\": 30,\n          \"step\": \"double\",\n          \"targetUtilization\": 0.7,\n          \"wakeInterval\": 30\n        },\n        \"concurrency\": 8,\n        \"count\": 0,\n        \"nodes\": {\n          \"callInterval\": 1,\n          \"emptyWait\": 0,\n          \"max\": 7,\n          \"method\": \"karpenter\",\n          \"min\": 3,\n          \"podsPerNode\": 3,\n          \"startupTime\": 45\n        },\n        \"workTime\": 0.06\n      },\n      \"x\": 600,\n      \"y\": 0\n    },\n    {\n      \"id\": \"db\",\n      \"kind\": \"db\",\n      \"name\": \"DB\",\n      \"product\": \"rdsLarge\",\n      \"settings\": {\n        \"concurrency\": 32,\n        \"workTime\": 0.02\n      },\n      \"x\": 800,\n      \"y\": 0\n    }\n  ],\n  \"connections\": [\n    {\n      \"from\": \"user\",\n      \"id\": \"c1\",\n      \"retries\": 0,\n      \"share\": 1,\n      \"timeout\": 3,\n      \"to\": \"api\"\n    },\n    {\n      \"from\": \"api\",\n      \"id\": \"c2\",\n      \"retries\": 0,\n      \"share\": 1,\n      \"timeout\": 3,\n      \"to\": \"queue\"\n    },\n    {\n      \"from\": \"queue\",\n      \"id\": \"c3\",\n      \"retries\": 0,\n      \"share\": 1,\n      \"timeout\": 3,\n      \"to\": \"worker\"\n    },\n    {\n      \"from\": \"worker\",\n      \"id\": \"c4\",\n      \"retries\": 0,\n      \"share\": 1,\n      \"timeout\": 3,\n      \"to\": \"db\"\n    }\n  ]\n}"}`
export const V4_STORED_KEPT = String.raw`{"modified":false,"file":"{\n  \"version\": 4,\n  \"name\": \"큐로 나눈 비동기 작업\",\n  \"duration\": 300,\n  \"elements\": [\n    {\n      \"id\": \"user\",\n      \"kind\": \"source\",\n      \"name\": \"사용자\",\n      \"product\": \"user\",\n      \"settings\": {\n        \"requestsPerSecond\": 500,\n        \"shape\": \"flat\"\n      },\n      \"x\": 0,\n      \"y\": 0\n    },\n    {\n      \"id\": \"alb\",\n      \"kind\": \"loadBalancer\",\n      \"name\": \"ALB\",\n      \"product\": \"alb\",\n      \"settings\": {\n        \"limit\": 5000\n      },\n      \"x\": 200,\n      \"y\": 0\n    },\n    {\n      \"id\": \"api\",\n      \"kind\": \"compute\",\n      \"name\": \"API 서버\",\n      \"product\": \"eks\",\n      \"settings\": {\n        \"autoscale\": {\n          \"enabled\": false,\n          \"interval\": 15,\n          \"max\": 30,\n          \"method\": \"utilization\",\n          \"min\": 2,\n          \"perPod\": 5,\n          \"scaleDownWait\": 300,\n          \"startupTime\": 30,\n          \"step\": \"double\",\n          \"targetUtilization\": 0.7,\n          \"wakeInterval\": 30\n        },\n        \"concurrency\": 8,\n        \"count\": 16,\n        \"nodes\": {\n          \"callInterval\": 1,\n          \"emptyWait\": 0,\n          \"max\": 10,\n          \"method\": \"karpenter\",\n          \"min\": 1,\n          \"podsPerNode\": 4,\n          \"startupTime\": 60\n        },\n        \"workTime\": 0.06\n      },\n      \"x\": 400,\n      \"y\": 0\n    },\n    {\n      \"id\": \"cache\",\n      \"kind\": \"cache\",\n      \"name\": \"캐시\",\n      \"product\": \"elasticache\",\n      \"settings\": {\n        \"hitRate\": 0.7,\n        \"limit\": 20000,\n        \"workTime\": 0.002\n      },\n      \"x\": 600,\n      \"y\": 0\n    },\n    {\n      \"id\": \"db\",\n      \"kind\": \"db\",\n      \"name\": \"DB\",\n      \"product\": \"rdsSmall\",\n      \"settings\": {\n        \"concurrency\": 8,\n        \"workTime\": 0.02\n      },\n      \"x\": 800,\n      \"y\": 0\n    },\n    {\n      \"id\": \"queue\",\n      \"kind\": \"queue\",\n      \"name\": \"큐\",\n      \"product\": \"sqs\",\n      \"settings\": {\n        \"maxWait\": 60\n      },\n      \"x\": 400,\n      \"y\": 180\n    },\n    {\n      \"id\": \"worker\",\n      \"kind\": \"compute\",\n      \"name\": \"작업 처리\",\n      \"product\": \"lambda\",\n      \"settings\": {\n        \"autoscale\": null,\n        \"concurrency\": 1,\n        \"count\": 30,\n        \"nodes\": null,\n        \"workTime\": 0\n      },\n      \"x\": 600,\n      \"y\": 180\n    },\n    {\n      \"id\": \"ai\",\n      \"kind\": \"externalApi\",\n      \"name\": \"외부 AI API\",\n      \"product\": \"externalAi\",\n      \"settings\": {\n        \"limitPerMinute\": 1800,\n        \"workTime\": 2\n      },\n      \"x\": 800,\n      \"y\": 180\n    }\n  ],\n  \"connections\": [\n    {\n      \"from\": \"user\",\n      \"id\": \"c1\",\n      \"retries\": 0,\n      \"share\": 1,\n      \"timeout\": 3,\n      \"to\": \"alb\"\n    },\n    {\n      \"from\": \"alb\",\n      \"id\": \"c2\",\n      \"retries\": 0,\n      \"share\": 1,\n      \"timeout\": 3,\n      \"to\": \"api\"\n    },\n    {\n      \"from\": \"api\",\n      \"id\": \"c3\",\n      \"retries\": 0,\n      \"share\": 1,\n      \"timeout\": 3,\n      \"to\": \"cache\"\n    },\n    {\n      \"from\": \"cache\",\n      \"id\": \"c4\",\n      \"retries\": 0,\n      \"share\": 1,\n      \"timeout\": 3,\n      \"to\": \"db\"\n    },\n    {\n      \"from\": \"api\",\n      \"id\": \"c5\",\n      \"retries\": 0,\n      \"share\": 0.02,\n      \"timeout\": 3,\n      \"to\": \"queue\"\n    },\n    {\n      \"from\": \"queue\",\n      \"id\": \"c6\",\n      \"retries\": 0,\n      \"share\": 1,\n      \"timeout\": 3,\n      \"to\": \"worker\"\n    },\n    {\n      \"from\": \"worker\",\n      \"id\": \"c7\",\n      \"retries\": 0,\n      \"share\": 1,\n      \"timeout\": 30,\n      \"to\": \"ai\"\n    }\n  ]\n}"}`
