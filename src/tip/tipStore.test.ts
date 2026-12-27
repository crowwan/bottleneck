// @vitest-environment node
// 떠 있는 요소 하나의 내용(이름·상태·한 줄·값 목록). 값이 그대로면 같은 객체를 돌려줘 떠 있는 층을 다시 그리지 않는다
import { describe, expect, it } from 'vitest'
import { createBlockStore } from '../canvas/blockStore'
import { createSimLoop } from '../loop/simLoop'
import { baselineAt, routedRegions, twoRegions } from '../test/architectures'
import { manualFrames, manualVisibility } from '../test/frames'
import { connectionTipId, createTipStore } from './tipStore'

function setup(requestsPerSecond: number, architecture = baselineAt(requestsPerSecond)) {
  const frames = manualFrames()
  const loop = createSimLoop(architecture, { frames, visibility: manualVisibility() })
  loop.start()
  frames.advance(0)
  return { loop, frames, tips: createTipStore(loop, createBlockStore(loop)) }
}

describe('SPEC-002 흐름 보기 — 떠 있는 요소의 내용', () => {
  it('AC-22 고리의 지금 결과로 내용을 주고, 상태와 배지 글자는 블록과 같다', () => {
    const { frames, tips } = setup(1000)

    frames.advance(500)
    expect(tips.get('alb')).toMatchObject({ name: 'ALB', state: 'ok', rows: expect.arrayContaining([['사용률', '20%']]) })

    // 계산의 시각 60초쯤까지(한 프레임 0.6초 = 12걸음)
    for (let frame = 0; frame < 100; frame += 1) frames.advance(600)
    expect(tips.get('queue')).toMatchObject({ name: '큐', state: 'warn', badge: '쌓이는 중' })
  })

  it('AC-22 떠 있는 동안 값이 바뀌면 새 내용을 준다', () => {
    const { frames, tips } = setup(1000)
    frames.advance(500)
    const queue = tips.get('queue')

    frames.advance(500)

    expect(tips.get('queue')).not.toBe(queue)
  })

  it('걸음이 지나도 내용이 그대로면 같은 객체를 돌려준다(떠 있는 층을 다시 그리지 않는다)', () => {
    const { frames, tips } = setup(500)
    frames.advance(500)
    frames.advance(500)
    const alb = tips.get('alb')

    frames.advance(500)

    expect(tips.get('alb')).toBe(alb)
  })

  it('아키텍처에 없는 요소는 실패하지 않고 내용이 없다(뜨지 않는다)', () => {
    const { tips } = setup(500)

    expect(tips.get('nowhere')).toBeNull()
  })
})

describe('SPEC-018 리전마다 그리기 — 연결에 올리면 뜨는 정보', () => {
  it('AC-17 리전을 건너는 연결에는 흐르는 양 다음에 "리전 사이 177ms" 한 줄이 있고, 같은 리전 안의 연결에는 없다', () => {
    const { tips } = setup(0, twoRegions())
    const linesOf = (id: string) => {
      const content = tips.get(connectionTipId(id))
      return content?.type === 'connection' ? content.lines : null
    }
    expect(linesOf('c-cross')).toEqual([expect.stringMatching(/^초당 /), '리전 사이 177ms'])
    expect(linesOf('c-virginia-db')).toEqual([expect.stringMatching(/^초당 /)])
  })
})

describe('SPEC-019 보기 — Route 53 에서 나가는 연결에 올리면 뜨는 정보', () => {
  it('AC-11 흐르는 양 다음에 그 길로 가는 사용자와 양이 줄마다 있다. 걸음이 지나도 그대로면 같은 객체다', () => {
    const { frames, tips } = setup(0, routedRegions('weighted'))
    frames.advance(500)
    const tip = tips.get(connectionTipId('c-to-seoul'))
    expect(tip).toMatchObject({ lines: ['초당 250', '한국 사용자 초당 150', '미국 사용자 초당 100'] })
    frames.advance(500)
    expect(tips.get(connectionTipId('c-to-seoul'))).toBe(tip)
  })
})
