import type { ResourceUsage } from '../cluster/clusterData'
import { usageTipOf } from '../cluster/clusterText'

// 들어가고 나오는 단추의 글자(SPEC-017)
export const ENTER_LABEL = '클러스터 안으로 들어가기'
export const LEAVE_LABEL = '흐름으로'

const NBSP = '\u00a0' // 줄이 바뀌지 않는 빈칸

// 노드 판에 올리면 뜨는 정보: "CPU 1,800m / 1,930m · 메모리 4,096Mi / 7,518Mi". 뜨는 정보의 폭에 다 들지 않아 두 줄이 된다. 줄은 둘 사이에서만 바뀐다
export function nodeTipOf(usage: ResourceUsage): string {
  return (['cpu', 'memory'] as const).map((resource) => usageTipOf(resource, usage).replaceAll(' ', NBSP)).join(`${NBSP}· `)
}
