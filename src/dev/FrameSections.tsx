import { ClusterFrame, ClusterFrameHead } from '../canvas/ClusterFrame'
import { DiagramFrames } from '../canvas/DiagramFrames'
import { LandingSpot } from '../canvas/LandingSpots'
import { diagramFramesOf, type DiagramFrameKind } from '../frames/diagramRects'
import { clusterFrameOf } from '../frames/frameRect'
import { ZoneBand } from '../canvas/ZoneBand'
import { zoneNodesOf } from '../canvas/zoneNodes'
import type { ClusterHead } from '../display/clusterHead'
import { ElementBlock } from '../element/ElementBlock'
import { createElement } from '../sim/products'
import { Section } from './Section'

// 클러스터 틀(SPEC-010)의 견본. 네모는 앱과 같은 함수로 구하고, 배지가 붙은 블록 하나를 감싼다(가장 좁은 틀)

const noop = () => undefined

const FRAME = clusterFrameOf({ elements: [createElement('eks', { id: 'api', name: 'API 서버', x: 0, y: 0 })], connections: [] })
const CALM: ClusterHead = { up: 3, starting: 0, capped: false }
const LONGEST: ClusterHead = { up: 10, starting: 2, capped: true }
const CROWDED: ClusterHead = { up: 30, starting: 2, capped: false }

// 머리의 수와 같은 노드들
const zonesOf = ({ up, starting }: ClusterHead) => zoneNodesOf(Array.from({ length: up + starting }, (_, index) => ({ number: index + 1, up: index < up })))

const SAMPLES: ReadonlyArray<{ caption: string; head: ClusterHead; selected: boolean; pressable: boolean }> = [
  { caption: '평소', head: CALM, selected: false, pressable: true },
  { caption: '고름', head: CALM, selected: true, pressable: true },
  { caption: '뜨는 중 · 노드 최대', head: LONGEST, selected: false, pressable: true },
  { caption: '노드가 많아 띠의 뒤를 줄임', head: CROWDED, selected: false, pressable: true },
  { caption: '좁은 화면(누를 수 없음)', head: CALM, selected: false, pressable: false },
]

// 구성도 틀(SPEC-016)의 견본: 퍼블릭과 프라이빗(클러스터 틀까지), 데이터가 나란한 가장 작은 구성
const DIAGRAM = [
  createElement('alb', { id: 'alb', name: 'ALB', x: 0, y: 0 }),
  createElement('eks', { id: 'api', name: 'API 서버', x: 240, y: 0 }),
  createElement('rdsSmall', { id: 'db', name: 'DB', x: 480, y: 0 }),
]
const DIAGRAM_CLUSTER = clusterFrameOf({ elements: DIAGRAM, connections: [] })
const DIAGRAM_FRAMES = diagramFramesOf(DIAGRAM, DIAGRAM_CLUSTER)

const DIAGRAM_SAMPLES: ReadonlyArray<{ caption: string; homes: readonly DiagramFrameKind[]; landing: boolean }> = [
  { caption: '평소', homes: [], landing: false },
  { caption: 'DB 를 끄는 동안: 들 틀과 놓이면 옮겨질 자리', homes: ['data'], landing: true },
]

export function DiagramFrameSection() {
  const outer = DIAGRAM_FRAMES[0]?.rect
  if (outer === undefined || DIAGRAM_CLUSTER === null) return null
  return (
    <Section title="구성도 틀">
      <p className="catalog-caption">리전은 긴 점선, VPC 는 실선, 서브넷은 옅은 면. 클러스터 틀(짧은 점선)은 프라이빗 서브넷 안에 있다. 이름표와 영역 띠에 올리거나 포커스를 주면 뜻 한 줄이 뜬다</p>
      <div className="catalog-floor">
        {DIAGRAM_SAMPLES.map(({ caption, homes, landing }) => (
          <figure key={caption}>
            <div className="catalog-frame" style={{ width: outer.width, height: outer.height }}>
              <div className="catalog-frame-block" style={{ left: -outer.x, top: -outer.y }}>
                <DiagramFrames frames={DIAGRAM_FRAMES} regionCode="ap-northeast-2" homes={homes} />
                <ClusterFrame rect={DIAGRAM_CLUSTER} selected={false}>
                  <ClusterFrameHead head={CALM} selected={false} onSelect={null} />
                  <ZoneBand zones={zonesOf(CALM)} regionCode="ap-northeast-2" frameWidth={DIAGRAM_CLUSTER.width} />
                </ClusterFrame>
                {DIAGRAM.map(({ id, kind, name, x, y }) => (
                  <div key={id} className="catalog-frame-block" style={{ left: x, top: y }}>
                    <ElementBlock kind={kind} name={name} state="ok" usage={0.5} primary="50%" />
                  </div>
                ))}
                {landing && <LandingSpot spot={{ x: 360, y: 0 }} />}
              </div>
            </div>
            <figcaption>{caption}</figcaption>
          </figure>
        ))}
      </div>
    </Section>
  )
}

export function FrameSections() {
  if (FRAME === null) return null
  return (
    <Section title="클러스터 틀">
      <p className="catalog-caption">머리에 올리면 밑줄, Tab 으로 포커스 링. 틀은 블록 뒤에 있고 머리만 눌린다. 아래 가장자리의 띠는 영역마다의 노드(뜨는 중은 점선)</p>
      <div className="catalog-floor">
        {SAMPLES.map(({ caption, head, selected, pressable }) => (
          <figure key={caption}>
            <div className="catalog-frame" style={{ width: FRAME.width, height: FRAME.height }}>
              <ClusterFrame rect={{ ...FRAME, x: 0, y: 0 }} selected={selected}>
                <ClusterFrameHead head={head} selected={selected} onSelect={pressable ? noop : null} onEnter={pressable ? noop : undefined} />
                <ZoneBand zones={zonesOf(head)} regionCode="ap-northeast-2" frameWidth={FRAME.width} />
              </ClusterFrame>
              <div className="catalog-frame-block" style={{ left: -FRAME.x, top: -FRAME.y }}>
                <ElementBlock kind="compute" name="API 서버" state="warn" usage={0.9} primary="90%" />
              </div>
            </div>
            <figcaption>{caption}</figcaption>
          </figure>
        ))}
      </div>
    </Section>
  )
}
