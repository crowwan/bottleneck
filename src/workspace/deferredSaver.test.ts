// @vitest-environment node
// 미루는 저장기 (SPEC-004 "저장하는 때", AC-3). 시간은 테스트가 손으로 넘긴다
import { describe, expect, it } from 'vitest'
import type { SaveResult } from './storage'
import { createDeferredSaver, SAVE_DELAY_MS, type SaveTimer } from './deferredSaver'

// 손으로 넘기는 타이머: 등록된 콜백을 테스트가 직접 부른다
function manualTimer() {
  const pending = new Map<number, { callback: () => void; delay: number }>()
  let nextHandle = 1
  const timer: SaveTimer = {
    set(callback, delay) {
      const handle = nextHandle
      nextHandle += 1
      pending.set(handle, { callback, delay })
      return handle
    },
    clear(handle) {
      pending.delete(handle)
    },
  }
  return {
    timer,
    // 기다리는 콜백의 기다림 시간들
    get delays() {
      return [...pending.values()].map(({ delay }) => delay)
    },
    // 기다리는 콜백을 모두 부른다(그 시간이 지났다)
    fire() {
      const due = [...pending.values()]
      pending.clear()
      for (const { callback } of due) callback()
    },
  }
}

function setup(results: SaveResult[] = []) {
  const clock = manualTimer()
  const saved: string[] = []
  const reported: SaveResult[] = []
  let call = 0
  const saver = createDeferredSaver<string>({
    timer: clock.timer,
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
    saver.schedule('a')
    expect(saved).toEqual([])
    expect(clock.delays).toEqual([SAVE_DELAY_MS])
    expect(SAVE_DELAY_MS).toBe(500)
    clock.fire()
    expect(saved).toEqual(['a'])
  })

  it('0.5초 안에 또 바뀌면 다시 0.5초를 기다리고 마지막 값만 저장한다', () => {
    const { clock, saver, saved } = setup()
    saver.schedule('a')
    saver.schedule('b')
    saver.schedule('c')
    expect(clock.delays).toEqual([SAVE_DELAY_MS])
    clock.fire()
    expect(saved).toEqual(['c'])
  })

  it('AC-3 0.5초 전에 바로 저장을 부르면 기다리던 것을 바로 저장하고 타이머는 지운다', () => {
    const { clock, saver, saved } = setup()
    saver.schedule('a')
    saver.flush()
    expect(saved).toEqual(['a'])
    expect(clock.delays).toEqual([])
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
    clock.fire()
    saver.schedule('b')
    saver.flush()
    expect(reported).toEqual([{ ok: false }, { ok: true }])
  })

  it('마지막으로 저장된 것과 같은 값이 다시 오면 쓰지 않는다', () => {
    const { clock, saver, saved } = setup()
    saver.schedule('a')
    clock.fire()
    saver.schedule('a')
    expect(clock.delays).toEqual([])
    expect(saved).toEqual(['a'])
  })

  it('저장이 실패한 값은 다시 오면 또 저장해 본다', () => {
    const { clock, saver, saved } = setup([{ ok: false }])
    saver.schedule('a')
    clock.fire()
    saver.schedule('a')
    clock.fire()
    expect(saved).toEqual(['a', 'a'])
  })
})
