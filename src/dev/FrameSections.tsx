import { ClusterFrame, ClusterFrameHead } from '../canvas/ClusterFrame'
import { clusterFrameOf } from '../canvas/frameRect'
import type { ClusterHead } from '../display/clusterHead'
import { ElementBlock } from '../element/ElementBlock'
import { createElement } from '../sim/products'
import { Section } from './Section'

// 클러스터 틀(SPEC-010)의 견본. 네모는 앱과 같은 함수로 구하고, 배지가 붙은 블록 하나를 감싼다(가장 좁은 틀)

const noop = () => undefined

const FRAME = clusterFrameOf({ elements: [createElement('eks', { id: 'api', name: 'API 서버', x: 0, y: 0 })], connections: [] })
const CALM: ClusterHead = { up: 3, starting: 0, capped: false }
const LONGEST: ClusterHead = { up: 10, starting: 2, capped: true }

const SAMPLES: ReadonlyArray<{ caption: string; head: ClusterHead; selected: boolean; pressable: boolean }> = [
  { caption: '평소', head: CALM, selected: false, pressable: true },
  { caption: '고름', head: CALM, selected: true, pressable: true },
  { caption: '뜨는 중 · 노드 최대', head: LONGEST, selected: false, pressable: true },
  { caption: '좁은 화면(누를 수 없음)', head: CALM, selected: false, pressable: false },
]

export function FrameSections() {
  if (FRAME === null) return null
  return (
    <Section title="클러스터 틀">
      <p className="catalog-caption">머리에 올리면 밑줄, Tab 으로 포커스 링. 틀은 블록 뒤에 있고 머리만 눌린다</p>
      <div className="catalog-floor">
        {SAMPLES.map(({ caption, head, selected, pressable }) => (
          <figure key={caption}>
            <div className="catalog-frame" style={{ width: FRAME.width, height: FRAME.height }}>
              <ClusterFrame rect={{ ...FRAME, x: 0, y: 0 }} selected={selected}>
                <ClusterFrameHead head={head} selected={selected} onSelect={pressable ? noop : null} onEnter={pressable ? noop : undefined} />
              </ClusterFrame>
              <div className="catalog-frame-block" style={{ left: -FRAME.x, top: -FRAME.y }}>
                <ElementBlock kind="compute" name="API 서버" state="warn" usage={0.9} primary="90%" secondary="900" />
              </div>
            </div>
            <figcaption>{caption}</figcaption>
          </figure>
        ))}
      </div>
    </Section>
  )
}
