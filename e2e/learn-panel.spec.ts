import { expect, test, type Locator, type Page } from '@playwright/test'
import { blockNamed, boxOf, cardBodyOf, clusterHeadOf, opened } from './docPage'

// SPEC-011 설정 패널의 알아보기(#254) 가운데 실제 브라우저가 있어야 확인되는 것: 창이 그 항목으로 뜨고 닫힌 뒤의 포커스, 새로 고침, 넘치지 않는지.
// 고른 것마다의 항목 · 접고 펴기 · 단추의 이름은 src/panel/LearnPanel.test.tsx

function panelOf(page: Page): Locator {
  return page.getByRole('region', { name: '고른 것' })
}

function groupHead(page: Page, name: string): Locator {
  return panelOf(page).getByRole('button', { name, exact: true })
}

function dialogOf(page: Page): Locator {
  return page.getByRole('dialog', { name: '알아보기' })
}

function entryTitle(page: Page): Locator {
  return dialogOf(page).getByRole('heading', { level: 3 })
}

// 창이 그 항목을 연 채 뜨고, 닫으면 포커스가 연 단추로 돌아간다
async function expectOpens(page: Page, button: Locator, entry: string): Promise<void> {
  await button.click()
  await expect(entryTitle(page)).toHaveText(entry)
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog')).toHaveCount(0)
  await expect(button).toBeFocused()
}

function overflowOf(panel: Locator): Promise<{ x: number; y: number }> {
  return panel.evaluate((element) => ({ x: element.scrollWidth - element.clientWidth, y: element.scrollHeight - element.clientHeight }))
}

// 안쪽 여백을 넘어선 글의 줄과 단추의 수. 넘친 글자는 요소의 상자에 드러나지 않을 수 있어 글자가 그려진 줄(Range)로 잰다
function outsideOf(panel: Locator): Promise<number> {
  return panel.evaluate((element) => {
    const { paddingLeft, paddingRight } = getComputedStyle(element)
    const box = element.getBoundingClientRect()
    const [left, right] = [box.left + Number.parseFloat(paddingLeft), box.right - Number.parseFloat(paddingRight)]
    const rects = [...element.querySelectorAll('dt, dd, button, select')].flatMap((part) => {
      const range = document.createRange()
      range.selectNodeContents(part)
      return [part.getBoundingClientRect(), ...(part.matches('dt, dd') ? range.getClientRects() : [])]
    })
    return rects.filter((rect) => rect.left < left - 0.5 || rect.right > right + 0.5).length
  })
}

test.describe('SPEC-011 설정 패널의 알아보기', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.goto('/')
    await opened(page)
  })

  test('AC-13 "더 보기"로 창이 그 항목을 연 채 뜨고, 닫으면 포커스가 "더 보기"로 돌아간다. 창에서 다른 항목을 봤어도 다시 누르면 그 항목이다', async ({ page }) => {
    await blockNamed(page, 'API 서버').click()
    await groupHead(page, '알아보기').click()
    const more = panelOf(page).getByRole('button', { name: 'Deployment 더 보기' })

    await more.click()
    await expect(entryTitle(page)).toHaveText('Deployment')
    await dialogOf(page).getByRole('navigation', { name: '항목' }).getByRole('button', { name: 'Pending', exact: true }).click()
    await expect(entryTitle(page)).toHaveText('Pending')
    await page.keyboard.press('Escape')
    await expect(page.locator('dialog')).toHaveCount(0)
    await expect(more).toBeFocused()

    await expectOpens(page, more, 'Deployment')
  })

  test('AC-14 방식 옆 단추로 고른 방식의 항목이 열리고, 닫으면 포커스가 그 단추로 돌아간다', async ({ page }) => {
    await blockNamed(page, 'API 서버').click()
    await groupHead(page, '파드 확장').click()
    // 진짜 체크박스는 그린 길 아래에 있어 줄(레이블)을 누른다
    await panelOf(page).getByText('자동 확장').click()
    const method = panelOf(page).getByRole('combobox', { name: '방식' })
    await expectOpens(page, panelOf(page).getByRole('button', { name: 'HPA 알아보기' }), 'HPA')
    await method.selectOption('queue')
    await expectOpens(page, panelOf(page).getByRole('button', { name: 'KEDA 알아보기' }), 'KEDA')

    await clusterHeadOf(page).click()
    await groupHead(page, '노드 확장').click()
    await expectOpens(page, panelOf(page).getByRole('button', { name: 'Karpenter 알아보기' }), 'Karpenter')
    await method.selectOption('clusterAutoscaler')
    await expectOpens(page, panelOf(page).getByRole('button', { name: 'Cluster Autoscaler 알아보기' }), 'Cluster Autoscaler')
  })

  test('AC-12 편 채 다른 요소를 골라도, 새로 고쳐도 펴져 있다', async ({ page }) => {
    await blockNamed(page, 'API 서버').click()
    await expect(groupHead(page, '알아보기')).toHaveAttribute('aria-expanded', 'false')
    await groupHead(page, '알아보기').click()

    await blockNamed(page, 'DB').click()
    await expect(panelOf(page).getByRole('button', { name: 'DB · RDS 더 보기' })).toBeAttached()

    await page.reload()
    await opened(page)
    await blockNamed(page, '캐시').click()
    await expect(groupHead(page, '알아보기')).toHaveAttribute('aria-expanded', 'true')
    await expect(panelOf(page).getByRole('button', { name: '캐시 · ElastiCache 더 보기' })).toBeAttached()
  })

  // 글꼴이 넓은 기기를 흉내 내 글자 사이를 벌려도 같다
  for (const spacing of ['normal', '0.08em']) {
    test(`AC-15 1280×720 에서 "알아보기"를 편 Deployment 패널이 패널 안에서 스크롤되고 화면을 넘지 않는다 (글자 사이 ${spacing})`, async ({ page }) => {
      await page.addStyleTag({ content: `* { letter-spacing: ${spacing} !important }` })
      await blockNamed(page, 'API 서버').click()
      await groupHead(page, '파드 확장').click()
      await panelOf(page).getByText('자동 확장').click()
      await groupHead(page, '알아보기').click()

      const more = panelOf(page).getByRole('button', { name: 'Deployment 더 보기' })
      const remove = panelOf(page).getByRole('button', { name: '지우기' })
      await expect(more).not.toBeInViewport()
      const overflow = await overflowOf(cardBodyOf(page))
      expect(overflow.x).toBe(0)
      expect(overflow.y).toBeGreaterThan(0)
      expect(await outsideOf(cardBodyOf(page))).toBe(0)
      expect(await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight])).toEqual([1280, 720])
      const panel = await boxOf(panelOf(page))
      expect(panel.y + panel.height).toBeLessThanOrEqual(720)

      await cardBodyOf(page).hover()
      await page.mouse.wheel(0, 5000)
      await expect(more).toBeInViewport({ ratio: 1 })
      await expect(remove).toBeInViewport({ ratio: 1 })
    })
  }

  test('AC-15 어느 항목의 글도 넓은 글꼴에서 패널을 가로로 넘치지 않는다', async ({ page }) => {
    await page.addStyleTag({ content: '* { letter-spacing: 0.08em !important }' })
    await blockNamed(page, 'API 서버').click()
    await groupHead(page, '알아보기').click()
    for (const [name, entry] of [['사용자', '사용자'], ['ALB', '로드 밸런서 · ALB'], ['캐시', '캐시 · ElastiCache'], ['DB', 'DB · RDS'], ['큐', '큐 · SQS'], ['작업 처리', 'Lambda'], ['외부 AI API', '외부 API']]) {
      await page.keyboard.press('Escape') // 앞에 고른 것의 카드가 왼쪽의 블록을 가린다
      await page.keyboard.press('f') // 사용자를 고르면 캔버스가 카드 밖으로 밀려, 오른쪽 끝의 블록이 놓기 조각 밑으로 간다
      await blockNamed(page, name).click()
      await expect(panelOf(page).getByRole('button', { name: `${entry} 더 보기` })).toBeAttached()
      expect(await outsideOf(cardBodyOf(page)), name).toBe(0)
      expect((await overflowOf(cardBodyOf(page))).x, name).toBe(0)
    }
    await clusterHeadOf(page).click()
    await groupHead(page, '노드 확장').click()
    await panelOf(page).getByRole('combobox', { name: '방식' }).selectOption('clusterAutoscaler')
    await expect(panelOf(page).getByRole('button', { name: 'EKS 더 보기' })).toBeAttached()
    expect(await outsideOf(cardBodyOf(page))).toBe(0)
    expect((await overflowOf(cardBodyOf(page))).x).toBe(0)
  })
})

test.describe('SPEC-011 요소 알아보기 — 전체 흐름', () => {
  test('AC-27 EKS 컴퓨트를 골라 "알아보기"를 펴고 "더 보기"로 Deployment 의 글을 연 뒤, 이어진 항목 HPA 를 따라갔다 닫으면 포커스가 "더 보기"에 있다', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.goto('/')
    await opened(page)
    const more = panelOf(page).getByRole('button', { name: 'Deployment 더 보기' })
    const text = dialogOf(page).getByRole('group', { name: '내용' })

    await blockNamed(page, 'API 서버').click()
    await expect(more).toHaveCount(0)
    await groupHead(page, '알아보기').click()
    await more.click()
    await expect(entryTitle(page)).toHaveText('Deployment')
    await expect(text.getByText('같은 파드를 몇 개 띄워 둘지 선언하는 오브젝트', { exact: true })).toBeVisible()

    await text.getByRole('button', { name: 'HPA', exact: true }).click()
    await expect(entryTitle(page)).toHaveText('HPA')
    await expect(text.getByText('지표를 보고 Deployment 의 replicas 를 바꾸는 컨트롤러', { exact: true })).toBeVisible()

    await dialogOf(page).getByRole('button', { name: '닫기' }).click()
    await expect(page.locator('dialog')).toHaveCount(0)
    // 창에서 본 것은 HPA 여도 고른 것과 편 묶음은 그대로다
    await expect(more).toBeFocused()
    await expect(groupHead(page, '알아보기')).toHaveAttribute('aria-expanded', 'true')
  })
})
