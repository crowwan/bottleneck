import { DiagramFrames } from '../canvas/DiagramFrames'
import type { Selection } from '../canvas/selection'
import { regionFramesOf } from '../frames/diagramRects'
import { RegionCopy, RegionMenuBody } from '../region/RegionCopy'
import { copyTitleOf } from '../region/regionText'
import { createElement, seoulOnly } from '../sim/products'
import { FIRST_REGION_ID, type RegionCode } from '../sim/architecture'
import { twoRegions } from '../test/architectures'
import { CardFrame, PickedCard } from './CardSections'
import { Section } from './Section'

// 리전을 복제하고 고르고 고치는 부품(SPEC-018)의 견본
const noop = () => undefined
const PICKED: Selection = { type: 'region', id: FIRST_REGION_ID }
const ONE = { duration: 300, regions: seoulOnly(), elements: [createElement('alb', { id: 'alb', name: 'ALB', x: 0, y: 0 })], connections: [] }
const [DRAWN] = regionFramesOf(ONE)

const LABELS: ReadonlyArray<{ caption: string; used: readonly RegionCode[]; selected: boolean }> = [
  { caption: '평소', used: ['ap-northeast-2'], selected: false },
  { caption: '고름', used: ['ap-northeast-2'], selected: true },
  { caption: '리전이 이미 셋: 꺼진 단추에 올리거나 포커스를 주면 까닭', used: ['ap-northeast-2', 'us-east-1', 'eu-central-1'], selected: false },
]

export function RegionSections() {
  const { x, y, width, height } = DRAWN.frames[0].rect
  return (
    <Section title="리전의 복제와 카드">
      <p className="catalog-caption">이름표를 누르면 리전을 고르고, 곁의 그림 단추가 복제할 코드를 고르는 메뉴를 연다. 카드의 "리전 복제"도 같은 메뉴다. 리전이 하나면 카드에 "리전 지우기"가 없다</p>
      <div className="catalog-floor">
        {LABELS.map(({ caption, used, selected }) => (
          <figure key={caption}>
            <div className="catalog-frame" style={{ width: Math.max(width, 240), height }}>
              <div className="catalog-frame-block" style={{ left: -x, top: -y }}>
                <DiagramFrames frames={DRAWN.frames} regionCode="ap-northeast-2" regionName={null} selected={selected} onSelect={noop} copy={<RegionCopy inFrame code="ap-northeast-2" used={used} onCopy={noop} />} />
              </div>
            </div>
            <figcaption>{caption}</figcaption>
          </figure>
        ))}
        <figure>
          <RegionMenuBody title={copyTitleOf('서울')} codes={['ap-northeast-1', 'us-east-1', 'eu-central-1']} onPick={noop} />
          <figcaption>복제 메뉴</figcaption>
        </figure>
      </div>
      <div className="catalog-floor catalog-edit">
        {[ONE, twoRegions()].map((architecture) => (
          <CardFrame key={architecture.regions.length}>
            <PickedCard architecture={architecture} selection={PICKED} />
          </CardFrame>
        ))}
      </div>
    </Section>
  )
}
