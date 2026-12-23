// 설정 패널의 노드 크기 줄(SPEC-012 "설정 패널"). 자리는 계산과 같은 함수(src/sim/room.ts)로 재고, 여기서는 한 문장으로만 만든다. React 를 모르는 순수 함수.
// 패널에는 설명 줄({ type: 'note', text })로 놓는다
import { RESOURCE_LABELS, resourceText } from '../display/resourceText'
import { formatWhole } from '../display/tipFormat'
import type { InstanceType, PodRequests } from '../sim/architecture'
import { INSTANCES } from '../sim/instances'
import { emptyRoomOf, fitOf, type Fit } from '../sim/room'

const FIRST_TEXTS: Readonly<Record<Fit['limitedBy'], string>> = {
  cpu: 'CPU 가 먼저 찬다',
  memory: '메모리가 먼저 찬다',
  pods: '파드 수 상한에 먼저 닿는다',
}

// 한 Deployment 의 파드만 놓을 때 노드 하나에 몇 개인가
// "m7g.large 하나에 4개 — CPU 가 먼저 찬다" / "m7g.large 에는 놓이지 않는다 — CPU 요청이 줄 수 있는 양(1,930m)보다 크다"
export function fitText(instanceType: InstanceType, requests: PodRequests): string {
  const { count, limitedBy } = fitOf(emptyRoomOf(instanceType), requests)
  // 파드 수 상한은 늘 1 이상이라 하나도 들어가지 않는 까닭은 CPU 나 메모리다
  if (count > 0 || limitedBy === 'pods') return `${instanceType} 하나에 ${formatWhole(count)}개 — ${FIRST_TEXTS[limitedBy]}`
  const allocatable = resourceText(limitedBy, INSTANCES[instanceType].allocatable[limitedBy])
  return `${instanceType} 에는 놓이지 않는다 — ${RESOURCE_LABELS[limitedBy]} 요청이 줄 수 있는 양(${allocatable})보다 크다`
}

// "줄 수 있는 양 CPU 1,930m · 메모리 7,518Mi · 파드 29개까지"
export function allocatableText(instanceType: InstanceType): string {
  const { allocatable, maxPods } = INSTANCES[instanceType]
  const amounts = [`${RESOURCE_LABELS.cpu} ${resourceText('cpu', allocatable.cpu)}`, `${RESOURCE_LABELS.memory} ${resourceText('memory', allocatable.memory)}`]
  return `줄 수 있는 양 ${amounts.join(' · ')} · 파드 ${formatWhole(maxPods)}개까지`
}

// 인스턴스 종류를 고르는 줄의 글자: "m7g.large · 2 vCPU · 8 GiB"
export function instanceLabel(instanceType: InstanceType): string {
  const { vcpu, memory } = INSTANCES[instanceType]
  return `${instanceType} · ${vcpu} vCPU · ${memory} GiB`
}
