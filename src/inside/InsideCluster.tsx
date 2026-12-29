import { memo, useLayoutEffect, useMemo, useState, type CSSProperties, type Ref } from 'react'
import type { ClusterNode, ResourceUsage } from '../cluster/clusterData'
import { capLabel, fullZoneNameOf, nodeLabelOf, shareOf } from '../cluster/clusterText'
import { formatWhole } from '../display/tipFormat'
import { useLanguage } from '../language/useLanguage'
import { clusterWords } from '../language/words/cluster'
import type { RegionCode } from '../sim/architecture'
import { placeInside, type InsidePlaces, type PlacedBand, type PlacedNode, type PlacedPod, type PlacedPods } from './insidePlace'
import { BAR_FROM, BAR_GAP, BAR_H, FILL_STEP, HATCH_STEP, NEW_BAND, PLATE_H, POD, RING_GAP, SIDE_PAD, ZONE_LABEL_GAP } from './insideSize'
import type { InsideData, WaitingFor } from './insideView'
import { facesOf, hatchOf, outlineOf, pathOf, pointsOf, project, type Box, type FloorPoint } from './iso'
import { settledIn, type PodMark, type Settled } from './settled'
import './Inside.css'

// Deployment 마다 둘: 따라가는 찬 높이와, 파드가 읽는 끊은 찬 높이
type FillVar = `--fill-${number}`
type LevelVar = `--level-${number}`

// 떠 있는 상자 곁의 한 줄. 노드가 뜨면 놓일 것이면 걸린 것이 아니라 기다리는 것이다
function waitingLabelOf(waitingFor: WaitingFor): string {
  return waitingFor === 'starting' ? clusterWords().waitingForNode : capLabel(waitingFor)
}

// 클러스터의 안(SPEC-017): 영역의 띠 위에 노드의 판, 판 위에 파드의 상자, 자리 없는 파드는 앞에 떠 있다. 누르기와 올리기는 겉의 화면(InsideStage)이 data 속성으로 찾는다(insideTarget.tsx).
// 사용률은 걸음마다 바뀌므로 맨 바깥의 CSS 변수로만 넘긴다(면마다 transition 을 걸면 프레임을 놓친다, docs/design.md).
// 파드는 그것을 눈에 보이지 않을 만큼 잘게 끊은 값(--level-N)을 물려받는다: 물려받는 값이 바뀌는 프레임에만 파드의 모양을 다시 구한다. 그림(Picture)은 클러스터의 모습이 바뀔 때만 다시 그린다
// 그림의 네모(bounds)는 노드와 떠 있는 파드가 늘면 커지지만 원점은 그대로다. left · top 이 그 네모를 원점에서 잰 자리에 두어, 겹쳐 놓는 화면(InsideStage)에서 이미 있던 것이 움직이지 않는다
// pickedNode: 고른 노드의 번호. 둘레에 표시가 있고 다른 파드는 고르지 않은 Deployment 처럼 옅다
export function InsideCluster({ data: { cluster, utilizations, waitingFor }, pickedNode = null, ref }: { data: InsideData; pickedNode?: number | null; ref?: Ref<SVGSVGElement> }) {
  const places = useMemo(() => placeInside(cluster), [cluster])
  const settled = useSettled(cluster.nodes)
  const { deployments, summary } = cluster
  useLayoutEffect(() => deployments.forEach((_, index) => registerFill(index)), [deployments])
  const { x, y, width, height } = places.bounds
  const fills: Record<FillVar, number> = Object.fromEntries(deployments.map((id, index) => [fillVar(index), Math.min(utilizations.get(id) ?? 0, 1)]))
  const levels: Record<LevelVar, string> = Object.fromEntries(deployments.map((_, index) => [levelVar(index), `round(var(${fillVar(index)}), ${FILL_STEP})`]))
  const style: CSSProperties = { ...fills, ...levels, transitionProperty: Object.keys(fills).join(', '), left: x, top: y }
  return (
    <svg ref={ref} className="inside" role="img" tabIndex={-1} aria-label={summary} viewBox={`${x} ${y} ${width} ${height}`} width={width} height={height} style={style}>
      <Picture places={places} regionCode={cluster.regionCode} deployments={deployments} settled={settled} pickedNode={pickedNode} reason={waitingFor && waitingLabelOf(waitingFor)} />
    </svg>
  )
}

function fillVar(index: number): FillVar {
  return `--fill-${index}`
}

function levelVar(index: number): LevelVar {
  return `--level-${index}`
}

// 두 변수를 숫자로 등록한다. 그래야 브라우저가 그 사이의 값을 채운다(전환은 Inside.css 의 .inside 하나). 등록하지 못하는 곳에서는 바로 바뀐다.
// 프레임마다 바뀌는 --fill-N 은 물려주지 않는다: 물려주면 그림 안의 것 이천 개의 모양을 프레임마다 다시 구한다
const registered = new Set<number>()
function registerFill(index: number): void {
  if (registered.has(index) || typeof CSS === 'undefined' || !('registerProperty' in CSS)) return
  registered.add(index)
  try {
    CSS.registerProperty({ name: fillVar(index), syntax: '<number>', inherits: false, initialValue: '0' })
    CSS.registerProperty({ name: levelVar(index), syntax: '<number>', inherits: true, initialValue: '0' })
  } catch {
    // 이미 등록되어 있다(개발 서버가 이 파일만 다시 불러온 때)
  }
}

// 처음부터 있던 것. 클러스터의 모습이 바뀌면 그리기 전에 맞춘다
function useSettled(nodes: readonly ClusterNode[]): Settled {
  const [seen, setSeen] = useState(() => ({ nodes, settled: settledIn(null, nodes) }))
  if (seen.nodes === nodes) return seen.settled
  const settled = settledIn(seen.settled, nodes)
  setSeen({ nodes, settled })
  return settled
}

type PictureProps = { places: InsidePlaces; regionCode: RegionCode; deployments: readonly string[]; settled: Settled; pickedNode: number | null; reason: string | null }

// 바닥 → 노드와 파드 → Pending → 글자. 상자의 차례는 placeInside 가 정한 그대로다
const Picture = memo(function Picture({ places: { bands, nodes, pending, reasonAt, middle }, regionCode, deployments, settled, pickedNode, reason }: PictureProps) {
  useLanguage() // memo 안이라 스스로 구독한다
  return (
    <>
      {bands.map((band) => (
        <polygon key={band.zone} className="inside-band" points={pointsOf(facesOf({ ...band.floor, z: 0, h: 0 }).top)} />
      ))}
      {nodes.map((placed) => {
        const { number, ready } = placed.node
        const { up = false, pods } = settled.get(number) ?? {}
        return (
          <g key={number}>
            {number === pickedNode && <path className="inside-ring" d={ringOf(placed.plate)} />}
            {ready ? <Plate placed={placed} rising={!up} /> : <LowPlate placed={placed} />}
            <Pods placed={placed} deployments={deployments} marks={pods} faded={pickedNode !== null && number !== pickedNode} />
          </g>
        )
      })}
      {pending.pods.map(({ box }, index) => (
        <Tether key={index} box={box} />
      ))}
      <Pods placed={pending} deployments={deployments} faded={pickedNode !== null} />
      {reason !== null && <Label at={reasonAt}>{reason}</Label>}
      {bands.map((band) => (
        <BandLabels key={band.zone} band={band} regionCode={regionCode} />
      ))}
      {nodes.length === 0 && (
        <Label at={middle} middle>
          {clusterWords().noNodes}
        </Label>
      )}
    </>
  )
})

// 고른 노드의 판을 둘러싸는 선
function ringOf({ x, y, w, d, ...height }: Box): string {
  const [around] = outlineOf({ ...height, x: x - RING_GAP, y: y - RING_GAP, w: w + 2 * RING_GAP, d: d + 2 * RING_GAP })
  return pathOf([around])
}

function BandLabels({ band: { zone, labelAt, more, moreAt }, regionCode }: { band: PlacedBand; regionCode: RegionCode }) {
  const label = project(labelAt)
  return (
    <>
      <text className="inside-note" x={label.x - ZONE_LABEL_GAP} y={label.y} textAnchor="end">{fullZoneNameOf(regionCode, zone)}</text>
      {more > 0 && <Label at={moreAt}>{clusterWords().moreNodes(formatWhole(more))}</Label>}
    </>
  )
}

function Label({ at, middle = false, children }: { at: FloorPoint; middle?: boolean; children: string }) {
  const { x, y } = project(at)
  return (
    <text className="inside-label" x={x} y={y} textAnchor={middle ? 'middle' : 'start'}>
      {children}
    </text>
  )
}

// 앞쪽 아래 모서리를 원점에 둔 상자. 두 옆면의 아랫변이 원점을 지나, 높이를 줄여도(Inside.css) 아랫변이 그대로다
function shapeOf({ w, d, h }: Pick<Box, 'w' | 'd' | 'h'>): Box {
  return { x: -w, y: -d, z: 0, w, d, h }
}

// 그 원점이 놓이는 화면의 자리
function originOf({ x, y, z, w, d }: Box): string {
  const at = project({ x: x + w, y: y + d, z })
  return `translate(${at.x} ${at.y})`
}

// 뜬 노드의 판과 앞 옆면의 이름 · 막대. 뜨면서 옆면이 차오르고 윗면이 그만큼 올라간다: 윤곽도 면을 따라가게 면마다 제 모서리를 갖는다.
// 옆면의 글자와 막대는 면을 따라 눕는다(원점은 옆면의 왼쪽 가운데)
function Plate({ placed: { node, plate }, rising }: { placed: PlacedNode; rising: boolean }) {
  const { top, left, right } = facesOf(shapeOf(plate))
  const [topLeft, corner, bottom, bottomLeft] = left
  const [, topRight, bottomRight] = right
  const side = project({ x: -plate.w, y: 0, z: PLATE_H / 2 })
  return (
    <g className="inside-plate" data-node={node.number} data-ready="true" data-rising={rising || undefined} transform={originOf(plate)}>
      <g data-side="left">
        <polygon data-face="left" points={pointsOf(left)} />
        <path d={pathOf([[topLeft, bottomLeft, bottom]])} />
        <g transform={`translate(${side.x} ${side.y})`}>
          <g className="inside-side">
            <text x={SIDE_PAD}>{nodeLabelOf(node)}</text>
            <UsageBars usage={node.usage} width={-side.x - BAR_FROM - SIDE_PAD} />
          </g>
        </g>
      </g>
      <g data-side="right">
        <polygon data-face="right" points={pointsOf(right)} />
        <path d={pathOf([[corner, bottom, bottomRight, topRight]])} />
      </g>
      <polygon data-face="top" points={pointsOf(top)} />
    </g>
  )
}

// 위가 CPU, 아래가 메모리(클러스터 칸의 노드 상자와 같은 차례)
function UsageBars({ usage, width }: { usage: ResourceUsage; width: number }) {
  return (['cpu', 'memory'] as const).map((resource, index) => {
    const y = index === 0 ? -BAR_GAP / 2 - BAR_H : BAR_GAP / 2
    return (
      <g key={resource} data-resource={resource}>
        <rect x={BAR_FROM} y={y} width={width} height={BAR_H} />
        <rect x={BAR_FROM} y={y} width={width * Math.min(shareOf(resource, usage), 1)} height={BAR_H} />
      </g>
    )
  })
}

// 뜨는 중인 노드: 점선 윤곽의 낮은 판. 옆면이 낮아 글자는 판의 가운데에
function LowPlate({ placed: { node, plate } }: { placed: PlacedNode }) {
  return (
    <g className="inside-plate" data-node={node.number} data-ready="false">
      <path d={pathOf(outlineOf(plate))} />
      <Label at={topOf(plate)} middle>
        {nodeLabelOf(node)}
      </Label>
    </g>
  )
}

// 떠 있는 상자의 아래: 바닥에 그 자리와, 앞 모서리에서 거기까지의 점선 하나. 이것이 있어야 바닥에 놓인 것이 아니라 떠 있는 것으로 보인다
function Tether({ box }: { box: Box }) {
  const corner = { x: box.x + box.w, y: box.y + box.d }
  return (
    <g className="inside-tether">
      <polygon points={pointsOf(facesOf({ ...box, z: 0, h: 0 }).top)} />
      <path d={pathOf([[project({ ...corner, z: box.z }), project({ ...corner, z: 0 })]])} />
    </g>
  )
}

// marks: 놓인 파드마다의 표시(settled.ts). 처음부터 있던 것이 아니면 내려앉는다. 떠 있는 것은 표시가 없고 움직이지 않는다
function Pods({ placed: { pods, more }, deployments, marks, faded }: { placed: PlacedPods; deployments: readonly string[]; marks?: readonly PodMark[]; faded: boolean }) {
  const last = pods.at(-1)?.box
  return (
    <>
      {pods.map((placed, index) => (
        <PodBox key={marks?.[index]?.id ?? index} placed={placed} level={levelVar(deployments.indexOf(placed.pod.deployment))} landing={marks?.[index]?.settled === false} faded={faded} />
      ))}
      {more > 0 && last !== undefined && (
        <Label at={topOf(last)} middle>{`+${formatWhole(more)}`}</Label>
      )}
    </>
  )
}

// 윗면의 가운데
function topOf({ x, y, z, w, d, h }: Box): FloorPoint {
  return { x: x + w / 2, y: y + d / 2, z: z + h }
}

// 파드의 모양은 모두 같아 한 번만 구한다
const SHAPE = shapeOf(POD)
const FACES = facesOf(SHAPE)
const FILL = { left: pointsOf(FACES.left), right: pointsOf(FACES.right), top: pointsOf(FACES.top) }
const OUTLINE = pathOf(outlineOf(SHAPE))
const HATCH = pathOf(hatchOf(SHAPE, HATCH_STEP))
// 윗면을 파드의 줄과 엇갈리게 가로지르는 띠. 줄과 나란하면 옆 상자의 띠와 이어져 한 줄로 보인다
const BAND = pointsOf(facesOf({ ...SHAPE, x: SHAPE.x + (SHAPE.w - NEW_BAND.w) / 2, w: NEW_BAND.w, y: SHAPE.y + NEW_BAND.inset, d: SHAPE.d - 2 * NEW_BAND.inset }).top)

// 파드 하나: 윤곽은 늘 가득 찬 높이이고, 요청을 받는 것(Running 1/1)만 그 안에 사용률만큼 찬다. ContainerCreating 은 옆면에 빗금, Running 0/1 은 빈 상자, Pending 은 점선 윤곽, Terminating 은 회색 면에 점선 윤곽(Inside.css). 진행 중인 배포의 새 버전은 어느 상태든 윗면에 굵은 띠가 있다(SPEC-024)
function PodBox({ placed: { pod, box }, level, landing, faded }: { placed: PlacedPod; level: LevelVar; landing: boolean; faded: boolean }) {
  const { deployment, state, fresh, other, down } = pod
  const running = state === 'running'
  const style: CSSProperties & { '--fill'?: string } = running ? { '--fill': `var(${level})` } : {}
  return (
    <g className="inside-pod" data-pod={state} data-deployment={deployment} data-new={fresh || undefined} data-other={other || faded || undefined} data-down={down || undefined} data-landing={landing || undefined} transform={originOf(box)} style={style}>
      {running && (
        <>
          <polygon data-face="left" points={FILL.left} />
          <polygon data-face="right" points={FILL.right} />
          <polygon data-face="top" points={FILL.top} />
        </>
      )}
      <path d={OUTLINE} />
      {state === 'starting' && <path className="inside-hatch" d={HATCH} />}
      {fresh && <polygon className="inside-new" points={BAND} />}
    </g>
  )
}
