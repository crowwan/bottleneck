import { memo, useCallback, useState, type PointerEvent } from 'react'
import type { Resource } from '../display/resourceText'
import { formatWhole } from '../display/tipFormat'
import { useLanguage } from '../language/useLanguage'
import { clusterWords } from '../language/words/cluster'
import { useWordTip } from '../tip/useWordTip'
import { WordTip } from '../tip/WordTip'
import type { ClusterData, PodState } from './clusterData'
import { capLabel, POD_WORDS, podNodeText, podTipOf, usageTexts, usageTipOf } from './clusterText'
import { Pod } from './Pod'
import { PodTip } from './PodTip'
import { UsageKey, ZoneGroups } from './ZoneGroups'
import './Cluster.css'

const LEGEND: readonly PodState[] = ['running', 'starting', 'waiting']

// 포인터 아래의 칸이나 막대. 파드가 아니라 자리를 기억해, 포인터가 그대로인 채 그 자리의 파드가 바뀌면 글자도 바뀐다
type Spot = {
  readonly node: number | null // 노드의 번호. null 이면 "Pending" 묶음
  readonly part: number | Resource // 몇째 칸인가, 막대면 어느 것인가
  readonly x: number
  readonly y: number
}

// 클러스터 칸(SPEC-006, SPEC-010, SPEC-012): 클러스터의 지금 모습을 영역 묶음 · 노드 상자 · 파드 칸으로, 칸이나 막대에 올리면 그 정보. 좁은 화면은 그래프 띠에서 그래프의 아래, 넓은 화면은 카드의 묶음 "클러스터" 안이다(inCard, SPEC-014: 이름은 카드의 머리에 있어 적지 않고, 높이는 내용만큼이다).
// 포인터가 움직일 때는 뜨는 정보만 다시 그린다(그림은 memo — 파드 칸이 수천 개일 수 있다)
export function Cluster({ data, inCard = false }: { data: ClusterData; inCard?: boolean }) {
  const [spot, setSpot] = useState<Spot | null>(null)
  const close = useCallback(() => setSpot(null), [])
  const text = spot === null ? undefined : tipAt(data, spot)
  return (
    <>
      <ClusterPicture data={data} inCard={inCard} onSpot={setSpot} />
      {spot !== null && text !== undefined && <PodTip text={text} x={spot.x} y={spot.y} onClose={close} />}
    </>
  )
}

// 그림 하나라 안의 글자·상자는 따로 읽히지 않고, 걸음마다 바뀌어도 읽지 않는다. 넘치면 가운데(노드 상자들)만 스크롤한다
const ClusterPicture = memo(function ClusterPicture({ data, inCard, onSpot }: { data: ClusterData; inCard: boolean; onSpot: (spot: Spot | null) => void }) {
  useLanguage() // memo 안이라 스스로 구독한다
  const { name, usage, nodes, cappedBy, waiting, hasOthers, summary } = data
  // 터치는 눌러서 띄우고 손가락을 떼도 남는다(다른 곳을 누르면 PodTip 이 닫는다). 마우스는 따라다닌다
  function hover(event: PointerEvent<HTMLElement>): void {
    if (event.pointerType !== 'touch') onSpot(spotOf(event))
  }
  const pointer = {
    onPointerMove: hover,
    onPointerDown: (event: PointerEvent<HTMLElement>) => onSpot(spotOf(event)),
    onPointerLeave: (event: PointerEvent<HTMLElement>) => event.pointerType !== 'touch' && onSpot(null),
  }
  return (
    <div className="cluster" data-in-card={inCard || undefined} role="img" aria-label={summary}>
      <div className="cluster-head">
        {!inCard && <b className="cluster-name">{name}</b>}
        <span>{podNodeText(data)}</span>
        <span>{usageTexts(usage).join(' · ')}</span>
      </div>
      <div className="cluster-nodes" {...pointer} onScroll={() => onSpot(null)}>
        <ZoneGroups nodes={nodes} regionCode={data.regionCode} />
      </div>
      {/* 노드가 많아도 스크롤 밖에 늘 보인다: 자리 없는 파드와 걸린 까닭 한 줄 */}
      {(waiting > 0 || cappedBy !== null) && (
        <div className="cluster-stuck" {...pointer}>
          {waiting > 0 && <PendingPods data={data} />}
          {cappedBy !== null && <b className="cluster-cap">{capLabel(cappedBy)}</b>}
        </div>
      )}
      <div className="cluster-legend">
        {LEGEND.map((state) => (
          <LegendWord key={state} state={state} />
        ))}
        {hasOthers && (
          <span>
            <i className="pod" data-pod="running" data-other />
            {clusterWords().others}
          </span>
        )}
        <UsageKey />
      </div>
    </div>
  )
})

// 노드 밖의 파드: 정확한 수와 앞의 몇 칸, 그리지 않은 것은 "+N"
function PendingPods({ data: { waiting, waitingPods } }: { data: ClusterData }) {
  return (
    <div className="cluster-pending" data-box="waiting">
      <span className="cluster-pending-label">{`${POD_WORDS.waiting.word} ${formatWhole(waiting)}`}</span>
      <div className="cluster-pods">
        {waitingPods.map((pod, index) => (
          <Pod key={index} pod={pod} />
        ))}
        {waiting > waitingPods.length && <span className="cluster-more">+{formatWhole(waiting - waitingPods.length)}</span>}
      </div>
    </div>
  )
}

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

// 포인터 아래의 칸이나 막대. 칸마다 처리기를 달지 않고 DOM 의 자리로 찾는다. 둘 다 아니면(상자의 글자·틈·"+N") null
function spotOf({ target, clientX, clientY }: PointerEvent<HTMLElement>): Spot | null {
  if (!(target instanceof Element)) return null
  const box = target.closest<HTMLElement>('[data-box]')
  const part = partOf(target)
  if (!box || part === null) return null
  const { node } = box.dataset
  return { node: node === undefined ? null : Number(node), part, x: clientX, y: clientY }
}

function partOf(target: Element): Spot['part'] | null {
  const resource = target.closest<HTMLElement>('[data-resource]')?.dataset.resource
  if (resource === 'cpu' || resource === 'memory') return resource
  const cell = target.closest('.pod')
  return cell?.parentElement ? Array.from(cell.parentElement.querySelectorAll('.pod')).indexOf(cell) : null
}

// 그 자리의 글자. 자리가 없어졌으면(노드가 사라졌거나 기다리던 것이 놓였으면) undefined
function tipAt({ nodes, waitingPods }: ClusterData, { node: number, part }: Spot): string | undefined {
  const node = nodes.find((candidate) => candidate.number === number)
  if (typeof part === 'string') return node && usageTipOf(part, node.usage)
  const pod = (number === null ? waitingPods : node?.pods)?.[part]
  return pod && podTipOf(pod)
}
