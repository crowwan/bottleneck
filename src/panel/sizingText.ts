// 설정 패널의 노드 크기 줄(SPEC-012 "설정 패널"). 값을 받아 한 문장으로만 만든다. React 를 모르는 순수 함수.
// 패널에는 설명 줄({ type: 'note', text })로 놓는다
import type { Resource, ResourceAmounts } from '../cluster/clusterData'
import { RESOURCE_LABELS, resourceText } from '../display/resourceText'
import { formatWhole } from '../display/tipFormat'

// 한 Deployment 의 파드만 놓을 때 노드 하나에 몇 개인가
export type NodeFit =
  | { readonly fits: true; readonly instance: string; readonly count: number; readonly first: Resource | 'maxPods' } // first: 먼저 차는 것
  | { readonly fits: false; readonly instance: string; readonly over: Resource; readonly allocatable: number } // over: 줄 수 있는 양(allocatable)보다 큰 요청

const FIRST_TEXTS: Readonly<Record<Resource | 'maxPods', string>> = {
  cpu: 'CPU 가 먼저 찬다',
  memory: '메모리가 먼저 찬다',
  maxPods: '파드 수 상한에 먼저 닿는다',
}

// "m7g.large 하나에 4개 — CPU 가 먼저 찬다" / "m7g.large 에는 놓이지 않는다 — CPU 요청이 줄 수 있는 양(1,930m)보다 크다"
export function fitText(fit: NodeFit): string {
  if (fit.fits) return `${fit.instance} 하나에 ${formatWhole(fit.count)}개 — ${FIRST_TEXTS[fit.first]}`
  return `${fit.instance} 에는 놓이지 않는다 — ${RESOURCE_LABELS[fit.over]} 요청이 줄 수 있는 양(${resourceText(fit.over, fit.allocatable)})보다 크다`
}

// "줄 수 있는 양 CPU 1,930m · 메모리 7,518Mi · 파드 29개까지"
export function allocatableText({ cpu, memory }: ResourceAmounts, maxPods: number): string {
  return `줄 수 있는 양 ${RESOURCE_LABELS.cpu} ${resourceText('cpu', cpu)} · ${RESOURCE_LABELS.memory} ${resourceText('memory', memory)} · 파드 ${formatWhole(maxPods)}개까지`
}
