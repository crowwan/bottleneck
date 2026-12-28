// CPU · 메모리의 이름과 단위(SPEC-012 "말"). 클러스터 칸과 설정 패널이 같이 쓴다. React 를 모르는 순수 함수
import { clusterWords } from '../language/words/cluster'
import type { PodRequests } from '../sim/architecture'
import { formatWhole } from './tipFormat'

// 자리를 재는 두 가지. CPU 는 m, 메모리는 Mi
export type Resource = keyof PodRequests

export function resourceLabel(resource: Resource): string {
  return clusterWords().resources[resource]
}

const UNITS: Readonly<Record<Resource, string>> = { cpu: 'm', memory: 'Mi' }

// "1,930m", "7,518Mi"
export function resourceText(resource: Resource, amount: number): string {
  return `${formatWhole(amount)}${UNITS[resource]}`
}
