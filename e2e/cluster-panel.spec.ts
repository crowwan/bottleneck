import { expect, test, type Locator, type Page } from '@playwright/test'
import { blockNamed, blocksOf, boxOf, canvasOf, clusterHeadOf, opened, openFromMenu } from './docPage'

// SPEC-010 클러스터를 골랐을 때(#231) 가운데 실제 배치가 있어야 확인되는 것: 칸이 붙는 자리, 패널과 칸의 머리가 넓은 글꼴에서도 넘치지 않는지,
// 폭 760. 글자·고르기·되돌리기는 src/AppCluster.test.tsx, 폭 390 은 e2e/cluster.spec.ts, 키보드는 e2e/keyboard.spec.ts

function panelOf(page: Page): Locator {
  return page.getByRole('complementary', { name: '설정' })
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
    // 줄 일곱이 펼쳐져 있어도 스크롤 없이 다 보인다
    expect(await panelOf(page).evaluate((panel) => panel.scrollHeight - panel.clientHeight)).toBe(0)
  })

  test('AC-34 AC-35 글자가 넓게 그려져도 패널의 줄과 단추, 칸의 머리가 옆으로 넘치지 않는다', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await openTwo(page)
    // 글꼴은 기기마다 다르니 글자 사이를 벌려 넓은 글꼴을 흉내 낸다
    await page.addStyleTag({ content: '.settings-panel, .cluster-head { letter-spacing: 2px; }' })

    await blockNamed(page, 'API 서버').click()
    await expect(panelOf(page).getByRole('button', { name: '클러스터 설정' })).toBeVisible()
    expect(await overflowOf(panelOf(page))).toEqual({ hidden: 0, outside: 0 })

    await panelOf(page).getByRole('button', { name: '클러스터 설정' }).click()
    await expect(panelOf(page).getByRole('heading', { name: 'EKS 클러스터' })).toBeVisible()
    expect(await overflowOf(panelOf(page))).toEqual({ hidden: 0, outside: 0 })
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
