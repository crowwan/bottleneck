import { memo, useMemo, type CSSProperties } from 'react'
import type { ClusterData } from '../cluster/clusterData'
import { nodeLabelOf, REGION_PREFIX } from '../cluster/clusterText'
import { formatWhole } from '../display/tipFormat'
import { placeInside, type InsidePlaces, type PlacedBand, type PlacedNode, type PlacedPod, type PlacedPods } from './insidePlace'
import { PLATE_H, POD, ZONE_LABEL_GAP } from './insideSize'
import { facesOf, outlineOf, pathOf, pointsOf, project, type Box, type FloorPoint } from './iso'
import './Inside.css'

type FillVar = `--fill-${number}`

// 클러스터의 안(SPEC-017): 영역의 띠 위에 노드의 판, 판 위에 파드의 상자. data 는 클러스터 칸과 같은 값이고, utilizations 는 Deployment 의 이름 → 사용률(1 이 100%)이다.
// 사용률은 걸음마다 바뀌므로 맨 바깥의 CSS 변수로만 넘긴다(면마다 transition 을 걸면 프레임을 놓친다, docs/design.md). 그림(Picture)은 클러스터의 모습이 바뀔 때만 다시 그린다
export function InsideCluster({ data, utilizations }: { data: ClusterData; utilizations: ReadonlyMap<string, number> }) {
  const places = useMemo(() => placeInside(data), [data])
  const workloads = useMemo(() => workloadsOf(places), [places])
  const { x, y, width, height } = places.bounds
  const style: CSSProperties & Record<FillVar, number> = Object.fromEntries(workloads.map((name, index) => [fillVar(index), Math.min(utilizations.get(name) ?? 0, 1)]))
  return (
    <svg className="inside" role="img" aria-label={data.summary} viewBox={`${x} ${y} ${width} ${height}`} width={width} height={height} style={style}>
      <Picture places={places} workloads={workloads} />
    </svg>
  )
}

function fillVar(index: number): FillVar {
  return `--fill-${index}`
}

// 그려진 파드의 Deployment 들. 차례가 곧 변수의 번호다
function workloadsOf({ nodes }: InsidePlaces): string[] {
  return [...new Set(nodes.flatMap(({ pods }) => pods.map(({ pod }) => pod.workload)))]
}

// 바닥 → 노드와 파드 → Pending → 글자. 상자의 차례는 placeInside 가 정한 그대로다
const Picture = memo(function Picture({ places: { bands, nodes, pending }, workloads }: { places: InsidePlaces; workloads: readonly string[] }) {
  return (
    <>
      {bands.map((band) => (
        <polygon key={band.zone} className="inside-band" points={pointsOf(facesOf({ ...band.floor, z: 0, h: 0 }).top)} />
      ))}
      {nodes.map((node) => (
        <Plate key={node.node.number} node={node} workloads={workloads} />
      ))}
      <Pods placed={pending} workloads={workloads} />
      {bands.map((band) => (
        <BandLabels key={band.zone} band={band} />
      ))}
    </>
  )
})

function BandLabels({ band: { zone, labelAt, more, moreAt } }: { band: PlacedBand }) {
  const label = project(labelAt)
  return (
    <>
      <text className="inside-note" x={label.x - ZONE_LABEL_GAP} y={label.y} textAnchor="end">{`${REGION_PREFIX}2${zone}`}</text>
      {more > 0 && <Label at={moreAt}>{`+${formatWhole(more)} 노드`}</Label>}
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

// 노드 하나: 판과 앞 옆면의 이름, 그 위의 파드. 옆면의 글자는 면을 따라 눕는다(원점은 옆면의 왼쪽 가운데)
function Plate({ node: { node, plate, ...placed }, workloads }: { node: PlacedNode; workloads: readonly string[] }) {
  const { top, left, right } = facesOf(plate)
  const side = project({ x: plate.x, y: plate.y + plate.d, z: PLATE_H / 2 })
  return (
    <>
      <g className="inside-plate" data-ready={node.ready}>
        <polygon data-face="left" points={pointsOf(left)} />
        <polygon data-face="right" points={pointsOf(right)} />
        <polygon data-face="top" points={pointsOf(top)} />
        <path d={pathOf(outlineOf(plate))} />
        <g transform={`translate(${side.x} ${side.y})`}>
          <text className="inside-side" x={SIDE_PAD}>
            {nodeLabelOf(node)}
          </text>
        </g>
      </g>
      <Pods placed={placed} workloads={workloads} />
    </>
  )
}

const SIDE_PAD = 11

function Pods({ placed: { pods, more }, workloads }: { placed: PlacedPods; workloads: readonly string[] }) {
  const last = pods.at(-1)?.box
  return (
    <>
      {pods.map((placed, index) => (
        <PodBox key={index} placed={placed} workload={workloads.indexOf(placed.pod.workload)} />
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

// 파드의 모양은 모두 같아 한 번만 구한다. 원점은 앞쪽 아래 모서리: 두 옆면의 아랫변이 이 점을 지나, 찬 높이를 줄여도(Inside.css) 아랫변이 그대로다
const SHAPE: Box = { ...POD, x: -POD.w, y: -POD.d, z: 0 }
const FACES = facesOf(SHAPE)
const FILL = { left: pointsOf(FACES.left), right: pointsOf(FACES.right), top: pointsOf(FACES.top) }
const OUTLINE = pathOf(outlineOf(SHAPE))

// 파드 하나: 윤곽은 늘 가득 찬 높이이고, Running 이면 그 안에 사용률만큼 찬다
function PodBox({ placed: { pod, box }, workload }: { placed: PlacedPod; workload: number }) {
  const { x, y } = project({ x: box.x + box.w, y: box.y + box.d, z: box.z })
  const running = pod.state === 'running'
  const style: CSSProperties & { '--fill'?: string } = running ? { '--fill': `var(${fillVar(workload)})` } : {}
  return (
    <g className="inside-pod" data-pod={pod.state} data-other={pod.other || undefined} transform={`translate(${x} ${y})`} style={style}>
      {running && (
        <>
          <polygon data-face="left" points={FILL.left} />
          <polygon data-face="right" points={FILL.right} />
          <polygon data-face="top" points={FILL.top} />
        </>
      )}
      <path d={OUTLINE} />
    </g>
  )
}
