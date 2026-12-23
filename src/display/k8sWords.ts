// 쿠버네티스의 말과 그 설명 한 줄(SPEC-010 "말"의 표). 화면의 어느 곳이든 이 말은 여기서 읽는다.
// EKS 쪽에만 쓴다: Lambda 와 다른 종류의 말은 그대로다. React 를 모르는 순수한 값과 함수
import { KIND_LABELS } from '../element/kinds'
import type { SimElement } from '../sim/architecture'
import { isDeployment } from '../sim/products'

export type K8sWord = {
  readonly word: string // 화면에 보이는 말
  readonly hint: string // 말에 올리면 뜨는 설명
}

export const K8S_WORDS = {
  deployment: { word: 'Deployment', hint: '같은 파드를 여럿 띄우는 워크로드' },
  replicas: { word: 'replicas', hint: 'Deployment 의 파드 수' },
  minReplicas: { word: 'minReplicas', hint: '파드 확장이 지키는 가장 적은 파드 수' },
  maxReplicas: { word: 'maxReplicas', hint: '파드 확장이 지키는 가장 많은 파드 수' },
  running: { word: 'Running', hint: '처리 한도에 드는 파드' },
  containerCreating: { word: 'ContainerCreating', hint: '노드에 놓였고 파드가 뜨는 시간이 지나는 중' },
  pending: { word: 'Pending', hint: '만들어졌지만 놓일 노드가 없다' },
} as const satisfies Readonly<Record<string, K8sWord>>

// 요소 하나를 부르는 종류의 말: EKS 컴퓨트는 Deployment, 나머지는 종류 이름 그대로
export function kindWordOf(element: SimElement): { readonly word: string; readonly hint?: string } {
  return isDeployment(element) ? K8S_WORDS.deployment : { word: KIND_LABELS[element.kind] }
}
