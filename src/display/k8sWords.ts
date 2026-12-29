// 쿠버네티스의 말과 그 설명 한 줄(SPEC-010 "말"의 표). 화면의 어느 곳이든 이 말은 여기서 읽는다.
// 알아보기의 항목이 있는 말(Deployment·Pending)의 한 줄은 그 항목의 한 줄이다(SPEC-011 AC-26).
// 말은 두 언어가 같고, 한 줄은 읽을 때마다 지금 언어의 것이다(SPEC-021). 꺼낸 글자를 모듈의 상수로 굳히지 않는다.
// EKS 쪽에만 쓴다: Lambda 와 다른 종류의 말은 그대로다. React 를 모르는 순수한 값과 함수
import { kindLabel } from '../element/kinds'
import { k8sWords } from '../language/words/k8s'
import { ENTRY_BY_ID } from '../learn/entries'
import type { SimElement } from '../sim/architecture'
import { isDeployment } from '../sim/products'

export type K8sWord = {
  readonly word: string // 화면에 보이는 말
  readonly hint: string // 말에 올리면 뜨는 설명
}

export const K8S_WORDS = {
  deployment: { word: 'Deployment', get hint() { return ENTRY_BY_ID.deployment.one } },
  replicas: { word: 'replicas', get hint() { return k8sWords().replicas } },
  minReplicas: { word: 'minReplicas', get hint() { return k8sWords().minReplicas } },
  maxReplicas: { word: 'maxReplicas', get hint() { return k8sWords().maxReplicas } },
  requestsCpu: { word: 'requests.cpu', get hint() { return k8sWords().requestsCpu } },
  requestsMemory: { word: 'requests.memory', get hint() { return k8sWords().requestsMemory } },
  // 준비 확인이 없는 문서의 도는 파드. 있으면 둘로 갈린다(SPEC-022)
  running: { word: 'Running', get hint() { return k8sWords().running } },
  notReady: { word: 'Running 0/1', get hint() { return k8sWords().notReady } },
  ready: { word: 'Running 1/1', get hint() { return k8sWords().ready } },
  containerCreating: { word: 'ContainerCreating', get hint() { return k8sWords().containerCreating } },
  terminating: { word: 'Terminating', get hint() { return k8sWords().terminating } },
  maxSurge: { word: 'maxSurge', get hint() { return k8sWords().maxSurge } },
  maxUnavailable: { word: 'maxUnavailable', get hint() { return k8sWords().maxUnavailable } },
  pending: { word: 'Pending', get hint() { return ENTRY_BY_ID.pending.one } },
} as const satisfies Readonly<Record<string, K8sWord>>

// 요소 하나를 부르는 종류의 말: EKS 컴퓨트는 Deployment, 나머지는 종류 이름 그대로
export function kindWordOf(element: SimElement): { readonly word: string; readonly hint?: string } {
  return isDeployment(element) ? K8S_WORDS.deployment : { word: kindLabel(element.kind) }
}
