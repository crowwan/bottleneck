// 결과의 클러스터 → 캔버스 틀의 머리 (SPEC-010 "캔버스의 틀"). React 를 모르는 순수 함수. 클러스터의 이름과 머리의 글자가 여기 있다
import { elementWords } from '../language/words/element'
import { clusterWords } from '../language/words/cluster'
import type { SimResult } from '../sim/step'
import { formatCount } from './format'
import { createShownClusterReader, isNodeCapped, type ClusterArchitectures, type ShownCluster } from './shownCluster'

// regionName: 리전의 이름(regionNames.ts 의 regionLabelOf). 리전이 둘 이상이면 이름에 리전이 든다(SPEC-018): "버지니아 · EKS 클러스터"
export function clusterNameOf(regionName: string | null): string {
  const { name } = clusterWords()
  return regionName === null ? name : `${regionName} · ${name}`
}

export type ClusterHead = {
  readonly up: number // 뜬 노드
  readonly starting: number // 뜨는 중인 노드
  readonly capped: boolean // "노드 최대"에 걸렸는가(isNodeCapped)
}

export function clusterHeadOf(shown: ShownCluster): ClusterHead {
  const { nodes } = shown.cluster
  const up = nodes.filter((node) => node.up).length
  return { up, starting: nodes.length - up, capped: isNodeCapped(shown) }
}

// 보이는 글자: "노드 3" 과 "+1"
export function nodeCountText(up: number): string {
  return clusterWords().nodes(formatCount(up))
}

export function startingText(starting: number): string {
  return `+${formatCount(starting)}`
}

// 단추의 이름. "+1" 은 읽으면 뜻이 없어 "뜨는 중 1" 로. 고른 것은 요소 블록처럼 이름 끝에
export function clusterHeadLabel({ up, starting, capped }: ClusterHead, selected: boolean, regionName: string | null = null): string {
  const words = clusterWords()
  return [
    clusterNameOf(regionName),
    nodeCountText(up),
    ...(starting > 0 ? [`${words.starting} ${formatCount(starting)}`] : []),
    ...(capped ? [words.caps.nodes] : []),
    ...(selected ? [elementWords().picked] : []),
  ].join(', ')
}

// 머리의 값을 읽는다. 보일 모습은 클러스터 칸과 같은 것이다(shownCluster.ts). Deployment 가 없으면 null, 수가 그대로면 앞의 객체를 그대로 준다(걸음마다 다시 그리지 않게)
export function createClusterHeadReader(): (pickedId: string | null, architectures: ClusterArchitectures, result: SimResult) => ClusterHead | null {
  const readShown = createShownClusterReader()
  let last: ClusterHead | null = null
  return (pickedId, architectures, result) => {
    const shown = readShown(pickedId, architectures, result)
    if (shown === null) return null

    const next = clusterHeadOf(shown)
    if (last === null || last.up !== next.up || last.starting !== next.starting || last.capped !== next.capped) last = next
    return last
  }
}
