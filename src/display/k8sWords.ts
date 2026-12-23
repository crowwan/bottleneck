// 쿠버네티스의 말과 그 설명 한 줄(SPEC-010 "말"의 표). 화면의 어느 곳이든 이 말은 여기서 읽는다.
// 알아보기의 항목이 있는 말(Deployment·Pending)의 한 줄은 그 항목의 한 줄이다(SPEC-011 AC-26).
// EKS 쪽에만 쓴다: Lambda 와 다른 종류의 말은 그대로다. React 를 모르는 순수한 값과 함수
import { KIND_LABELS } from '../element/kinds'
import { ENTRY_BY_ID } from '../learn/entries'
import type { SimElement } from '../sim/architecture'
import { isDeployment } from '../sim/products'

export type K8sWord = {
  readonly word: string // 화면에 보이는 말
  readonly hint: string // 말에 올리면 뜨는 설명
}

export const K8S_WORDS = {
  deployment: { word: 'Deployment', hint: ENTRY_BY_ID.deployment.one },
  replicas: { word: 'replicas', hint: 'Deployment 의 파드 수' },
  minReplicas: { word: 'minReplicas', hint: '파드 확장이 지키는 가장 적은 파드 수' },
  maxReplicas: { word: 'maxReplicas', hint: '파드 확장이 지키는 가장 많은 파드 수' },
  requestsCpu: { word: 'requests.cpu', hint: '파드 하나가 노드에서 차지하는 CPU 의 자리(1,000m = vCPU 하나)' },
  requestsMemory: { word: 'requests.memory', hint: '파드 하나가 노드에서 차지하는 메모리의 자리' },
  running: { word: 'Running', hint: '처리 한도에 드는 파드' },
  containerCreating: { word: 'ContainerCreating', hint: '노드에 놓였고 파드가 뜨는 시간이 지나는 중' },
  pending: { word: 'Pending', hint: ENTRY_BY_ID.pending.one },
} as const satisfies Readonly<Record<string, K8sWord>>

// 요소 하나를 부르는 종류의 말: EKS 컴퓨트는 Deployment, 나머지는 종류 이름 그대로
export function kindWordOf(element: SimElement): { readonly word: string; readonly hint?: string } {
  return isDeployment(element) ? K8S_WORDS.deployment : { word: KIND_LABELS[element.kind] }
}
