import { useEffect, useState } from 'react'
import { DocPath } from '../doc/DocPath'
import { clusterNameOf } from '../display/clusterHead'
import { BarLegend } from '../inside/BarLegend'
import { InsideCluster } from '../inside/InsideCluster'
import { EXAMPLE_SAMPLES, LARGE_GONE_SAMPLE, LARGE_SAMPLE, MOVE_AFTER, MOVE_BEFORE, OVER_SAMPLE, ROOMY_SAMPLE, SMALL_SAMPLE, STATE_SAMPLES, type InsideSample } from './insideSamples'
import { ALL_STATES } from '../cluster/podStates'
import { PodLegend } from '../inside/PodLegend'
import { Section } from './Section'

// 클러스터 안의 그림(SPEC-017)의 부품 견본
export function InsideSections() {
  return (
    <Section title="클러스터 안">
      <p className="catalog-caption">
        바닥의 띠가 가용 영역, 띠 위의 판이 노드, 판 위의 상자가 파드다. 상자의 찬 높이가 그 Deployment 의 사용률이고, 고르지 않은 Deployment 의 파드는 옅다. 노드의 옆면은 위 막대가 CPU, 아래 막대가 메모리다. 판의 깊이는 노드에 들어갈 수 있는 파드의 수로 정해진다
      </p>
      <p className="catalog-caption">안에 있는 동안의 경로(리전이 둘 이상이면 리전이 든다)와 파드 · 막대의 범례. 파드의 범례는 준비까지나 끝나는 시간이 있는 문서에만 있고(배포가 진행 중이면 늘, 끝에 "새 버전"), 말에 올리면 설명이 뜬다</p>
      <DocPath name="자동 확장하는 API" place={clusterNameOf(null)} onLeave={() => undefined} />
      <DocPath name="자동 확장하는 API" place={clusterNameOf('버지니아')} onLeave={() => undefined} />
      <div className="catalog-inside">
        <PodLegend states={ALL_STATES} />
        <PodLegend states={ALL_STATES} rolling />
        <BarLegend />
      </div>
      <Sample sample={SMALL_SAMPLE} />
      {STATE_SAMPLES.map((sample) => (
        <Sample key={sample.caption} sample={sample} />
      ))}
      <SettlingSample />
      {EXAMPLE_SAMPLES.map((sample) => (
        <Sample key={sample.caption} sample={sample} />
      ))}
      <Sample sample={ROOMY_SAMPLE} />
      <MovingSample sample={LARGE_SAMPLE} />
      <Sample sample={LARGE_GONE_SAMPLE} />
      <Sample sample={OVER_SAMPLE} />
    </Section>
  )
}

function Sample({ sample: { caption, data, pickedNode } }: { sample: InsideSample }) {
  return (
    <>
      <p className="catalog-caption">{caption}</p>
      <div className="catalog-inside">
        <InsideCluster data={data} pickedNode={pickedNode} />
      </div>
    </>
  )
}

// 단추를 누르면 노드 둘이 뜨고 떠 있던 여섯이 내려앉으며 찬 높이가 준다. 다시 누르면 앞으로 돌아간다
function SettlingSample() {
  const [up, setUp] = useState(false)
  return (
    <>
      <Sample sample={{ caption: '바뀌는 순간: 노드 둘이 뜨고 기다리던 파드가 놓인다', data: up ? MOVE_AFTER : MOVE_BEFORE }} />
      <div>
        <button type="button" className="catalog-inside-move" aria-pressed={up} onClick={() => setUp(!up)}>
          노드가 뜸 → 파드가 놓임
        </button>
      </div>
    </>
  )
}

// 단추를 누르면 찬 높이가 화면의 프레임마다 바뀐다(16배에서는 걸음이 프레임마다 있다)
function MovingSample({ sample: { caption, data } }: { sample: InsideSample }) {
  const [moving, setMoving] = useState(false)
  const [utilizations, setUtilizations] = useState(data.utilizations)
  useEffect(() => {
    if (!moving) return
    let frame = requestAnimationFrame(function move(now) {
      setUtilizations(new Map([...data.utilizations.keys()].map((id, index) => [id, 0.6 + 0.4 * Math.sin(now / 400 + index)])))
      frame = requestAnimationFrame(move)
    })
    return () => cancelAnimationFrame(frame)
  }, [moving, data])
  return (
    <>
      <Sample sample={{ caption, data: { ...data, utilizations } }} />
      <div>
        <button type="button" className="catalog-inside-move" aria-pressed={moving} onClick={() => setMoving(!moving)}>
          사용률을 프레임마다 바꾸기
        </button>
      </div>
    </>
  )
}
