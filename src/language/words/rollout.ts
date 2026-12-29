// 롤링 배포의 모습(SPEC-024 "보기"): 범례의 "새 버전", 카드의 묶음 "배포"의 맨 위와 접힌 한 줄, 올리면 뜨는 정보, 그래프의 구간. 묶음의 칸은 panel.ts 에 있다
import { wordsOf } from '../language'

const ko = {
  rollingOut: '배포 중',
  newVersion: '새 버전',
  newVersionHint: '이번 배포가 띄운 파드(새 ReplicaSet)',
  updated: (count: string, replicas: string) => `새 버전 ${count}/${replicas}`,
  none: '아직 배포하지 않았습니다',
  took: (length: string) => `배포에 ${length}`,
  failures: (count: string) => `배포 동안 실패한 요청 약 ${count}건`,
  band: '배포', // 그래프의 구간 위
}

const en = {
  rollingOut: 'Rolling out',
  newVersion: 'New version',
  newVersionHint: 'Pods started by this rollout (the new ReplicaSet)',
  updated: (count, replicas) => `New version ${count}/${replicas}`,
  none: 'No rollout yet',
  took: (length) => `Rollout took ${length}`,
  failures: (count) => `About ${count} requests failed during the rollout`,
  band: 'Rollout',
} satisfies typeof ko

export const rolloutWords = wordsOf({ ko, en })
