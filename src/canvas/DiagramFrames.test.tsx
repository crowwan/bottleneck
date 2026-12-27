// 구성도 틀의 이름표(SPEC-016 AC-7). 틀 위의 누르기·끌기와 실제 자리는 e2e/diagram-frames.spec.ts
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ENTRY_BY_ID, type EntryId } from '../learn/entries'
import { DiagramFrames } from './DiagramFrames'
import type { DiagramFrameKind } from '../frames/diagramRects'

const KINDS = ['region', 'vpc', 'public', 'private', 'data'] as const satisfies readonly DiagramFrameKind[]
const FRAMES = KINDS.map((kind) => ({ kind, rect: { x: 0, y: 0, width: 300, height: 200 } }))

const WORDS: ReadonlyArray<readonly [string, EntryId]> = [
  ['리전 ap-northeast-2', 'region'],
  ['VPC', 'vpc'],
  ['가용 영역 2a · 2b · 2c', 'availabilityZone'],
  ['퍼블릭 서브넷', 'subnet'],
  ['프라이빗 서브넷', 'subnet'],
  ['데이터 서브넷', 'subnet'],
]

describe('SPEC-016 구성도 틀 — 이름표의 뜻', () => {
  it.each(WORDS)('AC-7 "%s"에 포인터를 올리거나 포커스를 주면 알아보기의 한 줄(%s)이 뜨고, 벗어나면 사라진다', (word, entry) => {
    render(<DiagramFrames frames={FRAMES} regionCode="ap-northeast-2" regionName={null} />)
    const label = screen.getByRole('button', { name: word })
    expect(screen.queryByRole('tooltip')).toBeNull()

    fireEvent.pointerEnter(label)
    expect(screen.getByRole('tooltip')).toHaveTextContent(ENTRY_BY_ID[entry].one)
    expect(label).toHaveAccessibleDescription(ENTRY_BY_ID[entry].one)
    fireEvent.pointerLeave(label)
    expect(screen.queryByRole('tooltip')).toBeNull()

    fireEvent.focus(label)
    expect(screen.getByRole('tooltip')).toHaveTextContent(ENTRY_BY_ID[entry].one)
    fireEvent.blur(label)
    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it('누른 채 지나가는 동안(끌기 · 고르는 네모)에는 뜨지 않는다', () => {
    render(<DiagramFrames frames={FRAMES} regionCode="ap-northeast-2" regionName={null} />)
    fireEvent.pointerEnter(screen.getByRole('button', { name: 'VPC' }), { buttons: 1 })
    expect(screen.queryByRole('tooltip')).toBeNull()
  })
})

describe('SPEC-018 리전 여럿 — 이름표가 읽는 리전', () => {
  it('리전의 이름표와 가용 영역은 받은 리전의 것이다', () => {
    render(<DiagramFrames frames={FRAMES} regionCode="ap-northeast-1" regionName={null} />)
    for (const name of ['리전 ap-northeast-1', '가용 영역 1a · 1c · 1d']) expect(screen.getByRole('button', { name })).toBeInTheDocument()
  })

  it('AC-16 이름을 받으면 리전의 이름표에만 붙는다', () => {
    render(<DiagramFrames frames={FRAMES} regionCode="us-east-1" regionName="버지니아" />)
    expect(screen.getAllByRole('button').map((label) => label.textContent)).toEqual(['리전 us-east-1 · 버지니아', 'VPC', '가용 영역 1a · 1b · 1c', '퍼블릭 서브넷', '프라이빗 서브넷', '데이터 서브넷'])
  })
})
