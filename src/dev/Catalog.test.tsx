import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Catalog } from './Catalog'

describe('디자인 카탈로그', () => {
  it('토큰, 종류 그림, 요소 블록, 배지, 올리면 뜨는 정보, 연결 선을 묶음마다 보인다', () => {
    render(<Catalog />)

    expect(screen.getByRole('heading', { level: 1, name: '디자인 카탈로그' })).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual([
      '색',
      '글자',
      '종류 그림',
      '요소 블록',
      '계산 결과로 채운 블록',
      '상태 배지',
      '올리면 뜨는 정보',
      '위 줄과 조작 줄',
      '연결 선',
      '흐르는 점',
    ])
  })

  it('색 견본마다 토큰 이름이 붙는다', () => {
    render(<Catalog />)
    const colors = screen.getByRole('region', { name: '색' })

    expect(within(colors).getByText('--color-ring')).toBeInTheDocument()
    expect(within(colors).getByText('--color-down-soft')).toBeInTheDocument()
  })

  it('종류 그림 일곱 개에 종류 이름이 붙는다', () => {
    render(<Catalog />)
    const kinds = screen.getByRole('region', { name: '종류 그림' })

    for (const label of ['발생원', '로드 밸런서', '컴퓨트', '큐', '캐시', 'DB', '외부 API']) {
      expect(within(kinds).getByText(label)).toBeInTheDocument()
    }
  })

  it('요소 블록을 막대·칸마다 네 상태로, 발생원은 하나로 보인다', () => {
    render(<Catalog />)
    const blocks = within(screen.getByRole('region', { name: '요소 블록' })).getAllByRole('group')

    expect(blocks.map((block) => block.dataset.state)).toEqual([
      'ok',
      'warn',
      'down',
      'follow',
      'ok',
      'warn',
      'down',
      'follow',
      'ok',
    ])
  })

  it('SPEC-002 AC-7 기준 예시를 초당 500·1,000·1,500 으로 돌린 블록과 경계 견본에 배지 글자가 모두 나온다', () => {
    render(<Catalog />)
    const section = screen.getByRole('region', { name: '계산 결과로 채운 블록' })
    const names = within(section)
      .getAllByRole('group')
      .map((block) => block.getAttribute('aria-label') ?? '')

    for (const label of ['아슬아슬', '밀림', '쌓이는 중', '밀려 있음', '먼저 무너짐', '무너짐', '따라 무너짐']) {
      expect(names.some((name) => name.split(', ')[1] === label)).toBe(true)
    }
  })

  it('SPEC-002 AC-6 컴퓨트 칸 24 개와 25 개(막대)의 경계, 사용률 없는 "—" 블록, 큐 블록을 보인다', () => {
    render(<Catalog />)
    const section = screen.getByRole('region', { name: '계산 결과로 채운 블록' })

    // 칸은 글자가 없는 모양이라 식별자로 센다(PLAYBOOK "요소 찾기"의 예외)
    expect(within(within(section).getByRole('group', { name: /^파드 24,/ })).getAllByTestId('gauge-cell')).toHaveLength(24)
    expect(within(within(section).getByRole('group', { name: /^파드 25,/ })).queryAllByTestId('gauge-cell')).toHaveLength(0)
    expect(within(section).getByRole('group', { name: /^한도 없음, 괜찮음, 사용률 없음$/ })).toBeInTheDocument()
    expect(within(section).getByRole('group', { name: /^빠지지 않는 큐,/ })).toHaveTextContent('막힘')
  })

  it('배지 여섯 가지(아슬아슬, 밀림, 쌓이는 중·밀려 있음, 먼저 무너짐·무너짐, 따라 무너짐)를 보인다', () => {
    render(<Catalog />)
    const badges = screen.getByRole('region', { name: '상태 배지' })

    for (const label of ['아슬아슬', '밀림', '쌓이는 중', '밀려 있음', '먼저 무너짐', '무너짐', '따라 무너짐']) {
      expect(within(badges).getByText(label)).toBeInTheDocument()
    }
  })

  it('SPEC-002 AC-22·23 올리면 뜨는 정보를 종류 일곱 개 모두 계산 결과의 값 목록으로 보이고, 따라 무너진 것에는 원인이 있다', () => {
    render(<Catalog />)
    const tips = within(screen.getByRole('region', { name: '올리면 뜨는 정보' })).getAllByRole('tooltip')

    // 한 줄("종류 · 제품 · 설정")이 종류마다 하나 이상
    for (const kind of ['발생원', '로드 밸런서', '컴퓨트', '큐', '캐시', 'DB', '외부 API']) {
      expect(tips.some((tip) => within(tip).queryByText(new RegExp(`^${kind} · `)) !== null)).toBe(true)
    }
    const apiServer = tips.find((tip) => within(tip).queryByText('API 서버') !== null)
    expect(apiServer).toBeDefined()
    if (apiServer) {
      expect(within(apiServer).getByText('따라 무너짐')).toBeInTheDocument()
      expect(within(apiServer).getAllByRole('term').at(-1)).toHaveTextContent('원인')
      expect(within(apiServer).getAllByRole('definition').at(-1)).toHaveTextContent('DB')
    }
  })

  it('SPEC-002 위 줄 요약(먼저 무너진 곳 없음·있음)과 조작 줄(트래픽, 멈춤/이어 가기, 처음부터, 빠르기)을 보인다', () => {
    render(<Catalog />)
    const section = screen.getByRole('region', { name: '위 줄과 조작 줄' })

    expect(within(section).getAllByRole('status').map((status) => status.textContent)).toEqual(['먼저 무너진 곳 없음', '먼저 무너진 곳 DB'])
    expect(within(section).getAllByRole('slider')).toHaveLength(2)
    expect(within(section).getByRole('button', { name: '멈춤' })).toBeInTheDocument()
    expect(within(section).getByRole('button', { name: '이어 가기' })).toBeInTheDocument()
    expect(within(section).getAllByRole('button', { name: '처음부터' })).toHaveLength(2)
    expect(within(section).getAllByRole('radio', { checked: true }).map((radio) => radio.closest('label')?.textContent)).toEqual(['1배', '16배'])
  })

  it('연결 선 견본을 방식마다(호출은 실선, 넣기·꺼내기는 점선) 화살촉과 함께 보인다', () => {
    render(<Catalog />)
    const lines = screen.getByRole('region', { name: '연결 선' })

    for (const caption of ['호출', '넣기·꺼내기']) {
      expect(within(lines).getByText(caption)).toBeInTheDocument()
    }
    // 선은 역할·글자가 없는 그림이라 식별자로 찾는다(PLAYBOOK "요소 찾기"의 예외)
    const samples = within(lines).getAllByTestId('connection')
    expect(samples.map((line) => line.dataset.mode)).toEqual(['call', 'enqueue'])
    for (const line of samples) expect(line).toHaveAttribute('marker-end', 'url(#connection-arrow)')
  })

  it('SPEC-002 AC-11 흐르는 점 견본: 호출은 채운 점, 넣기·꺼내기는 빈 고리, 무너진 요소로 가는 점은 빨갛고 크다', () => {
    render(<Catalog />)
    const dots = screen.getByRole('region', { name: '흐르는 점' })

    for (const caption of ['호출', '넣기·꺼내기', '무너진 요소로 가는 호출', '무너진 요소로 가는 넣기·꺼내기']) {
      expect(within(dots).getByText(caption)).toBeInTheDocument()
    }
    // 점은 역할·글자가 없는 장식이라 무리의 모양 속성을 읽는다(PLAYBOOK "요소 찾기"의 예외)
    const samples = [...dots.querySelectorAll('.connection-dots')]
    expect(samples.map((group) => [group.getAttribute('data-shape'), group.getAttribute('data-hot')])).toEqual([
      ['fill', 'false'],
      ['ring', 'false'],
      ['fill', 'true'],
      ['ring', 'true'],
    ])
    for (const group of samples) expect(group.querySelectorAll('circle').length).toBeGreaterThan(0)
  })
})
