import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { FieldGroup, NumberField, PanelNote, SelectBox, SelectField, ShareNote, SliderField, SwitchField } from './fields'

const noop = () => undefined

describe('SPEC-003 설정 패널의 숫자 칸', () => {
  it('레이블로 찾히고 단위 글자가 설명으로 붙는다', () => {
    render(<NumberField label="자기 일 시간" unit="ms" text="60" onTextChange={noop} onCommit={noop} />)
    const field = screen.getByRole('textbox', { name: '자기 일 시간' })

    expect(field).toHaveValue('60')
    expect(field).toHaveAccessibleDescription('ms')
    expect(field).not.toHaveAttribute('aria-invalid')
  })

  it('AC-16 치는 글자를 알리고, Enter·떠날 때 반영을, Esc 에 그만두기를 알린다', () => {
    const handlers = { onTextChange: vi.fn(), onCommit: vi.fn(), onCancel: vi.fn() }
    render(<NumberField label="초당 한도" text="5000" {...handlers} />)
    const field = screen.getByRole('textbox', { name: '초당 한도' })

    fireEvent.change(field, { target: { value: '6000' } })
    expect(handlers.onTextChange).toHaveBeenCalledWith('6000')
    fireEvent.keyDown(field, { key: 'Enter' })
    fireEvent.blur(field)
    expect(handlers.onCommit).toHaveBeenCalledTimes(2)
    fireEvent.keyDown(field, { key: 'Escape' })
    expect(handlers.onCancel).toHaveBeenCalledTimes(1)
  })

  it('AC-17 떠날 때의 처리기(onLeave)가 있으면 칸을 떠날 때는 그것을 부른다(Enter 는 onCommit)', () => {
    const handlers = { onTextChange: noop, onCommit: vi.fn(), onLeave: vi.fn() }
    render(<NumberField label="초당 한도" text="5000" {...handlers} />)
    const field = screen.getByRole('textbox', { name: '초당 한도' })

    fireEvent.blur(field)
    expect(handlers.onLeave).toHaveBeenCalledTimes(1)
    expect(handlers.onCommit).not.toHaveBeenCalled()
  })

  it('칸의 Esc 는 칸에서 끝나고 문서까지 올라가지 않는다(고른 것이 풀리지 않게)', () => {
    const onDocumentKey = vi.fn()
    document.addEventListener('keydown', onDocumentKey)
    render(<NumberField label="초당 한도" text="5000" onTextChange={noop} onCommit={noop} onCancel={noop} />)

    fireEvent.keyDown(screen.getByRole('textbox', { name: '초당 한도' }), { key: 'Escape' })
    fireEvent.keyDown(screen.getByRole('textbox', { name: '초당 한도' }), { key: 'a' })

    // 다른 키는 그대로 올라간다
    expect(onDocumentKey.mock.calls.map(([event]) => event.key)).toEqual(['a'])
    document.removeEventListener('keydown', onDocumentKey)
  })

  it('AC-17 범위 알림이 있으면 칸 아래 한 줄로 보이고 칸이 틀린 값으로 읽힌다', () => {
    render(<NumberField label="동시 처리 수" text="5000" alert="1~1,000 사이의 값만 받습니다" onTextChange={noop} onCommit={noop} />)
    const field = screen.getByRole('textbox', { name: '동시 처리 수' })

    expect(screen.getByText('1~1,000 사이의 값만 받습니다')).toBeVisible()
    expect(field).toHaveAttribute('aria-invalid', 'true')
    expect(field).toHaveAccessibleDescription('1~1,000 사이의 값만 받습니다')
  })
})

describe('SPEC-003 설정 패널의 슬라이더 + 숫자 칸', () => {
  it('AC-18 같은 이름의 슬라이더와 숫자 칸이 있고, 슬라이더를 움직이면 바로 알린다', () => {
    const onSlide = vi.fn()
    render(
      <SliderField
        label="적중률"
        unit="%"
        text="70"
        onTextChange={noop}
        onCommit={noop}
        slider={{ value: 70, max: 100, valueText: '70%', onChange: onSlide }}
      />,
    )

    expect(screen.getByRole('textbox', { name: '적중률' })).toHaveValue('70')
    const slider = screen.getByRole('slider', { name: '적중률' })
    expect(slider).toHaveAttribute('aria-valuetext', '70%')
    fireEvent.change(slider, { target: { value: '80' } })
    expect(onSlide).toHaveBeenCalledWith(80)
  })
})

describe('SPEC-003 설정 패널의 고르는 칸', () => {
  it('AC-20 제품을 레이블로 찾고 고르면 고른 값을 알린다', () => {
    const onChange = vi.fn()
    render(
      <SelectField
        label="제품"
        value="eks"
        options={[
          { value: 'eks', label: 'EKS' },
          { value: 'lambda', label: 'Lambda' },
        ]}
        onChange={onChange}
      />,
    )
    const select = screen.getByRole('combobox', { name: '제품' })

    expect(select).toHaveValue('eks')
    fireEvent.change(select, { target: { value: 'lambda' } })
    expect(onChange).toHaveBeenCalledWith('lambda')
  })
})

describe('SPEC-005 레이블이 보이지 않는 고르는 칸', () => {
  it('AC-8 받은 이름으로 찾히고 보이는 글자는 고를 것뿐이다. 고르면 고른 값을 알린다', () => {
    const onChange = vi.fn()
    render(<SelectBox name="시험 길이" value="300" options={[{ value: '300', label: '5분' }, { value: '600', label: '10분' }]} onChange={onChange} />)
    const select = screen.getByRole('combobox', { name: '시험 길이' })

    expect(select).toHaveValue('300')
    expect(screen.queryByText('시험 길이')).not.toBeInTheDocument()
    fireEvent.change(select, { target: { value: '600' } })
    expect(onChange).toHaveBeenCalledWith('600')
  })
})

describe('SPEC-003 설정 패널의 켬/끔', () => {
  it('AC-19 표준 스위치로 켬·끔을 읽고, 누르면 바뀐 값을 알린다', () => {
    const onChange = vi.fn()
    const { rerender } = render(<SwitchField label="자동 확장" checked onChange={onChange} />)
    const toggle = screen.getByRole('switch', { name: '자동 확장' })

    expect(toggle).toBeChecked()
    expect(screen.getByText('켬')).toBeVisible()
    fireEvent.click(toggle)
    expect(onChange).toHaveBeenCalledWith(false)

    rerender(<SwitchField label="자동 확장" checked={false} onChange={onChange} />)
    expect(screen.getByRole('switch', { name: '자동 확장' })).not.toBeChecked()
    expect(screen.getByText('끔')).toBeVisible()
  })
})

describe('SPEC-003 설정 패널의 설명 줄', () => {
  it('설명 한 줄을 보인다', () => {
    render(<PanelNote>노드 하나에 시간당 $0.10</PanelNote>)

    expect(screen.getByText('노드 하나에 시간당 $0.10')).toBeVisible()
  })

  it('AC-21 로드 밸런서에서 나가는 호출의 지금 몫을 한 줄로 보인다', () => {
    render(<ShareNote count={3} share={1 / 3} />)

    expect(screen.getByText(/나가는 호출 3개 가운데 이 연결의 몫/)).toHaveTextContent('나가는 호출 3개 가운데 이 연결의 몫 33%')
  })
})

describe('SPEC-008 접는 묶음', () => {
  const summary = '사용률 70% · 15초마다'
  const group = (open: boolean, onToggle: () => void = noop) => (
    <FieldGroup title="파드 확장" fold={{ summary, open, onToggle }}>
      <NumberField label="minReplicas" text="2" onTextChange={noop} onCommit={noop} />
    </FieldGroup>
  )

  it('AC-13 접히면 머리 단추에 제목과 한 줄 요약이 보이고 줄은 없다. 단추의 이름은 제목, 요약은 설명이다', () => {
    render(group(false))
    const head = within(screen.getByRole('group', { name: '파드 확장' })).getByRole('button', { name: '파드 확장', expanded: false })

    expect(within(head).getByText(summary)).toBeVisible()
    expect(head).toHaveAccessibleDescription(summary)
    expect(head).not.toHaveAttribute('aria-controls')
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('AC-13 펼치면 요약이 사라지고 줄이 보이며, 단추가 줄의 자리를 가리킨다', () => {
    render(group(true))
    const head = screen.getByRole('button', { name: '파드 확장', expanded: true })
    const body = document.getElementById(head.getAttribute('aria-controls') ?? '')

    expect(screen.queryByText(summary)).not.toBeInTheDocument()
    expect(head).not.toHaveAccessibleDescription()
    expect(body).toContainElement(screen.getByRole('textbox', { name: 'minReplicas' }))
  })

  it('AC-13 누르면 알리기만 하고, 펼침은 받은 값을 따른다', () => {
    const onToggle = vi.fn()
    const { rerender } = render(group(false, onToggle))

    fireEvent.click(screen.getByRole('button', { name: '파드 확장' }))
    expect(onToggle).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: '파드 확장' })).toHaveAttribute('aria-expanded', 'false')
    rerender(group(true, onToggle))
    expect(screen.getByRole('button', { name: '파드 확장' })).toHaveAttribute('aria-expanded', 'true')
  })

  it('AC-14 말줄임이 되어도 요약 전체가 읽힌다(전체가 뜨는 것은 e2e/language-overflow.spec.ts)', () => {
    render(group(false))

    expect(screen.getByRole('button', { name: '파드 확장' })).toHaveAccessibleDescription(summary)
  })

  it('AC-13 묶음의 이름은 제목이고, 묶음 밖의 줄은 들지 않는다', () => {
    render(
      <>
        <NumberField label="자기 일 시간" text="60" onTextChange={noop} onCommit={noop} />
        {group(true)}
      </>,
    )

    expect(within(screen.getByRole('group', { name: '파드 확장' })).getAllByRole('textbox')).toEqual([screen.getByRole('textbox', { name: 'minReplicas' })])
  })
})

describe('SPEC-008 고르는 칸의 알림', () => {
  it('알림이 있으면 칸 아래에 보이고 칸의 설명으로 읽힌다. 떠난 것을 알린다', () => {
    const onLeave = vi.fn()
    const field = (alert: string | null) => (
      <SelectField label="방식" value="queue" options={[{ value: 'queue', label: '큐에 쌓인 것 기준 (KEDA)' }]} onChange={noop} alert={alert} onLeave={onLeave} />
    )
    const { rerender } = render(field(null))
    const select = screen.getByRole('combobox', { name: '방식' })
    expect(select).not.toHaveAccessibleDescription()

    rerender(field('사용률 기준의 minReplicas는 1 이상이어야 합니다'))
    expect(screen.getByText('사용률 기준의 minReplicas는 1 이상이어야 합니다')).toBeVisible()
    expect(select).toHaveAccessibleDescription('사용률 기준의 minReplicas는 1 이상이어야 합니다')
    fireEvent.blur(select)
    expect(onLeave).toHaveBeenCalledTimes(1)
  })
})
