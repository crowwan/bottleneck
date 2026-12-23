import { memo, useCallback, useState, type PointerEvent, type ReactNode } from 'react'
import { formatCount } from '../display/format'
import { formatWhole } from '../display/tipFormat'
import { useWordTip } from '../tip/useWordTip'
import { WordTip } from '../tip/WordTip'
import type { ClusterData, ClusterNode, ClusterPod, PodState } from './clusterData'
import { CAP_LABELS, nodeLabelOf, OTHERS_LABEL, POD_WORDS, podTipOf } from './clusterText'
import { PodTip } from './PodTip'
import './Cluster.css'

const LEGEND: readonly PodState[] = ['running', 'starting', 'waiting']
// 노드에 그리는 칸이 이보다 많으면 상자 안의 칸을 한 줄에 넷이 아니라 여덟씩 놓는다(32개가 여덟 줄로 길어지지 않게)
const NARROW_BOX_MAX = 8

// 포인터 아래의 칸. 파드가 아니라 자리를 기억해, 포인터가 그대로인 채 그 자리의 파드가 바뀌면 글자도 바뀐다
type PodSpot = {
  readonly node: number | null // 노드의 번호. null 이면 "Pending" 묶음
  readonly seat: number
  readonly x: number
  readonly y: number
}

// 클러스터 칸(SPEC-006, SPEC-010): 클러스터의 지금 모습을 노드 상자와 파드 칸으로, 칸에 올리면 그 파드의 정보. 그래프 띠의 몸통에서 그래프의 오른쪽이나 아래에 놓인다.
// 포인터가 움직일 때는 뜨는 정보만 다시 그린다(그림은 memo — 파드 칸이 수천 개일 수 있다)
export function Cluster({ data }: { data: ClusterData }) {
  const [spot, setSpot] = useState<PodSpot | null>(null)
  const close = useCallback(() => setSpot(null), [])
  const pod = spot === null ? undefined : podAt(data, spot)
  return (
    <>
      <ClusterPicture data={data} onSpot={setSpot} />
      {spot !== null && pod !== undefined && <PodTip text={podTipOf(pod)} x={spot.x} y={spot.y} onClose={close} />}
    </>
  )
}

// 그림 하나라 안의 글자·상자는 따로 읽히지 않고, 걸음마다 바뀌어도 읽지 않는다. 넘치면 가운데(노드 상자들)만 스크롤한다
const ClusterPicture = memo(function ClusterPicture({ data, onSpot }: { data: ClusterData; onSpot: (spot: PodSpot | null) => void }) {
  const { name, running, readyNodes, cappedBy, nodes, waiting, waitingPods, hasOthers, summary } = data
  // 터치는 눌러서 띄우고 손가락을 떼도 남는다(다른 곳을 누르면 PodTip 이 닫는다). 마우스는 따라다닌다
  function hover(event: PointerEvent<HTMLElement>): void {
    if (event.pointerType !== 'touch') onSpot(spotOf(event))
  }
  return (
    <div className="cluster" role="img" aria-label={summary}>
      <div className="cluster-head">
        <b className="cluster-name">{name}</b>
        <span>
          파드 {formatCount(running)} · 노드 {formatCount(readyNodes)}
        </span>
        {cappedBy && <b>{CAP_LABELS[cappedBy]}</b>}
      </div>
      <div
        className="cluster-nodes"
        onPointerMove={hover}
        onPointerDown={(event) => onSpot(spotOf(event))}
        onPointerLeave={(event) => event.pointerType !== 'touch' && onSpot(null)}
        onScroll={() => onSpot(null)}
      >
        {nodes.map((node) => (
          <NodeBox key={node.number} node={node} />
        ))}
        {waiting > 0 && (
          <PodGroup box="waiting" label={`${POD_WORDS.waiting.word} ${formatWhole(waiting)}`} wide>
            {waitingPods.map((pod, index) => (
              <Pod key={index} pod={pod} />
            ))}
            {waiting > waitingPods.length && <span className="cluster-more">+{formatWhole(waiting - waitingPods.length)}</span>}
          </PodGroup>
        )}
      </div>
      <div className="cluster-legend">
        {LEGEND.map((state) => (
          <LegendWord key={state} state={state} />
        ))}
        {hasOthers && (
          <span>
            <i className="pod" data-pod="running" data-other />
            {OTHERS_LABEL}
          </span>
        )}
      </div>
    </div>
  )
})

// 범례의 말 하나. 올리면 설명 한 줄이 뜬다. 칸은 그림 하나라 포커스는 받지 않는다(SPEC-010 "클러스터 칸")
function LegendWord({ state }: { state: PodState }) {
  const { word, hint } = POD_WORDS[state]
  const { id, anchor, pointer, describedBy } = useWordTip<HTMLSpanElement>()
  return (
    <span ref={anchor} className="cluster-word" {...pointer}>
      <i className="pod" data-pod={state} />
      {word}
      {describedBy && <WordTip id={id} hint={hint} anchor={anchor} />}
    </span>
  )
}

function NodeBox({ node }: { node: ClusterNode }) {
  return (
    <PodGroup box={node.ready ? 'ready' : 'starting'} number={node.number} label={nodeLabelOf(node)} wide={node.slots.length > NARROW_BOX_MAX}>
      {node.slots.map((pod, index) => (
        <Pod key={index} pod={pod} />
      ))}
    </PodGroup>
  )
}

type PodGroupProps = { box: 'ready' | 'starting' | 'waiting'; number?: number; label: string; wide: boolean; children: ReactNode }

// 글자 한 줄과 그 아래의 파드 칸들. 노드 상자(실선·점선)와 상자가 없는 "Pending" 묶음이 같이 쓴다
function PodGroup({ box, number, label, wide, children }: PodGroupProps) {
  return (
    <div className="cluster-box" data-box={box} data-node={number}>
      <span className="cluster-box-label">{label}</span>
      <div className="cluster-pods" data-wide={wide}>
        {children}
      </div>
    </div>
  )
}

function Pod({ pod }: { pod: ClusterPod | null }) {
  return <i className="pod" data-pod={pod?.state ?? 'empty'} data-other={pod?.other || undefined} data-down={pod?.down || undefined} />
}

// 포인터 아래의 칸. 칸마다 처리기를 달지 않고 DOM 의 자리로 찾는다. 칸이 아니면(상자의 글자·틈·"+N") null
function spotOf({ target, clientX, clientY }: PointerEvent<HTMLElement>): PodSpot | null {
  const cell = target instanceof Element ? target.closest('.pod') : null
  const box = cell?.closest<HTMLElement>('.cluster-box')
  if (!cell?.parentElement || !box) return null
  const { node } = box.dataset
  return { node: node === undefined ? null : Number(node), seat: Array.from(cell.parentElement.children).indexOf(cell), x: clientX, y: clientY }
}

// 그 자리의 파드. 빈자리는 null, 자리가 없어졌으면(노드가 사라졌거나 기다리던 것이 놓였으면) undefined
function podAt({ nodes, waitingPods }: ClusterData, { node, seat }: PodSpot): ClusterPod | null | undefined {
  return node === null ? waitingPods[seat] : nodes.find(({ number }) => number === node)?.slots[seat]
}
