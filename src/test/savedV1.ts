// v0.1.0 이 실제로 쓴 저장 형식 판 1 의 글자(예시 "API 서버 + DB"). SPEC-005 AC-39 가 이 글자가 그대로 열리는지 본다.
// 태그 v0.1.0 의 serializeArchitecture 로 뽑았다. 지금 코드로 다시 만들거나 고치지 않는다
export const V1_API_DB_TEXT = `{
  "version": 1,
  "name": "API 서버 + DB",
  "elements": [
    {
      "id": "user",
      "kind": "source",
      "name": "사용자",
      "product": "user",
      "settings": {
        "requestsPerSecond": 200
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
}`
