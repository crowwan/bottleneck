import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ShortcutList } from './ShortcutList'

describe('SPEC-009 단축키 목록', () => {
  it('AC-28 묶음마다 제목이 이름인 영역과 목록이 있고, 줄이 하는 일 + 키로 읽힌다', () => {
    render(
      <ShortcutList
        groups={[
          { title: '고치기', rows: [{ label: '복제', keys: [['⌘', 'D']] }, { label: '지우기', keys: [['Delete'], ['Backspace']] }] },
          { title: '보기', rows: [{ label: '처음부터', keys: [['R']] }] },
        ]}
      />,
    )

    expect(screen.getAllByRole('heading', { level: 3 }).map((title) => title.textContent)).toEqual(['고치기', '보기'])
    const rowsOf = (name: string) => within(within(screen.getByRole('region', { name })).getByRole('list')).getAllByRole('listitem')
    expect(rowsOf('고치기').map((row) => row.textContent)).toEqual(['복제 ⌘ D', '지우기 Delete · Backspace'])
    expect(rowsOf('보기').map((row) => row.textContent)).toEqual(['처음부터 R'])
  })

  it('키는 하나씩 키 모양(kbd)이고, 구분점은 키가 아니다', () => {
    render(<ShortcutList groups={[{ title: '고치기', rows: [{ label: '되돌리기 · 다시 하기', keys: [['Ctrl', 'Z'], ['Ctrl', 'Shift', 'Z']] }] }]} />)

    // kbd 는 역할이 없어 태그로 센다(PLAYBOOK "요소 찾기"의 예외)
    expect([...screen.getByRole('listitem').querySelectorAll('kbd')].map((key) => key.textContent)).toEqual(['Ctrl', 'Z', 'Ctrl', 'Shift', 'Z'])
  })
})
