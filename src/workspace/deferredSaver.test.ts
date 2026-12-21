// @vitest-environment node
// 미루는 저장기 (SPEC-004 "저장하는 때", AC-3). 시간은 테스트가 손으로 넘긴다(src/test/frames.ts 의 manualTimer)
import { describe, expect, it } from 'vitest'
import { manualTimer } from '../test/frames'
import type { SaveResult } from './storage'
import { createDeferredSaver, SAVE_DELAY_MS } from './deferredSaver'

function setup(results: SaveResult[] = []) {
  const clock = manualTimer()
  const saved: string[] = []
  const reported: SaveResult[] = []
  let call = 0
  const saver = createDeferredSaver<string>({
    timer: clock,
    save(value) {
      saved.push(value)
      const result = results[call] ?? { ok: true }
      call += 1
      return result
    },
    onResult: (result) => reported.push(result),
  })
  return { clock, saver, saved, reported }
}

describe('SPEC-004 저장과 예시 — 미루는 저장기', () => {
  it('AC-1 바뀐 뒤 0.5초 조용하면 한 번 저장한다', () => {
    const { clock, saver, saved } = setup()
    expect(SAVE_DELAY_MS).toBe(500)

    saver.schedule('a')
    clock.advance(SAVE_DELAY_MS - 1)
    expect(saved).toEqual([])

    clock.advance(1)
    expect(saved).toEqual(['a'])
    expect(clock.pending).toBe(0)
  })

  it('0.5초 안에 또 바뀌면 다시 0.5초를 기다리고 마지막 값만 저장한다', () => {
    const { clock, saver, saved } = setup()
    saver.schedule('a')
    clock.advance(SAVE_DELAY_MS - 100)
    saver.schedule('b')
    clock.advance(SAVE_DELAY_MS - 100)
    saver.schedule('c')
    expect(clock.pending).toBe(1)

    clock.advance(SAVE_DELAY_MS - 1)
    expect(saved).toEqual([])
    clock.advance(1)
    expect(saved).toEqual(['c'])
  })

  it('AC-3 0.5초 전에 바로 저장을 부르면 기다리던 것을 바로 저장하고 타이머는 지운다', () => {
    const { clock, saver, saved } = setup()
    saver.schedule('a')
    saver.flush()
    expect(saved).toEqual(['a'])
    expect(clock.pending).toBe(0)
  })

  it('기다리는 것이 없으면 바로 저장은 아무것도 쓰지 않는다', () => {
    const { saver, saved } = setup()
    saver.flush()
    saver.schedule('a')
    saver.flush()
    saver.flush()
    expect(saved).toEqual(['a'])
  })

  it('저장한 결과(됨·실패)를 알린다', () => {
    const { clock, saver, reported } = setup([{ ok: false }, { ok: true }])
    saver.schedule('a')
    clock.advance(SAVE_DELAY_MS)
    saver.schedule('b')
    saver.flush()
    expect(reported).toEqual([{ ok: false }, { ok: true }])
  })

  it('마지막으로 저장된 것과 같은 값이 다시 오면 쓰지 않는다', () => {
    const { clock, saver, saved } = setup()
    saver.schedule('a')
    clock.advance(SAVE_DELAY_MS)
    saver.schedule('a')
    expect(clock.pending).toBe(0)
    clock.advance(SAVE_DELAY_MS)
    expect(saved).toEqual(['a'])
  })

  it('저장이 실패한 값은 다시 오면 또 저장해 본다', () => {
    const { clock, saver, saved } = setup([{ ok: false }])
    saver.schedule('a')
    clock.advance(SAVE_DELAY_MS)
    saver.schedule('a')
    clock.advance(SAVE_DELAY_MS)
    expect(saved).toEqual(['a', 'a'])
  })
})
