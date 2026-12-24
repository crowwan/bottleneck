import { expect, test, type Locator, type Page } from '@playwright/test'
import { blockNamed, blocksOf, boxOf, canvasOf, cardBodyOf, clusterHeadOf, opened, openFromMenu, openGraph } from './docPage'

// SPEC-010 클러스터를 골랐을 때(#231) 가운데 실제 배치가 있어야 확인되는 것: 칸이 붙는 자리, 패널과 칸의 머리가 넓은 글꼴에서도 넘치지 않는지,
// 폭 760. 노드의 크기가 더해진 두 패널의 스크롤과 넘침(SPEC-012 #270), 값의 한 줄까지(SPEC-013 #279). 글자·고르기·되돌리기는 src/AppCluster.test.tsx, 폭 390 은 e2e/cluster.spec.ts, 키보드는 e2e/keyboard.spec.ts

function panelOf(page: Page): Locator {
  return page.getByRole('region', { name: '고른 것' })
}

function stripOf(page: Page): Locator {
  return page.getByRole('region', { name: '그래프' })
}

// 칸은 그림 하나라 안의 상자·칸에는 역할이 없다. data 속성으로 찾는다("요소 찾기"의 예외)
function cellOf(page: Page): Locator {
  return stripOf(page).getByRole('img', { name: /^EKS 클러스터\. / })
}

// 옆으로 넘친 폭과, 안쪽 여백을 넘어선 글자·단추의 수
function overflowOf(area: Locator): Promise<{ hidden: number; outside: number }> {
  return area.evaluate((element) => {
    const { paddingLeft, paddingRight } = getComputedStyle(element)
    const box = element.getBoundingClientRect()
    const [left, right] = [box.left + Number.parseFloat(paddingLeft), box.right - Number.parseFloat(paddingRight)]
    const outside = [...element.querySelectorAll('button, p, h2, span, b, input, select')].filter((part) => {
      const { left: from, right: to } = part.getBoundingClientRect()
      return from < left - 0.5 || to > right + 0.5
    }).length
    return { hidden: element.scrollWidth - element.clientWidth, outside }
  })
}

// Deployment 가 둘인 예시. 시험이 시작된 1분 동안은 아무것도 오지 않아 칸의 모습이 바뀌지 않는다
async function openTwo(page: Page): Promise<void> {
  await page.goto('/')
  await opened(page)
  await openFromMenu(page, '쉬다가 깨어나는 워커')
  await expect(blockNamed(page, '워커')).toBeVisible()
  await expect.poll(() => blocksOf(page).count()).toBe(5)
  await openGraph(page)
}

test.describe('SPEC-010 클러스터를 골랐을 때', () => {
  test('AC-24 AC-35 "클러스터 설정"을 누르면 클러스터가 골라져 그래프 옆의 칸이 전체의 것이 되고, 띠의 높이와 캔버스의 자리는 그대로다', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await openTwo(page)
    await blockNamed(page, 'API 서버').click()
    await expect(cellOf(page).locator('[data-box] [data-other]')).toHaveCount(0) // 워커의 파드는 아직 없다
    await expect(cellOf(page).getByText('API 서버')).toBeVisible()
    const [strip, block] = [await boxOf(stripOf(page)), await boxOf(blockNamed(page, 'API 서버'))]

    await panelOf(page).getByRole('button', { name: '클러스터 설정' }).click()

    await expect(clusterHeadOf(page)).toHaveAccessibleName(/, 고름$/)
    await expect(cellOf(page).getByText('EKS 클러스터')).toBeVisible()
    await expect(cellOf(page).getByText('파드 8 · 노드 3')).toBeVisible()
    await expect(panelOf(page).getByText('Deployment 2개 · 파드 8')).toBeVisible()
    expect(await boxOf(stripOf(page))).toEqual(strip)
    expect(await boxOf(blockNamed(page, 'API 서버'))).toEqual(block)
  })

  test('AC-34 AC-35 글자가 넓게 그려져도 패널의 줄과 단추, 칸의 머리가 옆으로 넘치지 않는다', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await openTwo(page)
    // 글꼴은 기기마다 다르니 글자 사이를 벌려 넓은 글꼴을 흉내 낸다
    await page.addStyleTag({ content: '.card, .cluster-head { letter-spacing: 2px; }' })

    await blockNamed(page, 'API 서버').click()
    await expect(panelOf(page).getByRole('button', { name: '클러스터 설정' })).toBeVisible()
    for (const area of [panelOf(page), cardBodyOf(page)]) expect(await overflowOf(area)).toEqual({ hidden: 0, outside: 0 })

    await panelOf(page).getByRole('button', { name: '클러스터 설정' }).click()
    await expect(panelOf(page).getByRole('heading', { name: 'EKS 클러스터' })).toBeVisible()
    for (const area of [panelOf(page), cardBodyOf(page)]) expect(await overflowOf(area)).toEqual({ hidden: 0, outside: 0 })
    expect(await overflowOf(cellOf(page).locator('.cluster-head'))).toEqual({ hidden: 0, outside: 0 })
  })

  test('AC-24 폭 760 에서 클러스터를 고르면 칸이 그래프 아래에 있고 가로로 넘치지 않는다', async ({ page }) => {
    await page.setViewportSize({ width: 760, height: 844 })
    await openTwo(page)
    await clusterHeadOf(page).click()

    const graph = await boxOf(stripOf(page).getByRole('img', { name: '시간에 따른 트래픽과 응답 시간' }))
    const cell = await boxOf(cellOf(page))
    expect(cell.y).toBeGreaterThanOrEqual(graph.y + graph.height)
    expect(cell.width).toBeCloseTo(graph.width, 0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(760)
    await expect(canvasOf(page)).toBeInViewport()
  })
})

test.describe('SPEC-012 노드의 크기가 있는 두 패널', () => {
  // 숫자 칸의 왼쪽 끝. 레이블이 칸을 밀면 줄마다 어긋난다
  function numberEdgesOf(page: Page): Promise<number[]> {
    return panelOf(page)
      .getByRole('textbox')
      .evaluateAll((fields) => [...new Set(fields.filter((field) => field.getAttribute('inputmode') === 'decimal').map((field) => Math.round(field.getBoundingClientRect().left)))])
  }

  // 화면은 그대로이고 패널만 스크롤되며, 끝까지 내리면 마지막 단추가 다 보인다. 가로로는 넘치지 않는다
  async function expectScrollsInside(page: Page, last: string): Promise<void> {
    for (const area of [panelOf(page), cardBodyOf(page)]) expect(await overflowOf(area)).toEqual({ hidden: 0, outside: 0 })
    expect(await numberEdgesOf(page)).toHaveLength(1)
    expect(await cardBodyOf(page).evaluate((body) => body.scrollHeight - body.clientHeight)).toBeGreaterThan(0)
    expect(await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight])).toEqual([1280, 720])
    await cardBodyOf(page).hover()
    await page.mouse.wheel(0, 5000)
    await expect(panelOf(page).getByRole('button', { name: last, exact: true })).toBeInViewport({ ratio: 1 })
  }

  // 글꼴이 넓은 기기를 흉내 내 글자 사이를 벌려도 같다
  for (const spacing of ['normal', '2px']) {
    test(`AC-16 1280×720 에서 Deployment 패널과 클러스터 패널이 패널 안에서 스크롤되고 가로로 넘치지 않는다 (글자 사이 ${spacing})`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 720 })
      await openTwo(page)
      await page.addStyleTag({ content: `.card { letter-spacing: ${spacing}; }` })

      await blockNamed(page, 'API 서버').click()
      await expect(panelOf(page).getByText('m7g.large 하나에 4개 — CPU 가 먼저 찬다')).toBeVisible()
      await expect(panelOf(page).getByText('클러스터 시간당 $0.10 + 노드 — 노드의 값은 클러스터에서 정합니다')).toBeVisible()
      await expectScrollsInside(page, '지우기')

      // 가장 긴 인스턴스 종류를 골라도 같다. 여기서 방식 칸도 펼쳐져 있다
      await panelOf(page).getByRole('button', { name: '클러스터 설정' }).click()
      await panelOf(page).getByRole('combobox', { name: '인스턴스 종류' }).selectOption('m7g.2xlarge')
      await expect(panelOf(page).getByText('노드 하나에 시간당 $0.40')).toBeVisible()
      await expect(panelOf(page).getByText('줄 수 있는 양 CPU 7,910m · 메모리 31,775Mi · 파드 58개까지')).toBeVisible()
      await expectScrollsInside(page, '알아보기')

      // 가장 긴 문장(놓이지 않는 까닭)
      await blockNamed(page, 'API 서버').click()
      const cpu = panelOf(page).getByRole('textbox', { name: 'requests.cpu' })
      await cpu.fill('8000')
      await cpu.press('Enter')
      await expect(panelOf(page).getByText('m7g.2xlarge 에는 놓이지 않는다 — CPU 요청이 줄 수 있는 양(7,910m)보다 크다')).toBeVisible()
      await expectScrollsInside(page, '지우기')
    })
  }
})
