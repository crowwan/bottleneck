import { describe, expect, it } from 'vitest'
import { manualTimer } from '../test/frames'
import { createNoticeStore, NOTICE_MS } from './noticeStore'

describe('SPEC-004 알림 한 줄의 저장소', () => {
  it('AC-37 보통 알림은 4초 뒤 사라진다', () => {
    const timer = manualTimer()
    const notices = createNoticeStore(timer)

    notices.show('캐시를 둔 API 열림')
    expect(notices.get()).toEqual({ text: '캐시를 둔 API 열림', closable: false })
    timer.advance(NOTICE_MS - 1)
    expect(notices.get()?.text).toBe('캐시를 둔 API 열림')
    timer.advance(1)
    expect(notices.get()).toBeNull()
    expect(NOTICE_MS).toBe(4000)
  })

  it('AC-37 열지 못한 알림은 시간이 지나도 남고 닫기를 누를 때까지 있다', () => {
    const timer = manualTimer()
    const notices = createNoticeStore(timer)

    notices.showUntilClosed('파일을 열지 못했습니다 — bottleneck 파일이 아닙니다')
    timer.advance(NOTICE_MS * 10)
    expect(notices.get()).toEqual({ text: '파일을 열지 못했습니다 — bottleneck 파일이 아닙니다', closable: true })
    expect(timer.pending).toBe(0)

    notices.close()
    expect(notices.get()).toBeNull()
  })

  it('하나만 보인다: 새 알림이 오면 바뀌고, 앞 알림의 4초가 새 알림을 지우지 않는다', () => {
    const timer = manualTimer()
    const notices = createNoticeStore(timer)

    notices.show('API 서버 + DB 열림')
    timer.advance(3000)
    notices.show('캐시를 둔 API 열림')
    expect(notices.get()?.text).toBe('캐시를 둔 API 열림')
    timer.advance(1500)
    expect(notices.get()?.text).toBe('캐시를 둔 API 열림')
    timer.advance(2500)
    expect(notices.get()).toBeNull()
  })

  it('열지 못한 알림은 다음 알림으로 없어지고, 보통 알림 뒤에 온 열지 못한 알림은 앞 알림의 4초에 지워지지 않는다', () => {
    const timer = manualTimer()
    const notices = createNoticeStore(timer)

    notices.showUntilClosed('파일을 열지 못했습니다 — 더 새 판에서 만든 파일입니다')
    notices.show('기준 예시 열림')
    expect(notices.get()).toEqual({ text: '기준 예시 열림', closable: false })

    timer.advance(1000)
    notices.showUntilClosed('파일을 열지 못했습니다 — bottleneck 파일이 아닙니다')
    timer.advance(NOTICE_MS)
    expect(notices.get()?.text).toBe('파일을 열지 못했습니다 — bottleneck 파일이 아닙니다')
  })

  it('같은 글자의 알림이 이어서 오면 알림은 그대로(다시 읽지 않는다) 두고 4초를 다시 센다', () => {
    const timer = manualTimer()
    const notices = createNoticeStore(timer)
    let changes = 0
    notices.subscribe(() => {
      changes += 1
    })

    notices.show('기준 예시 열림')
    const first = notices.get()
    timer.advance(3000)
    notices.show('기준 예시 열림')
    expect(notices.get()).toBe(first)
    expect(changes).toBe(1)
    timer.advance(3000)
    expect(notices.get()).toBe(first)
    timer.advance(1000)
    expect(notices.get()).toBeNull()
  })

  it('바뀔 때만 알리고, 그만 들으면 알리지 않는다. 떠 있는 것이 없을 때 닫아도 알리지 않는다', () => {
    const timer = manualTimer()
    const notices = createNoticeStore(timer)
    let changes = 0
    const stop = notices.subscribe(() => {
      changes += 1
    })

    notices.close()
    expect(changes).toBe(0)
    notices.show('기준 예시 열림')
    timer.advance(NOTICE_MS)
    expect(changes).toBe(2)
    stop()
    notices.show('캐시를 둔 API 열림')
    expect(changes).toBe(2)
  })

  it('닫으면 걸어 둔 4초도 거둔다', () => {
    const timer = manualTimer()
    const notices = createNoticeStore(timer)

    notices.show('기준 예시 열림')
    notices.close()
    expect(timer.pending).toBe(0)
  })
})
