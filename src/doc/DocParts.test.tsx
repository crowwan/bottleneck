import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { FieldText } from '../controls/useDraft'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
import { seoulOnly } from '../sim/products'
import { ArchitectureThumb } from './ArchitectureThumb'
import { DocMenu, ExampleRow, FileRow, KeptRow, MenuGroup } from './DocMenu'
import { DocNameButton } from './DocNameButton'

const EMPTY = { duration: 300, regions: seoulOnly(), elements: [], connections: [] }

function nameField(text: string): FieldText {
  return { text, onTextChange: () => undefined, onCommit: () => undefined }
}

describe('SPEC-004 이름 단추', () => {
  it('위 줄의 아키텍처 이름이 단추이고, 펼쳤는지 aria-expanded 로 알린다 (AC-8 의 모양)', () => {
    const { rerender } = render(<DocNameButton name="큐로 나눈 비동기 작업" expanded={false} onToggle={() => undefined} />)
    const button = screen.getByRole('button', { name: '큐로 나눈 비동기 작업' })

    expect(button).toHaveAttribute('aria-expanded', 'false')
    rerender(<DocNameButton name="큐로 나눈 비동기 작업" expanded onToggle={() => undefined} />)
    expect(button).toHaveAttribute('aria-expanded', 'true')
  })

  it('누르면 onToggle 을 부르고, 메뉴의 id 를 받으면 aria-controls 로 가리킨다', () => {
    const onToggle = vi.fn()
    render(<DocNameButton name="API 서버 + DB" expanded={false} onToggle={onToggle} controls="doc-menu" />)
    const button = screen.getByRole('button', { name: 'API 서버 + DB' })

    fireEvent.click(button)
    expect(onToggle).toHaveBeenCalledOnce()
    expect(button).toHaveAttribute('aria-controls', 'doc-menu')
  })

  it('긴 이름은 단추에서 말줄임으로 보여도 이름 전체를 읽는다 (AC-15 의 모양. 전체가 뜨는 것은 e2e/language-overflow.spec.ts)', () => {
    const long = '결제 서버와 주문 처리와 알림 발송을 모두 담은 아주 긴 이름의 아키텍처'
    render(<DocNameButton name={long} expanded={false} onToggle={() => undefined} />)

    expect(screen.getByRole('button', { name: long })).toHaveTextContent(long)
  })
})

describe('SPEC-004 이름 메뉴', () => {
  it('이름 칸은 "이름" 레이블의 글자 칸이고 지금 이름이 들어 있다', () => {
    render(<DocMenu name={nameField('큐로 나눈 비동기 작업')} saveState="saved" />)

    expect(screen.getByRole('textbox', { name: '이름' })).toHaveValue('큐로 나눈 비동기 작업')
  })

  it('저장 상태 한 줄: 평소에는 저절로 저장된다고, 실패하면 저장하지 못하고 있다고 보인다', () => {
    const { rerender } = render(<DocMenu name={nameField('이름')} saveState="saved" />)
    expect(screen.getByText('이 브라우저에 저절로 저장됩니다')).toBeInTheDocument()

    rerender(<DocMenu name={nameField('이름')} saveState="failing" />)
    expect(screen.getByText('저장하지 못하고 있습니다')).toBeInTheDocument()
    expect(screen.queryByText('이 브라우저에 저절로 저장됩니다')).not.toBeInTheDocument()
  })

  it('메뉴 전체가 "이름 메뉴" 묶음이고, 받은 줄을 그대로 담는다', () => {
    render(
      <DocMenu id="doc-menu" name={nameField('이름')} saveState="saved">
        <MenuGroup title="파일">
          <FileRow title="파일로 내보내기" onSelect={() => undefined} />
        </MenuGroup>
      </DocMenu>,
    )
    const menu = screen.getByRole('group', { name: '이름 메뉴' })

    expect(menu).toHaveAttribute('id', 'doc-menu')
    expect(within(menu).getByRole('button', { name: '파일로 내보내기' })).toBeInTheDocument()
  })

  it('작은 제목(예시·파일)이 줄 묶음의 이름이다', () => {
    render(
      <MenuGroup title="예시">
        <ExampleRow name="API 서버 + DB" description="가장 단순한 구성" architecture={BASELINE_ARCHITECTURE} onSelect={() => undefined} />
        <ExampleRow name="빈 캔버스" description="처음부터 놓는다" architecture={EMPTY} onSelect={() => undefined} />
      </MenuGroup>,
    )
    const group = screen.getByRole('group', { name: '예시' })

    expect(within(group).getAllByRole('button').map((button) => button.textContent)).toEqual([
      expect.stringContaining('API 서버 + DB'),
      expect.stringContaining('빈 캔버스'),
    ])
  })
})

describe('SPEC-004 메뉴의 줄', () => {
  it('예시 줄은 이름이 단추 이름, 한 줄 설명이 설명이고, 누르면 onSelect 를 부른다', () => {
    const onSelect = vi.fn()
    render(<ExampleRow name="캐시를 둔 API" description="캐시가 DB 로 가는 양을 줄인다" architecture={BASELINE_ARCHITECTURE} onSelect={onSelect} />)
    const row = screen.getByRole('button', { name: '캐시를 둔 API' })

    expect(row).toHaveAccessibleDescription('캐시가 DB 로 가는 양을 줄인다')
    fireEvent.click(row)
    expect(onSelect).toHaveBeenCalledOnce()
  })

  it('지금 열린 줄만 aria-current="true" 다', () => {
    render(
      <>
        <ExampleRow name="API 서버 + DB" description="가" architecture={EMPTY} onSelect={() => undefined} />
        <ExampleRow name="큐로 나눈 비동기 작업" description="나" architecture={EMPTY} current onSelect={() => undefined} />
      </>,
    )

    expect(screen.getByRole('button', { name: 'API 서버 + DB' })).not.toHaveAttribute('aria-current')
    expect(screen.getByRole('button', { name: '큐로 나눈 비동기 작업' })).toHaveAttribute('aria-current', 'true')
  })

  it('방금 것 줄은 "방금 것 되살리기"가 이름이고 방금 것의 이름이 설명이다', () => {
    render(<KeptRow name="API 서버 + DB" architecture={BASELINE_ARCHITECTURE} onSelect={() => undefined} />)

    expect(screen.getByRole('button', { name: '방금 것 되살리기' })).toHaveAccessibleDescription('API 서버 + DB')
  })

  it('파일 줄은 글자만 있고 작은 그림이 없다', () => {
    const { container } = render(<FileRow title="파일 불러오기" onSelect={() => undefined} />)

    expect(screen.getByRole('button', { name: '파일 불러오기' })).toBeInTheDocument()
    expect(container.querySelector('svg')).toBeNull()
  })
})

describe('SPEC-004 예시 작은 그림', () => {
  it('장식이라 보조 기술에서 숨기고, 요소마다 네모·연결마다 선을 그린다', () => {
    const { container } = render(<ArchitectureThumb architecture={BASELINE_ARCHITECTURE} />)
    const svg = container.querySelector('svg')

    expect(svg).toHaveAttribute('aria-hidden', 'true')
    expect(container.querySelectorAll('.doc-thumb-box')).toHaveLength(BASELINE_ARCHITECTURE.elements.length)
    expect(container.querySelectorAll('.doc-thumb-line')).toHaveLength(BASELINE_ARCHITECTURE.connections.length)
  })

  it('요소가 없으면 빈 칸만 그린다', () => {
    const { container } = render(<ArchitectureThumb architecture={EMPTY} />)

    expect(container.querySelector('svg')).not.toBeNull()
    expect(container.querySelectorAll('.doc-thumb-box')).toHaveLength(0)
  })
})
