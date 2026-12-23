import { formatUsage, formatWhole } from '../display/tipFormat'
import { RESOURCE_LABELS } from '../display/resourceText'
import { MAX_NODE_PODS, type Resource, type ResourceUsage, type SizedNode } from './clusterData'
import { REGION_PREFIX, shareOf, sizedNodeLabelOf, ZONES, zoneOf } from './clusterText'
import { Pod } from './Pod'

// 가용 영역 셋의 묶음(SPEC-012 "클러스터 칸"): 세로로 나란한 셋, 묶음마다 이름표. 노드는 번호 차례로 돌아가며 놓이고, 노드가 없는 영역도 자리는 남는다
export function ZoneGroups({ nodes }: { nodes: readonly SizedNode[] }) {
  return (
    <div className="cluster-zones">
      {ZONES.map((zone) => (
        <div key={zone} className="cluster-zone" data-zone={zone}>
          {/* 줄이 바뀔 수 있는 자리(wbr)에서 넘쳐 앞이 가려지면 "2a" 만 남는다 */}
          <span className="cluster-zone-label">
            <span>
              <span className="cluster-region">{REGION_PREFIX}</span>
              <wbr />
              {`2${zone}`}
            </span>
          </span>
          <div className="cluster-zone-nodes">
            {nodes
              .filter(({ number }) => zoneOf(number) === zone)
              .map((node) => (
                <SizedNodeBox key={node.number} node={node} />
              ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function SizedNodeBox({ node }: { node: SizedNode }) {
  const { number, ready, usage, pods, room = 0 } = node
  return (
    <div className="cluster-box" data-box={ready ? 'ready' : 'starting'} data-node={number}>
      <span className="cluster-box-label">{sizedNodeLabelOf(node)}</span>
      <div className="node-usage">
        <UsageBar resource="cpu" usage={usage} />
        <UsageBar resource="memory" usage={usage} />
      </div>
      <div className="node-pods">
        {pods.slice(0, MAX_NODE_PODS).map((pod, index) => (
          <Pod key={index} pod={pod} />
        ))}
        {pods.length > MAX_NODE_PODS && <span className="node-more">+{formatWhole(pods.length - MAX_NODE_PODS)}</span>}
        {Array.from({ length: room }, (_, index) => (
          <i key={`room-${index}`} className="pod" data-pod="room" />
        ))}
      </div>
    </div>
  )
}

// 막대 하나: 이름, 길이, 백분율. 길이와 숫자가 같은 값을 말해 색을 못 봐도 읽힌다
function UsageBar({ resource, usage }: { resource: Resource; usage: ResourceUsage }) {
  const share = shareOf(resource, usage)
  return (
    <div className="node-usage-row" data-resource={resource}>
      <span className="node-usage-name">{RESOURCE_LABELS[resource]}</span>
      <span className="node-usage-track">
        <span className="node-usage-fill" style={{ width: `${Math.min(share, 1) * 100}%` }} />
      </span>
      <span className="node-usage-value">{formatUsage(share)}</span>
    </div>
  )
}
