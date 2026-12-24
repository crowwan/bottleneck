import { useEffect, useState } from 'react'
import { InsideCluster } from '../inside/InsideCluster'
import { LARGE_SAMPLE, OVER_SAMPLE, SHARED_SAMPLE, SMALL_SAMPLE, type InsideSample } from './insideSamples'
import { Section } from './Section'

// 클러스터 안의 그림(SPEC-017)의 부품 견본
export function InsideSections() {
  return (
    <Section title="클러스터 안">
      <p className="catalog-caption">바닥의 띠가 가용 영역, 띠 위의 판이 노드, 판 위의 상자가 파드다. 상자의 찬 높이가 그 Deployment 의 사용률이고, 고르지 않은 Deployment 의 파드는 옅다. 판의 깊이는 노드에 들어갈 수 있는 파드의 수로 정해진다</p>
      <Sample sample={SMALL_SAMPLE} />
      <Sample sample={SHARED_SAMPLE} />
      <MovingSample sample={LARGE_SAMPLE} />
      <Sample sample={OVER_SAMPLE} />
    </Section>
  )
}

function Sample({ sample: { caption, data, utilizations } }: { sample: InsideSample }) {
  return (
    <>
      <p className="catalog-caption">{caption}</p>
      <div className="catalog-inside">
        <InsideCluster data={data} utilizations={utilizations} />
      </div>
    </>
  )
}

// 단추를 누르면 찬 높이가 화면의 프레임마다 바뀐다(16배에서는 걸음이 프레임마다 있다). 프레임을 재는 견본이기도 하다(AC-27)
function MovingSample({ sample }: { sample: InsideSample }) {
  const [moving, setMoving] = useState(false)
  const [utilizations, setUtilizations] = useState(sample.utilizations)
  useEffect(() => {
    if (!moving) return
    let frame = requestAnimationFrame(function move(now) {
      setUtilizations(new Map([...sample.utilizations.keys()].map((name, index) => [name, 0.6 + 0.4 * Math.sin(now / 400 + index)])))
      frame = requestAnimationFrame(move)
    })
    return () => cancelAnimationFrame(frame)
  }, [moving, sample])
  return (
    <>
      <Sample sample={{ ...sample, utilizations }} />
      <div>
        <button type="button" className="catalog-inside-move" aria-pressed={moving} onClick={() => setMoving(!moving)}>
          사용률을 프레임마다 바꾸기
        </button>
      </div>
    </>
  )
}
