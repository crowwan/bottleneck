import { blocksOf } from '../display/blocks'
import { ElementBlock } from '../element/ElementBlock'
import type { Architecture, RoutingPolicy } from '../sim/architecture'
import { createElement, DEFAULT_CLUSTER, seoulOnly } from '../sim/products'
import { readResult } from '../sim/step'
import { connect, ONE_SECOND, run } from '../sim/testing'
import { routedRegions } from '../test/architectures'
import { CardFrame, PickedCard } from './CardSections'
import { Section } from './Section'

const place = (id: string, name: string) => ({ id, name, x: 0, y: 0 })

// Route 53(SPEC-019): 두 리전의 ALB 로 나누는 것과, 아직 나가는 연결이 없는 것
const SPLIT: Architecture = {
  duration: 300,
  regions: [...seoulOnly(), { id: 'r1', code: 'us-east-1', cluster: DEFAULT_CLUSTER }],
  elements: [
    createElement('user', place('user', '사용자')),
    createElement('route53', place('dns', 'Route 53')),
    createElement('alb', place('seoul', 'ALB')),
    createElement('alb', place('virginia', 'ALB 2'), 'r1'),
  ],
  connections: [connect('user', 'dns'), connect('dns', 'seoul'), connect('dns', 'virginia')],
}
const EMPTY: Architecture = { ...SPLIT, connections: SPLIT.connections.slice(0, 1) }

const SAMPLES = [
  ['나누는 중', SPLIT],
  ['나가는 연결이 없음', EMPTY],
] as const

const POLICIES: readonly RoutingPolicy[] = ['latency', 'weighted', 'failover']

export function RouteSections() {
  return (
    <Section title="Route 53">
      <p className="catalog-caption">블록은 지나가는 양만 보이고 막대가 없다(SPEC-019). 나가는 연결이 없으면 주황 테두리와 "연결 없음", 카드에 까닭 한 줄</p>
      <div className="catalog-floor catalog-edit">
        {SAMPLES.map(([caption, architecture]) => {
          const block = blocksOf(architecture, readResult(run(architecture, ONE_SECOND))).get('dns')
          return (
            <figure key={caption}>
              {block && <ElementBlock {...block} />}
              <figcaption>{caption}</figcaption>
            </figure>
          )
        })}
      </div>
      <div className="catalog-floor catalog-edit">
        <CardFrame>
          <PickedCard architecture={EMPTY} selection={{ type: 'elements', ids: ['dns'] }} />
        </CardFrame>
      </div>
      <p className="catalog-caption">
        카드의 리전마다의 줄: 지연 기반(사용자 위치마다의 지연) · 가중치(칸과 비율) · 장애 조치(주인 줄에 "주", 예비인 줄에 "주로" 단추). 정책을 바꿔도 줄의 높이가 같다. 멈춘 계산이라 가는 양은 0 이다
      </p>
      <div className="catalog-floor catalog-edit">
        {POLICIES.map((policy) => (
          <CardFrame key={policy}>
            <PickedCard architecture={routedRegions(policy)} selection={{ type: 'elements', ids: ['dns'] }} />
          </CardFrame>
        ))}
      </div>
    </Section>
  )
}
