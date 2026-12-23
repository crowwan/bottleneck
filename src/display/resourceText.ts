// CPU · 메모리의 이름과 단위(SPEC-012 "말"). 클러스터 칸과 설정 패널이 같이 쓴다. React 를 모르는 순수 함수
import type { Resource } from '../cluster/clusterData'
import { formatWhole } from './tipFormat'

export const RESOURCE_LABELS: Readonly<Record<Resource, string>> = { cpu: 'CPU', memory: '메모리' }

const UNITS: Readonly<Record<Resource, string>> = { cpu: 'm', memory: 'Mi' }

// "1,930m", "7,518Mi"
export function resourceText(resource: Resource, amount: number): string {
  return `${formatWhole(amount)}${UNITS[resource]}`
}
