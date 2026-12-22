import type { ReactNode } from 'react'
import { formatCount } from '../display/format'
import { formatWhole } from '../display/tipFormat'
import { CAP_LABELS, type ClusterData, type ClusterNode, type PodSlot } from './clusterData'
import './Cluster.css'

type PodState = PodSlot | 'waiting'

const LEGEND: ReadonlyArray<{ state: PodState; label: string }> = [
  { state: 'running', label: '도는 중' },
  { state: 'starting', label: '뜨는 중' },
  { state: 'waiting', label: '자리 없음' },
]
// 노드당 파드 수가 이보다 많으면 상자 안의 칸을 한 줄에 넷이 아니라 여덟씩 놓는다(32개가 여덟 줄로 길어지지 않게)
const NARROW_BOX_MAX = 8
// "자리 없음" 묶음에 그리는 칸의 끝(여덟씩 네 줄). 개수에는 위 끝이 없어(100만도 된다) 다 그리면 화면이 멈춘다. 넘는 것은 칸 아래에 "+N" 으로
export const MAX_WAITING_PODS = 32

// 클러스터 칸(SPEC-006): 고른 컴퓨트의 지금 모습을 노드 상자와 파드 칸으로. 그래프 띠의 몸통에서 그래프의 오른쪽이나 아래에 놓인다.
// 그림 하나라 안의 글자·상자는 따로 읽히지 않고, 걸음마다 바뀌어도 읽지 않는다. 넘치면 가운데(노드 상자들)만 스크롤한다
export function Cluster({ data }: { data: ClusterData }) {
  const { name, running, readyNodes, cappedBy, nodes, waiting, down, summary } = data
  return (
    <div className="cluster" role="img" aria-label={summary}>
      <div className="cluster-head">
        <b className="cluster-name">{name}</b>
        <span>
          파드 {formatCount(running)} · 노드 {formatCount(readyNodes)}
        </span>
        {cappedBy && <b>{CAP_LABELS[cappedBy]}</b>}
      </div>
      <div className="cluster-nodes" data-down={down}>
        {nodes.map((node) => (
          <NodeBox key={node.number} node={node} />
        ))}
        {waiting > 0 && (
          <PodGroup box="waiting" label={`자리 없음 ${formatWhole(waiting)}`} wide>
            {Array.from({ length: Math.min(waiting, MAX_WAITING_PODS) }, (_, index) => (
              <Pod key={index} state="waiting" />
            ))}
            {waiting > MAX_WAITING_PODS && <span className="cluster-more">+{formatWhole(waiting - MAX_WAITING_PODS)}</span>}
          </PodGroup>
        )}
      </div>
      <div className="cluster-legend">
        {LEGEND.map(({ state, label }) => (
          <span key={state}>
            <Pod state={state} />
            {label}
          </span>
        ))}
      </div>
    </div>
  )
}

function NodeBox({ node: { number, ready, slots } }: { node: ClusterNode }) {
  return (
    <PodGroup box={ready ? 'ready' : 'starting'} label={ready ? `노드 ${number}` : '뜨는 중'} wide={slots.length > NARROW_BOX_MAX}>
      {slots.map((state, index) => (
        <Pod key={index} state={state} />
      ))}
    </PodGroup>
  )
}

// 글자 한 줄과 그 아래의 파드 칸들. 노드 상자(실선·점선)와 상자가 없는 "자리 없음" 묶음이 같이 쓴다
function PodGroup({ box, label, wide, children }: { box: 'ready' | 'starting' | 'waiting'; label: string; wide: boolean; children: ReactNode }) {
  return (
    <div className="cluster-box" data-box={box}>
      <span className="cluster-box-label">{label}</span>
      <div className="cluster-pods" data-wide={wide}>
        {children}
      </div>
    </div>
  )
}

function Pod({ state }: { state: PodState }) {
  return <i className="pod" data-pod={state} />
}
