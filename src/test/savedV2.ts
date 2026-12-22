// SPEC-005(v0.1.0 뒤, 판 3 전)가 실제로 쓴 저장 형식 판 2 의 글자. SPEC-006 AC-36 이 이 글자가 그대로 열리는지 본다.
// 형식을 판 3 으로 바꾸기 전의 main(9cfb044)의 serializeArchitecture 와 saveWorkspace 로 뽑았다. 지금 코드로 다시 만들거나 고치지 않는다

// 내보낸 파일: 예시 넷
export const V2_EXAMPLE_TEXTS = {
  apiDb: `{
  "version": 2,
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
          "min": 2,
          "startupTime": 30,
          "targetUtilization": 0.7
        },
        "concurrency": 8,
        "count": 16,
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
  "version": 2,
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
          "min": 2,
          "startupTime": 30,
          "targetUtilization": 0.7
        },
        "concurrency": 8,
        "count": 16,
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
  "version": 2,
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
          "min": 2,
          "startupTime": 30,
          "targetUtilization": 0.7
        },
        "concurrency": 8,
        "count": 16,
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
  "version": 2,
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
          "min": 2,
          "startupTime": 30,
          "targetUtilization": 0.7
        },
        "concurrency": 8,
        "count": 3,
        "workTime": 0.06
      },
      "x": 400,
      "y": 0
    },
    {
      "id": "db",
      "kind": "db",
      "name": "DB",
      "product": "rdsMedium",
      "settings": {
        "concurrency": 16,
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
} as const

// 브라우저 저장소의 값: 지금 문서(손대지 않은 "자동 확장하는 API")와 방금 것(이름을 바꾼 "큐로 나눈 비동기 작업")
export const V2_STORED_CURRENT = String.raw`{"modified":false,"file":"{\n  \"version\": 2,\n  \"name\": \"자동 확장하는 API\",\n  \"duration\": 300,\n  \"elements\": [\n    {\n      \"id\": \"user\",\n      \"kind\": \"source\",\n      \"name\": \"사용자\",\n      \"product\": \"user\",\n      \"settings\": {\n        \"requestsPerSecond\": 600,\n        \"shape\": \"spike\"\n      },\n      \"x\": 0,\n      \"y\": 0\n    },\n    {\n      \"id\": \"alb\",\n      \"kind\": \"loadBalancer\",\n      \"name\": \"ALB\",\n      \"product\": \"alb\",\n      \"settings\": {\n        \"limit\": 5000\n      },\n      \"x\": 200,\n      \"y\": 0\n    },\n    {\n      \"id\": \"api\",\n      \"kind\": \"compute\",\n      \"name\": \"API 서버\",\n      \"product\": \"eks\",\n      \"settings\": {\n        \"autoscale\": {\n          \"enabled\": true,\n          \"interval\": 15,\n          \"max\": 30,\n          \"min\": 2,\n          \"startupTime\": 30,\n          \"targetUtilization\": 0.7\n        },\n        \"concurrency\": 8,\n        \"count\": 3,\n        \"workTime\": 0.06\n      },\n      \"x\": 400,\n      \"y\": 0\n    },\n    {\n      \"id\": \"db\",\n      \"kind\": \"db\",\n      \"name\": \"DB\",\n      \"product\": \"rdsMedium\",\n      \"settings\": {\n        \"concurrency\": 16,\n        \"workTime\": 0.02\n      },\n      \"x\": 600,\n      \"y\": 0\n    }\n  ],\n  \"connections\": [\n    {\n      \"from\": \"user\",\n      \"id\": \"c1\",\n      \"retries\": 0,\n      \"share\": 1,\n      \"timeout\": 3,\n      \"to\": \"alb\"\n    },\n    {\n      \"from\": \"alb\",\n      \"id\": \"c2\",\n      \"retries\": 0,\n      \"share\": 1,\n      \"timeout\": 3,\n      \"to\": \"api\"\n    },\n    {\n      \"from\": \"api\",\n      \"id\": \"c3\",\n      \"retries\": 0,\n      \"share\": 1,\n      \"timeout\": 3,\n      \"to\": \"db\"\n    }\n  ]\n}"}`
export const V2_STORED_KEPT = String.raw`{"modified":true,"file":"{\n  \"version\": 2,\n  \"name\": \"고친 비동기 작업\",\n  \"duration\": 300,\n  \"elements\": [\n    {\n      \"id\": \"user\",\n      \"kind\": \"source\",\n      \"name\": \"사용자\",\n      \"product\": \"user\",\n      \"settings\": {\n        \"requestsPerSecond\": 500,\n        \"shape\": \"flat\"\n      },\n      \"x\": 0,\n      \"y\": 0\n    },\n    {\n      \"id\": \"alb\",\n      \"kind\": \"loadBalancer\",\n      \"name\": \"ALB\",\n      \"product\": \"alb\",\n      \"settings\": {\n        \"limit\": 5000\n      },\n      \"x\": 200,\n      \"y\": 0\n    },\n    {\n      \"id\": \"api\",\n      \"kind\": \"compute\",\n      \"name\": \"API 서버\",\n      \"product\": \"eks\",\n      \"settings\": {\n        \"autoscale\": {\n          \"enabled\": false,\n          \"interval\": 15,\n          \"max\": 30,\n          \"min\": 2,\n          \"startupTime\": 30,\n          \"targetUtilization\": 0.7\n        },\n        \"concurrency\": 8,\n        \"count\": 16,\n        \"workTime\": 0.06\n      },\n      \"x\": 400,\n      \"y\": 0\n    },\n    {\n      \"id\": \"cache\",\n      \"kind\": \"cache\",\n      \"name\": \"캐시\",\n      \"product\": \"elasticache\",\n      \"settings\": {\n        \"hitRate\": 0.7,\n        \"limit\": 20000,\n        \"workTime\": 0.002\n      },\n      \"x\": 600,\n      \"y\": 0\n    },\n    {\n      \"id\": \"db\",\n      \"kind\": \"db\",\n      \"name\": \"DB\",\n      \"product\": \"rdsSmall\",\n      \"settings\": {\n        \"concurrency\": 8,\n        \"workTime\": 0.02\n      },\n      \"x\": 800,\n      \"y\": 0\n    },\n    {\n      \"id\": \"queue\",\n      \"kind\": \"queue\",\n      \"name\": \"큐\",\n      \"product\": \"sqs\",\n      \"settings\": {\n        \"maxWait\": 60\n      },\n      \"x\": 400,\n      \"y\": 180\n    },\n    {\n      \"id\": \"worker\",\n      \"kind\": \"compute\",\n      \"name\": \"작업 처리\",\n      \"product\": \"lambda\",\n      \"settings\": {\n        \"autoscale\": null,\n        \"concurrency\": 1,\n        \"count\": 30,\n        \"workTime\": 0\n      },\n      \"x\": 600,\n      \"y\": 180\n    },\n    {\n      \"id\": \"ai\",\n      \"kind\": \"externalApi\",\n      \"name\": \"외부 AI API\",\n      \"product\": \"externalAi\",\n      \"settings\": {\n        \"limitPerMinute\": 1800,\n        \"workTime\": 2\n      },\n      \"x\": 800,\n      \"y\": 180\n    }\n  ],\n  \"connections\": [\n    {\n      \"from\": \"user\",\n      \"id\": \"c1\",\n      \"retries\": 0,\n      \"share\": 1,\n      \"timeout\": 3,\n      \"to\": \"alb\"\n    },\n    {\n      \"from\": \"alb\",\n      \"id\": \"c2\",\n      \"retries\": 0,\n      \"share\": 1,\n      \"timeout\": 3,\n      \"to\": \"api\"\n    },\n    {\n      \"from\": \"api\",\n      \"id\": \"c3\",\n      \"retries\": 0,\n      \"share\": 1,\n      \"timeout\": 3,\n      \"to\": \"cache\"\n    },\n    {\n      \"from\": \"cache\",\n      \"id\": \"c4\",\n      \"retries\": 0,\n      \"share\": 1,\n      \"timeout\": 3,\n      \"to\": \"db\"\n    },\n    {\n      \"from\": \"api\",\n      \"id\": \"c5\",\n      \"retries\": 0,\n      \"share\": 0.02,\n      \"timeout\": 3,\n      \"to\": \"queue\"\n    },\n    {\n      \"from\": \"queue\",\n      \"id\": \"c6\",\n      \"retries\": 0,\n      \"share\": 1,\n      \"timeout\": 3,\n      \"to\": \"worker\"\n    },\n    {\n      \"from\": \"worker\",\n      \"id\": \"c7\",\n      \"retries\": 0,\n      \"share\": 1,\n      \"timeout\": 30,\n      \"to\": \"ai\"\n    }\n  ]\n}"}`
