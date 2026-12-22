import { describe, expect, it, vi } from 'vitest'
import { manualTimer } from '../test/frames'
import { createNoticeStore, NOTICE_MS, type NoticeStore } from './noticeStore'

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

describe('SPEC-007 단추 달린 알림의 저장소', () => {
  const TEXT = 'v0.2 에 새 기능이 있습니다'

  // 단추 달린 알림 하나를 띄운다. 부른 차례와 그때 알림이 떠 있었는지를 적는다
  function openWithAction() {
    const timer = manualTimer()
    const notices = createNoticeStore(timer)
    const calls: string[] = []
    const record = (name: string) => () => calls.push(`${name}, 알림 ${notices.get() === null ? '없음' : '있음'}`)
    notices.showWithAction(TEXT, { label: '보기', run: record('단추의 일') }, record('사람이 닫음'))
    return { timer, notices, calls }
  }

  it('AC-14 단추의 글자와 닫기가 있고, 시간이 지나도 사라지지 않는다', () => {
    const { timer, notices, calls } = openWithAction()

    expect(notices.get()).toMatchObject({ text: TEXT, closable: true, action: { label: '보기' } })
    expect(timer.pending).toBe(0)
    timer.advance(NOTICE_MS * 10)
    expect(notices.get()?.text).toBe(TEXT)
    expect(calls).toEqual([])
  })

  it('AC-14 앞 알림의 4초가 단추 달린 알림을 지우지 않는다', () => {
    const timer = manualTimer()
    const notices = createNoticeStore(timer)

    notices.show('기준 예시 열림')
    notices.showWithAction(TEXT, { label: '보기', run: () => undefined }, () => undefined)
    timer.advance(NOTICE_MS)
    expect(notices.get()?.text).toBe(TEXT)
  })

  it('AC-15 단추를 누르면 알림이 사라진 뒤 단추의 일을 하고, 그다음 사람이 닫았다고 알린다', () => {
    const { notices, calls } = openWithAction()

    notices.get()?.action?.run()
    expect(notices.get()).toBeNull()
    expect(calls).toEqual(['단추의 일, 알림 없음', '사람이 닫음, 알림 없음'])
  })

  it('AC-16 닫기(×)를 누르면 단추의 일은 하지 않고 사람이 닫았다고 한 번만 알린다', () => {
    const { notices, calls } = openWithAction()

    notices.close()
    notices.close()
    expect(notices.get()).toBeNull()
    expect(calls).toEqual(['사람이 닫음, 알림 없음'])
  })

  it.each([
    ['보통 알림', (notices: NoticeStore) => notices.show('끝났습니다')],
    ['닫을 때까지 남는 알림', (notices: NoticeStore) => notices.showUntilClosed(TEXT)],
    ['단추 달린 알림', (notices: NoticeStore) => notices.showWithAction(TEXT, { label: '보기', run: () => undefined }, () => undefined)],
  ])('AC-17 다른 알림(%s)에 밀려 사라지면 사람이 닫았다고 알리지 않고, 뒤에 온 알림을 닫아도 그렇다', (_name, push) => {
    const { notices, calls } = openWithAction()

    push(notices)
    notices.close()
    expect(notices.get()).toBeNull()
    expect(calls).toEqual([])
  })

  it('AC-17 이미 밀려난 알림의 단추를 눌러도 아무 일이 없고 떠 있는 알림은 그대로다', () => {
    const { notices, calls } = openWithAction()
    const pushedOut = notices.get()

    notices.show('끝났습니다')
    pushedOut?.action?.run()
    expect(notices.get()?.text).toBe('끝났습니다')
    expect(calls).toEqual([])
  })

  it('글자가 같아도 뒤에 온 알림의 단추로 바뀌고, 단추 없는 알림이면 단추가 없어진다', () => {
    const { notices, calls } = openWithAction()
    const later = vi.fn()

    notices.showWithAction(TEXT, { label: '보기', run: later }, () => undefined)
    notices.get()?.action?.run()
    expect(later).toHaveBeenCalledOnce()
    expect(calls).toEqual([])

    notices.showWithAction(TEXT, { label: '보기', run: later }, () => undefined)
    notices.showUntilClosed(TEXT)
    expect(notices.get()).toEqual({ text: TEXT, closable: true })
  })

  it('단추의 일이 새 알림을 띄우면 그 알림이 남는다', () => {
    const notices = createNoticeStore(manualTimer())
    const onClosedByPerson = vi.fn()

    notices.showWithAction(TEXT, { label: '보기', run: () => notices.show('기준 예시 열림') }, onClosedByPerson)
    notices.get()?.action?.run()
    expect(notices.get()?.text).toBe('기준 예시 열림')
    expect(onClosedByPerson).toHaveBeenCalledOnce()
  })
})
