// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { getLanguage, setLanguage } from '../language/language'
import { manualTimer } from '../test/frames'
import { createNoticeStore, NOTICE_MS } from './noticeStore'

const text = () => (getLanguage() === 'ko' ? '정리했습니다' : 'Done')

describe('SPEC-021 영어로 보기 — 떠 있는 알림', () => {
  it('AC-5 언어가 바뀌면 구독한 쪽에 알리고 바뀐 언어로 읽힌다. 읽을 때마다 같은 객체이고 남은 시간은 그대로다', () => {
    const timer = manualTimer()
    const notices = createNoticeStore(timer)
    const listener = vi.fn()
    notices.subscribe(listener)
    notices.show(text)
    expect(notices.get()?.text).toBe('정리했습니다')
    timer.advance(NOTICE_MS - 1)
    listener.mockClear()

    setLanguage('en')

    expect(listener).toHaveBeenCalledOnce()
    expect(notices.get()).toEqual({ text: 'Done', closable: false })
    expect(notices.get()).toBe(notices.get())
    timer.advance(1)
    expect(notices.get()).toBeNull()
  })

  it('단추의 글자도 바뀌고, 바뀐 뒤에 눌러도 하던 일을 한다', () => {
    const notices = createNoticeStore(manualTimer())
    const [run, closed] = [vi.fn(), vi.fn()]
    notices.showWithAction(text, { label: text, run }, closed)
    setLanguage('en')
    const shown = notices.get()
    expect(shown?.action?.label).toBe('Done')
    shown?.action?.run()
    expect([run, closed].map(({ mock }) => mock.calls.length)).toEqual([1, 1])
    expect(notices.get()).toBeNull()
  })

  it('글자를 만드는 함수의 값이 바뀐 뒤에 새 알림이 오면, 보이던 글자와 견주어 바꾼다', () => {
    const notices = createNoticeStore(manualTimer())
    let name = '앞'
    const opened = () => `${name} 열림`
    notices.show(opened)
    name = '뒤'
    notices.show(() => opened())
    expect(notices.get()?.text).toBe('뒤 열림')
  })

  it('거두기는 띄운 것이 아직 떠 있을 때만 거둔다', () => {
    const notices = createNoticeStore(manualTimer())
    const withdraw = notices.show('앞')
    notices.show('뒤')
    withdraw()
    expect(notices.get()?.text).toBe('뒤')
    notices.show('뒤')()
    expect(notices.get()).toBeNull()
  })
})
