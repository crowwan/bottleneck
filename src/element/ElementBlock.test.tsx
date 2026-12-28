import { act, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { setLanguage } from '../language/language'
import { ElementBlock } from './ElementBlock'

describe('SPEC-015 바꾼 흔적 — 막대', () => {
  it('AC-21 전의 자리가 눈금으로 남는다. 100% 를 넘었으면 막대의 끝이고, 글자는 붙지 않는다', () => {
    const { rerender } = render(<ElementBlock kind="db" name="DB" state="ok" usage={0.15} primary="15%" usageBefore={0.5} />)
    expect(screen.getByRole('img', { name: '바꾸기 전 50%' })).toHaveStyle({ left: '50%' })

    rerender(<ElementBlock kind="compute" name="API 서버" state="ok" usage={0.27} cells={16} primary="27%" usageBefore={1.25} />)
    const tick = screen.getByRole('img', { name: '바꾸기 전 125%' })
    expect(tick).toHaveStyle({ left: '100%' })
    expect(tick).toBeEmptyDOMElement()

    rerender(<ElementBlock kind="db" name="DB" state="ok" usage={0.15} primary="15%" />)
    expect(screen.queryByRole('img', { name: /바꾸기 전/ })).toBeNull()
  })
})

describe('요소 블록', () => {
  it('이름, 상태, 사용률을 한 덩어리의 접근성 이름으로 갖는다', () => {
    render(<ElementBlock kind="db" name="DB" state="down" badge="먼저 무너짐" usage={1.4} primary="140%" />)

    expect(screen.getByRole('group', { name: 'DB, 먼저 무너짐, 사용률 140%' })).toBeInTheDocument()
  })

  it('괜찮으면 상태 배지가 없고 이름에는 "괜찮음"이 들어간다', () => {
    render(<ElementBlock kind="cache" name="캐시" state="ok" usage={0.42} primary="42%" />)

    expect(screen.getByRole('group', { name: '캐시, 괜찮음, 사용률 42%' })).toBeInTheDocument()
    expect(screen.queryByText(/아슬아슬|무너짐|괜찮음/)).not.toBeInTheDocument()
  })

  it.each([
    ['warn', '아슬아슬'],
    ['down', '무너짐'],
    ['follow', '따라 무너짐'],
  ] as const)('상태 %s 는 배지 글자를 주지 않으면 "%s" 배지를 단다', (state, label) => {
    render(<ElementBlock kind="loadBalancer" name="로드 밸런서" state={state} usage={0.9} primary="90%" />)

    expect(screen.getByText(label)).toBeVisible()
    expect(screen.getByRole('group', { name: `로드 밸런서, ${label}, 사용률 90%` })).toBeInTheDocument()
  })

  it('배지 글자를 주면 그 글자가 배지와 이름에 쓰인다(밀림, 쌓이는 중, 먼저 무너짐)', () => {
    render(<ElementBlock kind="compute" name="작업 처리" state="warn" badge="밀림" usage={1} primary="100%" />)

    expect(screen.getByText('밀림')).toBeVisible()
    expect(screen.getByRole('group', { name: '작업 처리, 밀림, 사용률 100%' })).toBeInTheDocument()
  })

  it('포커스를 받는다', () => {
    render(<ElementBlock kind="queue" name="큐" state="ok" usage={0.1} primary="0%" />)
    const block = screen.getByRole('group', { name: '큐, 괜찮음, 대기 0%' })

    block.focus()

    expect(block).toHaveFocus()
  })

  it('SPEC-016 AC-24 큐는 이름에 사용률 대신 "대기 N%"가 들어간다(큐의 숫자는 대기 시간 ÷ 기다려도 되는 시간이다)', () => {
    render(<ElementBlock kind="queue" name="큐" state="warn" badge="쌓이는 중" usage={0.33} primary="33%" />)

    expect(screen.getByRole('group', { name: '큐, 쌓이는 중, 대기 33%' })).toBeInTheDocument()
  })

  it('처리 한도가 없으면(사용률 없음) 이름에 "사용률 없음"이 들어간다', () => {
    render(<ElementBlock kind="compute" name="API 서버" state="ok" usage={null} primary="—" />)

    expect(screen.getByRole('group', { name: 'API 서버, 괜찮음, 사용률 없음' })).toBeInTheDocument()
  })

  it('SPEC-016 AC-22 블록 안의 숫자는 하나다', () => {
    render(<ElementBlock kind="db" name="DB" state="warn" usage={0.8} primary="80%" />)
    const block = screen.getByRole('group', { name: 'DB, 아슬아슬, 사용률 80%' })

    expect(within(block).getByText('80%')).toBeVisible()
    // 숫자가 든 글자는 그것뿐이다(이름표와 배지에는 숫자가 없다)
    expect(within(block).getAllByText(/\d/)).toHaveLength(1)
  })

  it('이름표는 블록 아래에 보이지만 블록 이름에 이미 있어 따로 읽히지 않는다', () => {
    render(<ElementBlock kind="externalApi" name="외부 AI API" state="ok" usage={0.2} primary="20%" />)

    expect(screen.getByText('외부 AI API')).toHaveAttribute('aria-hidden', 'true')
  })

  // 게이지의 찬 정도는 글자가 없는 모양이라 식별자로 찾는다(PLAYBOOK "요소 찾기"의 예외)
  describe('게이지', () => {
    it('막대는 사용률만큼 찬다', () => {
      render(<ElementBlock kind="cache" name="캐시" state="ok" usage={0.42} primary="42%" />)

      expect(screen.getByTestId('gauge-fill')).toHaveStyle({ width: '42%' })
    })

    it('사용률이 100% 를 넘어도 막대는 꽉 찬 데서 멈춘다', () => {
      render(<ElementBlock kind="db" name="DB" state="down" usage={1.4} primary="140%" />)

      expect(screen.getByTestId('gauge-fill')).toHaveStyle({ width: '100%' })
    })

    it('사용률이 없으면 막대는 빈 채다', () => {
      render(<ElementBlock kind="db" name="DB" state="ok" usage={null} primary="—" />)

      expect(screen.getByTestId('gauge-fill')).toHaveStyle({ width: '0%' })
    })

    it('사용률이 없으면 칸은 모두 빈 채다', () => {
      render(<ElementBlock kind="compute" name="API 서버" state="ok" usage={null} cells={4} primary="—" />)

      expect(screen.getAllByTestId('gauge-cell').filter((cell) => cell.dataset.on === 'true')).toHaveLength(0)
    })

    it('개수가 있으면 개수만큼의 칸이 되고 사용률만큼 칸이 찬다', () => {
      render(<ElementBlock kind="compute" name="API 서버" state="ok" usage={0.5} cells={16} primary="50%" />)
      const cells = screen.getAllByTestId('gauge-cell')

      expect(cells).toHaveLength(16)
      expect(cells.filter((cell) => cell.dataset.on === 'true')).toHaveLength(8)
      expect(screen.queryByTestId('gauge-fill')).not.toBeInTheDocument()
    })

    it('사용률이 100% 를 넘어도 칸은 모두 찬 데서 멈춘다', () => {
      render(<ElementBlock kind="compute" name="API 서버" state="follow" usage={1.4} cells={16} primary="140%" />)
      const cells = screen.getAllByTestId('gauge-cell')

      expect(cells.filter((cell) => cell.dataset.on === 'true')).toHaveLength(16)
    })
  })

  describe('발생원', () => {
    it('게이지 없이 숫자 하나만 보이고, 이름에는 사용률 대신 그 숫자가 들어간다', () => {
      render(<ElementBlock kind="source" name="사용자" primary="초당 500" />)
      const block = screen.getByRole('group', { name: '사용자, 괜찮음, 초당 500' })

      expect(within(block).getByText('초당 500')).toBeVisible()
      expect(screen.queryByTestId('gauge-fill')).not.toBeInTheDocument()
      expect(screen.queryAllByTestId('gauge-cell')).toHaveLength(0)
    })
  })

  it('상태와 종류를 data 속성으로 드러낸다(모양과 캡처가 쓴다)', () => {
    render(<ElementBlock kind="compute" name="API 서버" state="follow" usage={1.1} primary="110%" />)
    const block = screen.getByRole('group', { name: 'API 서버, 따라 무너짐, 사용률 110%' })

    expect(block).toHaveAttribute('data-state', 'follow')
    expect(block).toHaveAttribute('data-kind', 'compute')
  })
})

describe('SPEC-003 요소 블록의 고른 상태와 흐려진 상태', () => {
  it.each(['ok', 'warn', 'down', 'follow'] as const)('상태 %s 에서 고르면 상태는 그대로이고 고른 표시가 더해진다', (state) => {
    render(<ElementBlock kind="compute" name="API 서버" state={state} usage={0.5} primary="50%" selected />)
    const block = screen.getByRole('group', { name: /^API 서버,/ })

    expect(block).toHaveAttribute('data-state', state)
    expect(block).toHaveAttribute('data-selected', 'true')
  })

  it('고른 블록은 이름 끝에 "고름"이 붙고, 고르지 않은 블록에는 없다', () => {
    const { rerender } = render(<ElementBlock kind="db" name="DB" state="warn" usage={0.82} primary="82%" selected />)
    expect(screen.getByRole('group', { name: 'DB, 아슬아슬, 사용률 82%, 고름' })).toBeInTheDocument()

    rerender(<ElementBlock kind="db" name="DB" state="warn" usage={0.82} primary="82%" />)
    const block = screen.getByRole('group', { name: 'DB, 아슬아슬, 사용률 82%' })
    expect(block).not.toHaveAttribute('data-selected')
  })

  it('발생원도 고를 수 있다', () => {
    render(<ElementBlock kind="source" name="사용자" primary="초당 500" selected />)

    expect(screen.getByRole('group', { name: '사용자, 괜찮음, 초당 500, 고름' })).toHaveAttribute('data-selected', 'true')
  })

  it('이을 수 없어 흐려진 블록은 흐려진 표시를 단다(잇는 동안만, 이름은 그대로)', () => {
    render(<ElementBlock kind="queue" name="큐" state="ok" usage={0} primary="0%" dimmed />)

    expect(screen.getByRole('group', { name: '큐, 괜찮음, 대기 0%' })).toHaveAttribute('data-dimmed', 'true')
  })
})

describe('SPEC-008 "쉬는 중" 배지', () => {
  it('AC-8 괜찮음 상태에도 배지 글자를 주면 배지가 붙고 이름에 읽힌다. 상태는 괜찮음 그대로다', () => {
    render(<ElementBlock kind="compute" name="워커" state="ok" badge="쉬는 중" usage={null} primary="—" />)
    const block = screen.getByRole('group', { name: '워커, 쉬는 중, 사용률 없음' })

    expect(within(block).getByText('쉬는 중')).toHaveAttribute('data-tone', 'ok')
    expect(block).toHaveAttribute('data-state', 'ok')
  })
})

describe('SPEC-021 영어로 보기 — 요소 블록', () => {
  it('AC-5 바깥이 다시 그리지 않아도 언어가 바뀌면 읽히는 이름이 바뀐다(React Flow 가 요소 모양을 memo 로 감싼다)', () => {
    render(<ElementBlock kind="queue" name="큐" state="ok" usage={0.4} primary="40%" selected />)
    expect(screen.getByRole('group')).toHaveAccessibleName('큐, 괜찮음, 대기 40%, 고름')

    act(() => setLanguage('en'))

    expect(screen.getByRole('group')).toHaveAccessibleName('큐, Healthy, Wait 40%, selected')
  })
})
