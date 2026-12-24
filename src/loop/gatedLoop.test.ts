import { describe, expect, it, vi } from 'vitest'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
import { manualFrames, manualVisibility } from '../test/frames'
import { createGatedLoop } from './gatedLoop'
import { createSimLoop } from './simLoop'

function setup() {
  const frames = manualFrames()
  const loop = createSimLoop(BASELINE_ARCHITECTURE, { frames, visibility: manualVisibility() })
  loop.start()
  frames.advance(0)
  return { frames, loop, gated: createGatedLoop(loop) }
}

describe('SPEC-017 들어가고 나오기 — 안에 있는 동안 바깥 캔버스에 알리지 않는 고리', () => {
  it('열려 있으면 걸음마다 알리고, 닫으면 알리지 않되 계산은 이어진다', () => {
    const { frames, loop, gated } = setup()
    const listener = vi.fn()
    gated.subscribe(listener)
    frames.advance(100)
    expect(listener).toHaveBeenCalledTimes(1)

    gated.setOpen(false)
    const before = loop.getResult()
    frames.advance(100)
    expect(listener).toHaveBeenCalledTimes(1)
    expect(loop.getResult()).not.toBe(before)
    expect(gated.getResult()).toBe(loop.getResult())
  })

  it('다시 열면 밀린 것을 한 번 알린다. 이미 열려 있으면 알리지 않는다', () => {
    const { gated } = setup()
    const listener = vi.fn()
    gated.subscribe(listener)
    gated.setOpen(true)
    expect(listener).not.toHaveBeenCalled()
    gated.setOpen(false)
    gated.setOpen(true)
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('듣기를 그만두면 더 알리지 않는다', () => {
    const { frames, gated } = setup()
    const listener = vi.fn()
    gated.subscribe(listener)()
    frames.advance(100)
    expect(listener).not.toHaveBeenCalled()
  })
})
