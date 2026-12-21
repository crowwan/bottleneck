import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useDraft, type DraftResult } from './useDraft'

// 받는 쪽: 숫자면 받고, 빈 칸은 알릴 것 없이, 그 밖은 알림 문장과 함께 받지 않는다
function numbersOnly(accepted: string[]) {
  return (text: string): DraftResult => {
    if (text === '') return { ok: false, alert: null }
    if (!/^\d+$/.test(text)) return { ok: false, alert: '0 이상의 값만 받습니다' }
    accepted.push(text)
    return { ok: true }
  }
}

function setup(shown = '500') {
  const accepted: string[] = []
  const hook = renderHook(({ value }) => useDraft(value, numbersOnly(accepted)), { initialProps: { value: shown } })
  return { accepted, hook, field: () => hook.result.current }
}

describe('SPEC-003 숫자 칸의 초안(트래픽·설정 패널이 같이 쓴다)', () => {
  it('AC-16 치는 동안은 칸에만 보이고, Enter 에 반영한다', () => {
    const { accepted, field } = setup()

    act(() => field().onTextChange('800'))
    expect(field().text).toBe('800')
    expect(accepted).toEqual([])

    act(() => field().onCommit())
    expect(accepted).toEqual(['800'])
  })

  it('AC-16 칸을 떠날 때도 반영하고, 반영한 뒤에는 받은 쪽의 값을 보인다', () => {
    const { accepted, field, hook } = setup()
    act(() => field().onTextChange('800'))

    act(() => field().onLeave?.())
    hook.rerender({ value: '800' })

    expect(accepted).toEqual(['800'])
    expect(field().text).toBe('800')
  })

  it('AC-17 Enter 에서 받지 않으면 친 글자를 두고 알림을 보인다. 다시 치면 알림이 사라진다', () => {
    const { accepted, field } = setup()
    act(() => field().onTextChange('-5'))

    act(() => field().onCommit())
    expect(accepted).toEqual([])
    expect(field().text).toBe('-5')
    expect(field().alert).toBe('0 이상의 값만 받습니다')

    act(() => field().onTextChange('-'))
    expect(field().alert).toBeNull()
  })

  it('AC-17 받지 않는 값으로 칸을 떠나면 앞 값으로 돌아가고 알림도 사라진다', () => {
    const { accepted, field } = setup()
    act(() => field().onTextChange('abc'))
    act(() => field().onCommit())

    act(() => field().onLeave?.())

    expect(accepted).toEqual([])
    expect(field().text).toBe('500')
    expect(field().alert).toBeNull()
  })

  it('알릴 것 없이 받지 않으면(빈 칸) Enter 에서도 앞 값으로 돌아간다', () => {
    const { field } = setup()
    act(() => field().onTextChange(''))

    act(() => field().onCommit())

    expect(field().text).toBe('500')
  })

  it('Esc 는 친 글자와 알림을 버린다', () => {
    const { accepted, field } = setup()
    act(() => field().onTextChange('x'))
    act(() => field().onCommit())

    act(() => field().onCancel?.())

    expect(field().text).toBe('500')
    expect(field().alert).toBeNull()
    expect(accepted).toEqual([])
  })

  it('치지 않았거나 같은 글자면 받는 쪽을 부르지 않는다', () => {
    const commit = vi.fn((): DraftResult => ({ ok: true }))
    const { result } = renderHook(() => useDraft('500', commit))

    act(() => result.current.onLeave?.())
    act(() => result.current.onTextChange('500'))
    act(() => result.current.onCommit())

    expect(commit).not.toHaveBeenCalled()
  })
})
