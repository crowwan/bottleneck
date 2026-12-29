import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { exampleById } from '../sim/examples'
import { Catalog } from './Catalog'

describe('디자인 카탈로그', () => {
  it('토큰, 종류 그림, 요소 블록, 배지, 올리면 뜨는 정보, 연결 선을 묶음마다 보인다', () => {
    render(<Catalog />)

    expect(screen.getByRole('heading', { level: 1, name: '디자인 카탈로그' })).toBeInTheDocument()
    // 묶음 제목만 센다. 카드 견본 안의 연결 제목과 창 견본(dialog)의 제목은 앱에서처럼 h2 다
    const titles = screen.getAllByRole('heading', { level: 2 }).filter((heading) => heading.closest('.card, dialog') === null)
    expect(titles.map((heading) => heading.textContent)).toEqual([
      '색',
      '글자',
      '종류 그림',
      '요소 블록',
      '계산 결과로 채운 블록',
      '상태 배지',
      '올리면 뜨는 정보',
      '위 줄과 조작 줄',
      '연결 선',
      'Route 53',
      '길의 굵기',
      'Service 이름표',
      '흐르는 점',
      '놓기 줄',
      '설정 패널',
      '배포',
      '고른 상태',
      '잇기',
      '＋와 종류 판',
      '빈 캔버스',
      '이름 단추',
      '이름 메뉴',
      '예시 작은 그림',
      '알림 한 줄',
      '모양·길이 고르는 칸',
      '그래프 판',
      '작은 그래프',
      '요소 그래프',
      '그래프 띠',
      '리전 장애',
      '그래프의 장애',
      '클러스터 칸',
      '그래프 띠의 클러스터 칸',
      '그래프의 노드가 뜬 시각',
      '버전 단추',
      '글 묶음',
      '제목 있는 창',
      '접는 묶음',
      '쉬는 중',
      '앞 시험의 선',
      '못 따라간 동안의 길이',
      '패널의 알아보기',
      '종류 단추의 숫자와 ? 단추',
      '여럿을 고른 패널',
      '단축키 목록',
      '고르는 네모',
      '클러스터 틀',
      '구성도 틀',
      '리전의 복제와 카드',
      '알아보기 창',
      '캔버스 단추',
      '설정 패널의 노드의 크기',
      '비용 단추',
      '비용 단추가 있는 위 줄',
      '비용 내역',
      '패널의 값 한 줄',
      '뜬 화면 틀',
      '카드',
      '클러스터 안',
      'Events',
      '그래프의 표식',
    ])
  })

  it('SPEC-023 Events 의 줄을 접힌 것 · Normal · 묶인 것 · Warning · 되풀이한 것 · 서른을 넘는 것 · 없는 것으로 보인다', () => {
    render(<Catalog />)
    const section = within(screen.getByRole('region', { name: 'Events' }))
    expect(section.getAllByRole('list').map((list) => within(list).getAllByRole('listitem').length)).toEqual([3, 2, 2, 1, 30])
    for (const text of ['×2', '×4', '3:35 (x13 over 2m5s)', 'No events', 'Warning 2', '없음']) expect(section.getAllByText(text).length).toBeGreaterThan(0)
  })

  it('SPEC-023 그래프의 표식을 클러스터가 하나인 것과 두 줄인 것으로 보인다', () => {
    render(<Catalog />)
    const layers = within(screen.getByRole('region', { name: '그래프의 표식' })).getAllByRole('group', { name: 'Events 의 시각' })
    const names = layers.map((layer) => within(layer).getAllByRole('button').map((mark) => mark.getAttribute('aria-label')?.split(' — ')[0]))
    expect(names).toEqual([['1:15', '1:20', '1:30', '2:00'], ['서울 1:15', '버지니아 1:15', '서울 1:20', '서울 1:30', '버지니아 2:00']])
  })

  it('SPEC-017 클러스터 안의 그림을 작은 것 · 상태마다 · 예시의 꼴 · 노드 서른과 파드 삼백 · 그리는 끝을 넘는 것으로 보인다', () => {
    render(<Catalog />)
    const pictures = within(screen.getByRole('region', { name: '클러스터 안' })).getAllByRole('img', { name: /^EKS 클러스터/ })
    const counts = pictures.map((picture) => [picture.querySelectorAll('.inside-plate').length, picture.querySelectorAll('.inside-pod').length])
    expect(counts[0]).toEqual([3, 9])
    expect(counts.at(-2)).toEqual([30, 300])
    expect(counts.at(-1)).toEqual([30, 140]) // 파드 16 + 29 × 4, Pending 8
    for (const text of ['+4', '+4 노드']) expect(within(pictures[pictures.length - 1]).getAllByText(text).length).toBeGreaterThan(0)
    const section = screen.getByRole('region', { name: '클러스터 안' })
    for (const text of ['노드를 기다림', '노드 최대', '노드보다 큰 파드', '노드가 없습니다', '뜨는 중']) expect(within(section).getAllByText(text).length).toBeGreaterThan(0)
    for (const name of ['sharedNodes', 'autoscaleApi', 'apiDb', 'idleWorker', 'memoryWorker'] as const) {
      expect(within(section).getAllByText((caption) => caption.includes(exampleById(name).name)).length).toBeGreaterThan(0)
    }
  })

  it('SPEC-017 AC-13 단추를 누르면 뜨는 중이던 노드 둘이 뜨고 떠 있던 여섯이 그 위에 놓인다', () => {
    render(<Catalog />)
    const button = screen.getByRole('button', { name: '노드가 뜸 → 파드가 놓임' })
    const section = screen.getByRole('region', { name: '클러스터 안' })
    fireEvent.click(button)
    expect(section.querySelectorAll('[data-rising]')).toHaveLength(2)
    expect(section.querySelectorAll('[data-landing]')).toHaveLength(6)
    fireEvent.click(button)
    expect(section.querySelectorAll('[data-rising], [data-landing]')).toHaveLength(0)
  })

  it('SPEC-013 비용 단추가 있는 위 줄을 폭 1280 · 760 · 390 에서 보통 · 긴 값 · 넓은 글꼴로 보인다', () => {
    render(<Catalog />)
    const section = screen.getByRole('region', { name: '비용 단추가 있는 위 줄' })
    const buttons = within(section).getAllByRole('button', { name: /^비용 시간당/ })

    expect(buttons.map((button) => button.textContent)).toEqual([
      ...['$0.50/시간▾', '$12,345/시간▾', '$12,345/시간▾'],
      ...['$0.50/시간▾', '$12,345/시간▾', '$12,345/시간▾'],
      ...['$0.50/시간▾', '$12,345/시간▾', '$12,345/시간▾'],
      '$3.33/시간▾',
    ])
    expect(within(section).getByRole('group', { name: '비용 내역' })).toBeInTheDocument()
  })

  it('SPEC-013 비용 내역을 제품마다의 줄 · 요소 30개 · 빈 것, 리전마다의 묶음(SPEC-018)으로 보인다', () => {
    render(<Catalog />)
    const samples = within(screen.getByRole('region', { name: '비용 내역' })).getAllByRole('group', { name: '비용 내역' })

    expect(samples.map((sample) => within(sample).queryAllByRole('listitem').length)).toEqual([6, 30, 0, 8])
    expect(within(samples[3]).getAllByRole('list').map((list) => list.getAttribute('aria-label'))).toEqual(['요소마다의 비용', '서울 요소마다의 비용', '버지니아 요소마다의 비용'])
  })

  it('SPEC-004 이름 단추를 위 줄 안에서 평소·펼침·긴 이름으로 보인다', () => {
    render(<Catalog />)
    const section = screen.getByRole('region', { name: '이름 단추' })
    const buttons = within(section).getAllByRole('button')

    expect(buttons.map((button) => button.getAttribute('aria-expanded'))).toEqual(['false', 'true', 'false'])
    expect(buttons[2].textContent?.length).toBeGreaterThan(30)
  })

  it('SPEC-004 이름 메뉴를 저절로 저장 중(방금 것·지금 열린 예시)과 저장하지 못함으로 보인다', () => {
    render(<Catalog />)
    const [saved, failing] = within(screen.getByRole('region', { name: '이름 메뉴' })).getAllByRole('group', { name: '이름 메뉴' })

    expect(within(saved).getByText('이 브라우저에 저절로 저장됩니다')).toBeInTheDocument()
    expect(within(saved).getByRole('button', { name: '방금 것 되살리기' })).toBeInTheDocument()
    expect(within(saved).getByRole('button', { name: '큐로 나눈 비동기 작업' })).toHaveAttribute('aria-current', 'true')
    for (const name of ['API 서버 + DB', '캐시를 둔 API', '빈 캔버스', '파일로 내보내기', '파일 불러오기']) {
      expect(within(saved).getByRole('button', { name })).not.toHaveAttribute('aria-current')
    }
    expect(within(failing).getByText('저장하지 못하고 있습니다')).toBeInTheDocument()
    expect(within(failing).queryByRole('button', { name: '방금 것 되살리기' })).not.toBeInTheDocument()
  })

  it('SPEC-004·SPEC-007 알림 한 줄을 닫기 없는 것, 있는 것, 단추와 닫기가 있는 것으로 보인다', () => {
    render(<Catalog />)
    const section = screen.getByRole('region', { name: '알림 한 줄' })

    expect(within(section).getAllByRole('status').map((status) => status.textContent)).toEqual([
      'API 서버 + DB 열림 · 방금 것은 메뉴에 남았습니다',
      '파일을 열지 못했습니다 — 더 새 판에서 만든 파일입니다',
      'v0.2 에 새 기능이 있습니다',
    ])
    expect(within(section).getAllByRole('button', { name: '알림 닫기' })).toHaveLength(2)
    expect(within(section).getByRole('button', { name: '보기' })).toBeInTheDocument()
  })

  it('SPEC-005 모양 다섯과 시험 길이를 고르는 칸으로 보인다', () => {
    render(<Catalog />)
    const selects = within(screen.getByRole('region', { name: '모양·길이 고르는 칸' })).getAllByRole('combobox')

    expect(selects.map((select) => within(select).getByRole('option', { selected: true }).textContent)).toEqual(['일정', '서서히', '갑자기', '계단', '몰아서', '5분'])
  })

  it('SPEC-014 그래프 판을 일곱 가지, 작은 그래프를 네 가지, 요소 그래프를 다섯 가지 상태로, 좁은 화면의 띠를 펼침과 접힘으로 보인다', () => {
    render(<Catalog />)
    const [sheets, minis, elements, strips] = ['그래프 판', '작은 그래프', '요소 그래프', '그래프 띠'].map((name) => within(screen.getByRole('heading', { level: 2, name }).closest('section') ?? document.body))

    expect(sheets.getAllByRole('img', { name: '시간에 따른 트래픽과 응답 시간' })).toHaveLength(7)
    expect(minis.getAllByRole('button', { name: '그래프', expanded: false })).toHaveLength(4)
    expect(elements.getAllByRole('img').map((graph) => graph.getAttribute('aria-label'))).toEqual([
      '시간에 따른 들어오는 양과 처리 한도',
      '시간에 따라 쌓인 것',
      ...Array<string>(3).fill('시간에 따른 들어오는 양과 처리 한도'),
    ])
    for (const graphs of [sheets, elements]) expect(graphs.queryByRole('list', { name: '범례' })).not.toBeInTheDocument()
    expect(strips.getAllByRole('button', { name: '그래프' }).map((button) => button.getAttribute('aria-expanded'))).toEqual(['true', 'false'])
    expect(strips.getAllByRole('img')).toHaveLength(1)
  })

  it('SPEC-020 리전 장애를 틀과 블록(평소 · 고름), 길의 네 모습, 카드의 세 모습, 클러스터 안의 경로로 보인다', () => {
    render(<Catalog />)
    const section = within(screen.getByRole('region', { name: '리전 장애' }))

    expect(section.getAllByRole('button', { name: /^리전 ap-northeast-2 · 서울 · 장애(, 고름)?$/ })).toHaveLength(2)
    expect(section.getAllByRole('group', { name: /^API 서버, 리전 장애, 사용률 없음/ })).toHaveLength(2)
    expect(section.getAllByTestId('connection').map((line) => line.getAttribute('data-outage'))).toEqual([null, 'failing', 'failing', 'cut'])
    expect(section.getAllByRole('switch', { name: '장애' }).map((toggle) => toggle.matches(':checked'))).toEqual([false, true, true])
    expect(section.getByText('서울 · EKS 클러스터 · 장애')).toBeInTheDocument()
  })

  it('SPEC-024 묶음 "배포"를 끈 것과, 켜서 진행 중인 것으로 보인다', () => {
    render(<Catalog />)
    const section = within(screen.getByRole('region', { name: '배포' }))

    expect(section.getAllByRole('switch', { name: '배포' }).map((toggle) => toggle instanceof HTMLInputElement && toggle.checked)).toEqual([false, true])
    expect(section.getByRole('button', { name: '지금 배포' })).not.toHaveAttribute('aria-disabled')
    expect(section.getByRole('button', { name: '배포 중' })).toHaveAttribute('aria-disabled', 'true')
    expect(section.getByText('아직 배포하지 않았습니다')).toBeInTheDocument()
    expect(section.getByText('새 버전 4/16 · Ready 16/16')).toBeInTheDocument()
    expect(section.getAllByRole('group', { name: /^API 서버, 배포 중/ })).toHaveLength(2)
    expect(section.getAllByRole('img').map((graph) => within(graph).queryAllByText('배포').length)).toEqual([0, 1, 1])
  })

  it('SPEC-020 그래프의 장애를 끝까지 · 돌아옴 · 넷 다 · 짧은 것 · 돌리기 전 · 낮은 트래픽과 좁은 띠로 보인다', () => {
    render(<Catalog />)
    const section = within(screen.getByRole('region', { name: '그래프의 장애' }))

    expect(section.getAllByRole('img').map((graph) => within(graph).getAllByText('장애').length)).toEqual(Array<number>(8).fill(1))
    // 짧은 장애와 돌리기 전에는 세로선이 없다
    expect(section.getAllByRole('group', { name: '장애의 시각' }).map((marks) => within(marks).getAllByRole('button').length)).toEqual([2, 3, 4, 2, 2, 4])
  })

  it('SPEC-006 SPEC-010 SPEC-012 클러스터 칸을 노드 하나 · 섞인 파드 · 노드 12 · 노드보다 큰 파드로, 띠의 아래 · 좁은 폭 · 넓은 글꼴로 보인다', () => {
    render(<Catalog />)
    const cells = within(screen.getByRole('region', { name: '클러스터 칸' })).getAllByRole('img', { name: /클러스터/ })
    const strips = within(screen.getByRole('region', { name: '그래프 띠의 클러스터 칸' }))

    expect(cells.map((cell) => cell.querySelectorAll('[data-node]').length)).toEqual([1, 2, 4, 4, 2, 2, 3, 3, 2, 1, 1, 3, 12, 12, 2])
    for (const cell of cells) expect(cell.querySelectorAll('[data-zone]')).toHaveLength(3)
    for (const cap of ['파드 최대', '노드 최대', '노드보다 큰 파드']) expect(cells.some((cell) => cell.textContent?.includes(cap))).toBe(true)
    expect(cells.some((cell) => cell.textContent?.includes('+1,192'))).toBe(true)
    expect(cells.some((cell) => cell.querySelector('[data-box="waiting"] [data-other]'))).toBe(true)
    expect(strips.getAllByRole('img', { name: /클러스터/ })).toHaveLength(5)
    expect(strips.getAllByRole('img', { name: '시간에 따른 트래픽과 응답 시간' })).toHaveLength(5)
  })

  it('SPEC-022 AC-11 클러스터 칸과 안쪽 그림에 파드의 다섯 상태가 고른 것과 옅은 것으로 있다', () => {
    render(<Catalog />)
    // 칸과 상자에는 역할이 없다(그림 하나)
    const statesIn = (name: string, selector: string) => new Set([...screen.getByRole('region', { name }).querySelectorAll<HTMLElement>(selector)].map(({ dataset }) => `${dataset.pod}${dataset.other === undefined ? '' : ' 옅음'}`))
    const states = ['running', 'notReady', 'starting', 'waiting', 'terminating']
    for (const drawn of [statesIn('클러스터 칸', '[data-box] .pod'), statesIn('클러스터 안', '.inside-pod')]) expect(drawn).toEqual(new Set(states.flatMap((state) => [state, `${state} 옅음`])))
  })

  it('SPEC-006 그래프의 노드가 뜬 시각을 세 경우로, 설정 패널의 "노드 확장" 묶음을 펼치면 그 줄을 클러스터 견본에 보인다', () => {
    render(<Catalog />)
    const nodeUps = within(screen.getByRole('region', { name: '그래프의 노드가 뜬 시각' }))
    const groups = within(screen.getByRole('region', { name: '설정 패널' })).getAllByRole('group', { name: '노드 확장' })

    expect(nodeUps.getAllByRole('img')).toHaveLength(3)
    expect(nodeUps.getAllByText(/^노드 \d+$/).map((label) => label.textContent)).toEqual(['노드 2', '노드 2', '노드 4', '노드 100'])
    expect(groups).toHaveLength(2) // 바깥과 클러스터 안(SPEC-017)에서 클러스터를 고른 카드
    fireEvent.click(within(groups[0]).getByRole('button', { name: '노드 확장' }))
    for (const name of ['노드 최소', '노드 최대', '부르기까지', '노드가 뜨는 시간', '빈 노드를 지우기까지']) expect(within(groups[0]).getByRole('textbox', { name })).toBeInTheDocument()
  })

  it('색 견본마다 토큰 이름이 붙는다', () => {
    render(<Catalog />)
    const colors = screen.getByRole('region', { name: '색' })

    expect(within(colors).getByText('--color-ring')).toBeInTheDocument()
    expect(within(colors).getByText('--color-down-soft')).toBeInTheDocument()
  })

  it('종류 그림 여덟 개에 종류 이름이 붙는다', () => {
    render(<Catalog />)
    const kinds = screen.getByRole('region', { name: '종류 그림' })

    for (const label of ['발생원', '로드 밸런서', '컴퓨트', '큐', '캐시', 'DB', '외부 API', '나누는 곳']) {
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

  it('배지 글자 아홉(쉬는 중, 아슬아슬, 밀림, 쌓이는 중·밀려 있음, 먼저 무너짐·무너짐·늘리는 중, 따라 무너짐)를 보인다', () => {
    render(<Catalog />)
    const badges = screen.getByRole('region', { name: '상태 배지' })

    for (const label of ['쉬는 중', '아슬아슬', '밀림', '쌓이는 중', '밀려 있음', '먼저 무너짐', '무너짐', '늘리는 중', '따라 무너짐']) {
      expect(within(badges).getByText(label)).toBeInTheDocument()
    }
  })

  it('SPEC-002 AC-22·23 올리면 뜨는 정보를 종류 여덟 개 모두 계산 결과의 값 목록으로 보이고, 따라 무너진 것에는 원인이 있다', () => {
    render(<Catalog />)
    const tips = within(screen.getByRole('region', { name: '올리면 뜨는 정보' })).getAllByRole('tooltip')

    // 한 줄("종류 · 제품 · 설정")이 종류마다 하나 이상
    for (const kind of ['발생원', '로드 밸런서', '컴퓨트', '큐', '캐시', 'DB', '외부 API', '나누는 곳']) {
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

  it('SPEC-002 위 줄 요약(먼저 무너진 곳 없음·있음·리전 장애 중)과 조작 줄(트래픽, 멈춤/이어 가기, 처음부터, 빠르기)을 보인다', () => {
    render(<Catalog />)
    const section = screen.getByRole('region', { name: '위 줄과 조작 줄' })

    expect(within(section).getAllByRole('status').map((status) => status.textContent)).toEqual(['먼저 무너진 곳 없음', '먼저 무너진 곳 DB', '리전 장애 서울'])
    expect(within(section).getAllByRole('slider')).toHaveLength(3)
    expect(within(section).getAllByRole('combobox', { name: '시험 길이' })).toHaveLength(3)
    expect(within(section).getByRole('combobox', { name: '끝난 견본 모양' })).toHaveDisplayValue('갑자기')
    expect(within(section).getByRole('button', { name: '멈춤' })).toBeInTheDocument()
    expect(within(section).getByRole('button', { name: '이어 가기' })).toBeInTheDocument()
    expect(within(section).getByRole('button', { name: '끝 값으로 이어 가기' })).toBeInTheDocument()
    expect(within(section).getAllByRole('button', { name: '처음부터' })).toHaveLength(3)
    expect(within(section).getAllByRole('radio', { checked: true }).map((radio) => radio.closest('label')?.textContent)).toEqual(['1배', '16배', '16배'])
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

  it('SPEC-015 AC-1 길의 견본: 초당 0 · 10 · 100 · 500 · 2,000 · 10,000 의 굵기를 호출 · 넣기·꺼내기 · 고른 길로 보인다', () => {
    render(<Catalog />)
    const roads = screen.getByRole('region', { name: '길의 굵기' })

    for (const name of ['호출', '넣기·꺼내기', '무너진 요소로 가는 호출', '호출 · 고름', '넣기·꺼내기 · 고름', '호출 · 끼울 수 있음']) {
      const row = within(roads).getByRole('group', { name })
      // 굵기는 글자가 없는 그림이라 감싸는 무리의 변수로 읽는다(PLAYBOOK "요소 찾기"의 예외)
      const widths = [...row.querySelectorAll<SVGGElement>('.connection-road')].map((road) => road.style.getPropertyValue('--road-w'))
      expect(widths).toEqual(['', '2.9px', '5px', '8.7px', '15.4px', '16px'])
    }
    expect(within(roads).getByRole('status')).toHaveTextContent('놓으면 API 서버와 DB 사이에 끼워집니다')
  })

  it('SPEC-015 넘침 견본: 가는 길과 굵은 길에서 못 받는 몫 10% · 50% · 100% 의 빨간 줄', () => {
    render(<Catalog />)
    const samples = within(screen.getByRole('region', { name: '길의 굵기' })).getByRole('group', { name: '넘침' })

    const strips = [...samples.querySelectorAll<SVGPathElement>('.overflow-strip')]
    expect(strips.map(({ style }) => [style.getPropertyValue('--road-w'), style.getPropertyValue('--overflow-w')])).toEqual([
      ['5px', '0.5px'],
      ['5px', '2.5px'],
      ['5px', '5px'],
      ['15.4px', '1.5px'],
      ['15.4px', '7.7px'],
      ['15.4px', '15.4px'],
    ])
    expect(within(samples).getAllByRole('img', { name: /한도/ })).toHaveLength(6)
  })

  it('SPEC-015 바꾼 흔적 견본: 줄어듦 · 늘어남 · 흐르지 않던 길 · 없어진 연결과 막대의 눈금', () => {
    render(<Catalog />)
    const section = within(screen.getByRole('region', { name: '길의 굵기' }))
    const roads = section.getByRole('group', { name: '바꾼 흔적' })

    expect(roads.querySelectorAll('.connection-trace')).toHaveLength(4)
    expect(within(roads).getAllByRole('img', { name: / → / }).map((label) => label.getAttribute('aria-label'))).toEqual(['초당 500 → 150', '초당 150 → 500', '초당 0 → 500'])
    expect(within(section.getByRole('group', { name: '바꾼 흔적 · 막대' })).getAllByRole('img', { name: /^바꾸기 전/ })).toHaveLength(3)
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

  it('SPEC-003 놓기 줄: 평소(되돌릴 것 없음)와 끄는 중(컴퓨트, 되돌릴 것 있음), 끄는 동안의 요소 모양을 보인다', () => {
    render(<Catalog />)
    const section = screen.getByRole('region', { name: '놓기 줄' })
    const rails = within(section).getAllByRole('group', { name: '요소 놓기' })

    expect(rails).toHaveLength(2)
    for (const rail of rails) expect(within(rail).getAllByRole('button')).toHaveLength(8)
    expect(within(rails[1]).getByRole('button', { name: '컴퓨트' })).toHaveAttribute('data-dragging', 'true')
    expect(within(section).getAllByRole('button', { name: '되돌리기' }).map((button) => button.hasAttribute('disabled'))).toEqual([true, false])
    expect(within(section).getAllByRole('button', { name: '다시 하기' }).map((button) => button.hasAttribute('disabled'))).toEqual([true, true])
    expect(within(section).getByText('EKS')).toBeInTheDocument()
  })

  it('SPEC-014 설정 패널: 종류마다의 요소 · 클러스터 · 방식마다의 연결의 카드, 이름 읽기 전용, 범위 알림을 보인다', () => {
    render(<Catalog />)
    const section = within(screen.getByRole('region', { name: '설정 패널' }))
    const cards = section.getAllByRole('region', { name: '고른 것' })

    expect(section.getAllByRole('textbox', { name: '이름' }).map((field) => (field instanceof HTMLInputElement ? field.value : ''))).toEqual([
      '사용자',
      'ALB',
      'API 서버',
      '캐시',
      'DB',
      '큐',
      '작업 처리',
      '외부 AI API',
      'API 서버',
    ])
    expect(section.getAllByRole('heading').map((heading) => heading.textContent)).toEqual(['설정 패널', 'EKS 클러스터', 'ALB → API 서버', 'API 서버 → 큐', '큐 → 작업 처리', 'EKS 클러스터', '노드 1', 'ALB → API 서버'])
    // 클러스터 안에서 고르는 목록(SPEC-017)
    expect(section.getAllByRole('list', { name: 'Deployment' })).toHaveLength(1)
    // 이름이 읽기 전용이고 지우기 단추가 없는 카드
    const fixed = within(cards[cards.length - 2])
    expect(fixed.getByRole('textbox', { name: '이름' })).toHaveAttribute('readonly')
    expect(fixed.queryByRole('button', { name: '지우기' })).not.toBeInTheDocument()
    expect(section.getAllByRole('button', { name: '클러스터' })).toHaveLength(2)
    expect(section.getByRole('textbox', { name: '재시도' })).toHaveAttribute('aria-invalid', 'true')
    expect(section.getByText('0~5 사이의 정수만 받습니다')).toBeInTheDocument()
  })

  it('SPEC-003 고른 상태: 네 상태의 블록에 고른 표시가 붙고, 고른 연결 선은 방식마다 보인다', () => {
    render(<Catalog />)
    const section = screen.getByRole('region', { name: '고른 상태' })
    const blocks = within(section).getAllByRole('group', { name: /, 고름$/ })

    expect(blocks.map((block) => block.dataset.state)).toEqual(['ok', 'warn', 'down', 'follow'])
    // 선은 역할·글자가 없는 그림이라 식별자로 찾는다(PLAYBOOK "요소 찾기"의 예외)
    const lines = within(section).getAllByTestId('connection')
    expect(lines.map((line) => [line.dataset.mode, line.dataset.selected])).toEqual([
      ['call', 'true'],
      ['enqueue', 'true'],
    ])
  })

  it('SPEC-003 잇기: 붙는 자리(숨김·보임), 잇는 중의 선, 흐려진 블록과 이유 문장 셋을 보인다', () => {
    render(<Catalog />)
    const section = screen.getByRole('region', { name: '잇기' })

    // 붙는 자리·잇는 중의 선은 글자·역할이 없는 그림이라 식별자로 센다(PLAYBOOK "요소 찾기"의 예외)
    expect(within(section).getAllByTestId('connect-point').map((point) => point.dataset.shown)).toEqual([
      'false',
      'false',
      'false',
      'false',
      'true',
      'true',
      'true',
      'true',
    ])
    expect(within(section).getByTestId('connecting-line')).toBeInTheDocument()
    expect(within(section).getAllByRole('group').filter((block) => block.dataset.dimmed === 'true')).toHaveLength(1)
    expect(within(section).getAllByRole('status').map((reason) => reason.textContent)).toEqual([
      '이 종류로는 이을 수 없습니다',
      '이미 이어져 있습니다',
      '되돌아오는 길이 생깁니다',
    ])
  })

  it('SPEC-003 ＋와 종류 판: 접힌 ＋, 펼친 ＋와 이을 수 있는 종류만 담은 판, ＋가 없는 DB 를 보인다', () => {
    render(<Catalog />)
    const section = screen.getByRole('region', { name: '＋와 종류 판' })
    const pluses = within(section).getAllByRole('button', { name: '이어 놓기' })

    expect(pluses.map((plus) => plus.getAttribute('aria-expanded'))).toEqual(['false', 'true'])
    const picker = within(section).getByRole('group', { name: '이어 놓을 종류' })
    expect(within(picker).getAllByRole('button').map((button) => button.textContent)).toEqual(['로드 밸런서', '컴퓨트', '큐', '캐시', 'DB', '외부 API'])
    expect(within(section).getByRole('group', { name: /^DB, .*고름$/ })).toBeInTheDocument()
  })

  it('SPEC-003 AC-29 빈 캔버스의 안내 한 줄을 보인다', () => {
    render(<Catalog />)

    expect(within(screen.getByRole('region', { name: '빈 캔버스' })).getByText('오른쪽 줄에서 요소를 끌어다 놓으세요')).toBeInTheDocument()
  })

  it('SPEC-007 버전 단추를 위 줄의 앱 이름 뒤에 보인다', () => {
    render(<Catalog />)
    const section = screen.getByRole('region', { name: '버전 단추' })

    expect(within(section).getByRole('button', { name: '새로운 기능, v0.2' })).toHaveTextContent(/^v0\.2$/)
  })

  it('SPEC-007 글 묶음을 "새로"와 덧붙이는 말이 있는 것·없는 것으로 보인다', () => {
    render(<Catalog />)
    const notes = within(screen.getByRole('region', { name: '글 묶음' })).getAllByRole('region')

    expect(notes.map((note) => within(note).queryByText('새로') !== null)).toEqual([true, false])
    expect(notes.map((note) => within(note).queryByText(/^v0\.2 에서 내보낸 파일은/) !== null)).toEqual([true, false])
  })

  it('SPEC-007 창을 글 묶음 하나·둘·넘침·좁은 폭으로 보인다', () => {
    render(<Catalog />)
    const dialogs = within(screen.getByRole('region', { name: '제목 있는 창' })).getAllByRole('dialog', { name: '새로운 기능' })

    expect(dialogs.map((dialog) => within(dialog).getAllByRole('heading', { level: 3 }).length)).toEqual([1, 2, 2, 2])
  })

  it('SPEC-008 접는 묶음을 둘 다 접힘 · 펼침 · 말줄임되는 요약으로 보이고, 누르면 펼쳐진다', () => {
    render(<Catalog />)
    const section = within(screen.getByRole('region', { name: '접는 묶음' }))
    const heads = section.getAllByRole('button', { name: /확장$/ })

    expect(heads.map((head) => [head.textContent, head.getAttribute('aria-expanded')])).toEqual([
      ['파드 확장▾사용률 70% · 15초마다', 'false'],
      ['노드 확장▾Karpenter · 뜨는 데 60초', 'false'],
      ['파드 확장▾', 'true'],
      ['노드 확장▾Cluster Autoscaler · 뜨는 데 180초', 'false'],
      ['파드 확장▾파드 하나에 10,000건 · 3,600초마다', 'false'],
      ['노드 확장▾Cluster Autoscaler · 뜨는 데 3,600초', 'false'],
    ])
    fireEvent.click(heads[0])
    expect(heads[0]).toHaveAttribute('aria-expanded', 'true')
    expect(section.getAllByRole('combobox', { name: '방식' }).at(-1)).toHaveAccessibleDescription('사용률 기준의 minReplicas는 1 이상이어야 합니다')
  })

  it('SPEC-008 "쉬는 중" 블록을 평소와 고름으로 보인다', () => {
    render(<Catalog />)
    const blocks = within(screen.getByRole('region', { name: '쉬는 중' })).getAllByRole('group')

    expect(blocks.map((block) => block.getAttribute('aria-label'))).toEqual(['워커, 쉬는 중, 사용률 0%', '워커, 쉬는 중, 사용률 0%, 고름'])
  })

  it('SPEC-008 앞 시험의 선을 더 늦은 앞 시험 · 더 빠른 앞 시험 · 큐 · 긴 앞 시험으로 보이고 이름표에 "앞 시험"이 있다', () => {
    render(<Catalog />)
    const section = screen.getByRole('region', { name: '앞 시험의 선' })

    // 선은 역할·글자가 없는 그림이라 종류 표시로 찾는다(PLAYBOOK "요소 찾기"의 예외)
    expect(section.querySelectorAll('.graph-lane [data-line="previous"]')).toHaveLength(4)
    expect(within(section).getAllByText('앞 시험')).toHaveLength(4)
  })

  it('SPEC-008 못 따라간 동안의 길이를 앞 시험 있음 · 앞 시험 없음 · "없음"으로 보인다', () => {
    render(<Catalog />)
    const section = within(screen.getByRole('region', { name: '못 따라간 동안의 길이' }))

    expect(section.getAllByText(/^못 따라간 동안 (\d|없음)/).map((text) => text.textContent?.replaceAll('\u00a0', ' '))).toEqual([
      '못 따라간 동안 1분 45초 · 앞 시험 3분',
      '못 따라간 동안 1분 45초',
      '못 따라간 동안 없음',
      '못 따라간 동안 없음 · 앞 시험 3분',
    ])
  })

  it('SPEC-009 놓기 줄을 숫자 1~8 과 맨 아래 ? 단추가 있는 모양으로 보인다', () => {
    render(<Catalog />)
    const section = within(screen.getByRole('region', { name: '종류 단추의 숫자와 ? 단추' }))

    expect(section.getAllByText(/^\d$/).map((digit) => digit.textContent)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8'])
    expect(section.getByRole('button', { name: '단축키' })).toBeInTheDocument()
  })

  it('SPEC-009 여럿을 고른 패널을 두 종류와 여덟 종류로 보인다', () => {
    render(<Catalog />)
    const section = within(screen.getByRole('region', { name: '여럿을 고른 패널' }))

    expect(section.getAllByRole('heading', { level: 2, name: /^요소 \d+개$/ }).map((title) => title.textContent)).toEqual(['요소 3개', '요소 13개'])
    expect(section.getByText('컴퓨트 2 · 큐 1')).toBeInTheDocument()
    expect(section.getAllByRole('button', { name: '복제' })).toHaveLength(2)
  })

  it('SPEC-019 Route 53 의 블록과 카드를 나누는 중과 나가는 연결이 없는 것으로 보인다', () => {
    render(<Catalog />)
    const section = within(screen.getByRole('region', { name: 'Route 53' }))

    expect(section.getByRole('group', { name: 'Route 53, 괜찮음, 초당 500' })).toBeInTheDocument()
    expect(section.getByRole('group', { name: 'Route 53, 연결 없음, 초당 0' })).toBeInTheDocument()
    // 나가는 연결이 없는 것 하나와 정책 셋. 리전마다의 줄은 뒤의 셋에만 있다
    expect(section.getAllByRole('combobox', { name: '정책' })).toHaveLength(4)
    expect(section.getAllByRole('list', { name: '리전마다 가는 양' })).toHaveLength(3)
    expect(section.getAllByText('Route 53 에서 나가는 연결이 없습니다')).toHaveLength(1)
  })

  it('SPEC-009 단축키 목록을 맥 · 그 밖 · 보기 묶음만 있는 좁은 화면으로 보인다', () => {
    render(<Catalog />)
    const dialogs = within(screen.getByRole('region', { name: '단축키 목록' })).getAllByRole('dialog', { name: '단축키' })

    expect(dialogs.map((dialog) => within(dialog).getAllByRole('heading', { level: 3 }).map((title) => title.textContent))).toEqual([
      ['고치기', '보기'],
      ['고치기', '보기'],
      ['보기'],
    ])
    expect(dialogs.map((dialog) => within(dialog).queryByText(/^복제/)?.closest('li')?.textContent)).toEqual(['복제 ⌘ D', '복제 Ctrl D', undefined])
  })

  it('SPEC-009 고르는 네모를 고른 블록과 고르지 않은 블록 위에 보인다', () => {
    render(<Catalog />)
    const section = screen.getByRole('region', { name: '고르는 네모' })

    expect(within(section).getAllByRole('group').map((block) => block.getAttribute('aria-label')?.endsWith('고름'))).toEqual([true, true, false])
    // 네모는 글자·역할이 없는 그림이라 React Flow 의 클래스로 찾는다(PLAYBOOK "요소 찾기"의 예외)
    expect(section.querySelectorAll('.react-flow__selection')).toHaveLength(1)
  })

  it('SPEC-012 설정 패널의 요청량 두 칸과 한 줄 셋(놓이는 수 · 놓이지 않는 까닭 · 줄 수 있는 양)을 보인다', () => {
    render(<Catalog />)
    const section = within(screen.getByRole('region', { name: '설정 패널의 노드의 크기' }))

    expect(section.getByRole('textbox', { name: 'requests.cpu' })).toHaveValue('450')
    expect(section.getByRole('textbox', { name: 'requests.memory' })).toHaveValue('1024')
    expect(section.getByText('m7g.large 하나에 4개 — CPU 가 먼저 찬다')).toBeVisible()
    expect(section.getAllByText(/에는 놓이지 않는다/)).toHaveLength(2)
    expect(section.getByText(/^줄 수 있는 양 CPU/)).toBeVisible()
  })

  it('SPEC-014 뜬 화면 틀: 창마다 조각 넷이 있고, 고른 창에는 카드가 조작 조각보다 먼저 온다', () => {
    render(<Catalog />)
    const section = screen.getByRole('region', { name: '뜬 화면 틀' })
    for (const name of ['문서', '요약', '놓기', '조작']) expect(within(section).getAllByRole('region', { name })).toHaveLength(4)

    // 첫 창의 영역이 DOM 의 차례(= Tab 의 차례)대로
    expect(within(section).getAllByRole('region').slice(0, 5).map((region) => region.getAttribute('aria-label'))).toEqual(['문서', '요약', '놓기', '고른 것', '조작'])
  })

  it('SPEC-014 판: 여는 단추를 누르면 뜨고 다시 누르면 없어지며, 단추가 펼침과 가리키는 판을 알린다', () => {
    render(<Catalog />)
    const [controls] = within(screen.getByRole('region', { name: '뜬 화면 틀' })).getAllByRole('region', { name: '조작' })
    const button = within(controls).getByRole('button', { name: '모양 · 길이' })
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(within(controls).queryByRole('group', { name: '트래픽' })).not.toBeInTheDocument()

    fireEvent.click(button)
    expect(button).toHaveAttribute('aria-expanded', 'true')
    expect(button).toHaveAttribute('aria-controls', within(controls).getByRole('group', { name: '트래픽' }).id)

    fireEvent.click(button)
    expect(within(controls).queryByRole('group', { name: '트래픽' })).not.toBeInTheDocument()
  })
})
