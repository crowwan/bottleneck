import { formatUsage, formatWhole } from '../display/tipFormat'
import { resourceLabel, type Resource } from '../display/resourceText'
import { clusterWords } from '../language/words/cluster'
import type { RegionCode } from '../sim/architecture'
import { zonePrefixOf } from '../sim/regions'
import { MAX_NODE_PODS, type ClusterNode, type ResourceUsage } from './clusterData'
import { nodeLabelOf, shareOf, zoneNameOf, ZONES, zoneOf } from './clusterText'
import { Pod } from './Pod'

// 가용 영역 셋의 묶음(SPEC-012 "클러스터 칸"): 세로로 나란한 셋, 묶음마다 이름표. 노드는 번호 차례로 돌아가며 놓이고, 노드가 없는 영역도 자리는 남는다
export function ZoneGroups({ nodes, regionCode }: { nodes: readonly ClusterNode[]; regionCode: RegionCode }) {
  return (
    <div className="cluster-zones">
      {ZONES.map((zone) => (
        <div key={zone} className="cluster-zone" data-zone={zone}>
          {/* 줄이 바뀔 수 있는 자리(wbr)에서 넘쳐 앞이 가려지면 "2a" 만 남는다 */}
          <span className="cluster-zone-label">
            <span>
              <span className="cluster-region">{zonePrefixOf(regionCode)}</span>
              <wbr />
              {zoneNameOf(regionCode, zone)}
            </span>
          </span>
          <div className="cluster-zone-nodes">
            {nodes
              .filter(({ number }) => zoneOf(number) === zone)
              .map((node) => (
                <NodeBox key={node.number} node={node} />
              ))}
          </div>
        </div>
      ))}
    </div>
  )
}

// 한 줄에 드는 파드 칸의 수(--node-name-w). 넘으면 칸들이 막대 아래로 내려가 상자의 폭을 다 쓴다
const PODS_BESIDE_BAR = 4

// 두 줄 상자: "노드 3" 옆에 CPU 막대, 파드 칸 옆에 메모리 막대. 어느 막대인지는 범례의 "위 막대 CPU · 아래 막대 메모리"가 한 번 말한다
function NodeBox({ node }: { node: ClusterNode }) {
  const { number, ready, usage, pods } = node
  return (
    <div className="cluster-box" data-box={ready ? 'ready' : 'starting'} data-node={number}>
      <span className="cluster-box-label">{nodeLabelOf(node)}</span>
      <UsageBar resource="cpu" usage={usage} />
      <div className="node-pods" data-below={pods.length > PODS_BESIDE_BAR || undefined}>
        {pods.slice(0, MAX_NODE_PODS).map((pod, index) => (
          <Pod key={index} pod={pod} />
        ))}
        {pods.length > MAX_NODE_PODS && <span className="cluster-more">+{formatWhole(pods.length - MAX_NODE_PODS)}</span>}
      </div>
      <UsageBar resource="memory" usage={usage} />
    </div>
  )
}

// 막대 하나: 길이와 백분율. 둘이 같은 값을 말해 색을 못 봐도 읽힌다
function UsageBar({ resource, usage }: { resource: Resource; usage: ResourceUsage }) {
  const share = shareOf(resource, usage)
  return (
    <div className="node-usage" data-resource={resource}>
      <span className="node-usage-track">
        <span className="node-usage-fill" style={{ width: `${Math.min(share, 1) * 100}%` }} />
      </span>
      <span className="node-usage-value">{formatUsage(share)}</span>
    </div>
  )
}

// 막대의 자리와 이름. 상자마다 적지 않고 범례에 한 번만 둔다
export function UsageKey() {
  return (
    <>
      <span className="cluster-usage-key" data-key="cpu">{clusterWords().topBar(resourceLabel('cpu'))}</span>
      <span className="cluster-usage-key" data-key="memory">{clusterWords().bottomBar(resourceLabel('memory'))}</span>
    </>
  )
}
