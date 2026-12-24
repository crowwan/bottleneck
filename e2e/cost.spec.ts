import { readFileSync } from 'node:fs'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { blockNamed, clusterHeadOf, exportFile, importFile, menuOf, nameButtonOf, opened, openFromMenu, openTraffic } from './docPage'

// SPEC-013 위 줄의 비용 단추(#277)와 내역(#278): 실제 배치에서 위 줄의 줄 수와 넘침(AC-13), 내역의 자리와 스크롤(AC-19),
// 실제 포커스와 키보드(AC-14 · 18 · 20), 한 번에 지나가는 흐름(AC-23, #280). 값이 바뀌는 때와 줄의 글자는 src/AppCost.test.tsx 가 본다

const LONG_NAME = '결제 서버와 주문 처리와 알림 발송과 정산 배치를 모두 담은 아주 긴 이름의 아키텍처'
const LONG_ELEMENT = '결제와 주문과 알림을 모두 담은 데이터베이스'

type SavedDocument = { name: string; elements: Array<{ id: string; name: string; settings: Record<string, unknown> }> }

const bannerOf = (page: Page): Locator => page.getByRole('banner')
const costOf = (page: Page): Locator => bannerOf(page).getByRole('button', { name: /^비용 시간당 / })

// 위 줄의 칸들이 놓인 모양. 줄 수는 세로로 겹치지 않는 칸의 묶음을 센다(글꼴 폭에 기대지 않게 높이를 재지 않는다)
async function layoutOf(page: Page) {
  return bannerOf(page).evaluate((header) => {
    // 요약은 감기면 안에서 줄이 늘어나므로 칸마다 본다
    // 넓은 화면은 문서 · 요약 조각 안의 칸을 본다(SPEC-014)
    const inside = [...header.children].flatMap((child) => (child.matches('.piece') ? [...child.children] : [child]))
    const parts = inside.flatMap((child) => (child.matches('.summary, .summary-brief') ? [...child.children] : [child])).filter((child) => child.getClientRects().length > 0)
    const boxes = parts.map((part) => part.getBoundingClientRect())
    const rows: Array<{ bottom: number }> = []
    for (const box of [...boxes].sort((a, b) => a.top - b.top)) {
      const row = rows.at(-1)
      if (row === undefined || box.top >= row.bottom) rows.push({ bottom: box.bottom })
      else row.bottom = Math.max(row.bottom, box.bottom)
    }
    const overlaps = boxes.some((a, i) => boxes.some((b, j) => i < j && a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom && b.top < a.bottom))
    return {
      rows: rows.length,
      overlaps,
      outside: boxes.some(({ left, right }) => left < 0 || right > innerWidth + 0.5),
      pageWidth: document.documentElement.scrollWidth,
    }
  })
}

// 단추를 뺀 위 줄의 줄 수("지금의 줄 수")
async function rowsWithoutCost(page: Page): Promise<number> {
  const style = await page.addStyleTag({ content: '.cost-menu { display: none; }' })
  const { rows } = await layoutOf(page)
  await style.evaluate((element) => element.parentNode?.removeChild(element))
  return rows
}

// 이름이 길고, 무너진 요소의 이름도 길고, 값이 네 자리인 문서
async function openHardest(page: Page): Promise<void> {
  const saved: SavedDocument = JSON.parse((await exportFile(page)).text)
  saved.name = LONG_NAME
  for (const element of saved.elements) {
    if (element.id === 'user') element.settings.requestsPerSecond = 6_000_000
    if (element.id === 'alb') element.settings.limit = 5_000_000
    if (element.id === 'db') element.name = LONG_ELEMENT // 이 흐름에서 먼저 무너지는 곳
  }
  await importFile(page, { name: 'hardest.json', text: JSON.stringify(saved) })
  await expect(nameButtonOf(page)).toHaveAccessibleName(LONG_NAME)
  await expect(bannerOf(page).getByRole('status')).toContainText(LONG_ELEMENT)
  await expect(costOf(page)).toHaveText(/\$1,\d{3}/)
}

test.describe('SPEC-013 위 줄의 비용 단추', () => {
  test('AC-9 처음 화면의 위 줄에 값이 보이고, 흐름이 돌면 오른다', async ({ page }) => {
    await page.goto('/')
    await expect(costOf(page)).toHaveText(/비용 시간당 \$1\.61/)
    await expect(costOf(page)).toHaveAccessibleName('비용 시간당 $1.61, 한 달 $1,177. 내역 보기')
  })

  for (const { width, height, rows } of [
    { width: 1280, height: 720, rows: 1 },
    { width: 1024, height: 720, rows: 1 },
    { width: 1023, height: 720, rows: 1 },
    { width: 760, height: 800, rows: 1 },
    { width: 390, height: 844, rows: 2 },
  ]) {
    test(`AC-13 폭 ${width} 에서 위 줄이 ${rows}줄이고 넘치지 않는다. 이름과 값이 길거나 글꼴이 넓어도 단추가 줄을 더하지 않는다`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await page.goto('/')
      await opened(page)
      await expect(costOf(page)).toHaveText(width < 1024 ? /^\$1\.61\/시간/ : /^비용 시간당 \$1\.61/)
      const fits = { rows, overlaps: false, outside: false, pageWidth: width }
      expect(await layoutOf(page), '보통').toEqual(fits)

      await openHardest(page)
      // 폭 760 미만의 요약은 요소의 이름이 길면 단추가 없어도 감긴다. 단추가 줄을 더하지 않는지 본다
      expect(await layoutOf(page), '이름과 값이 긴 때').toEqual({ ...fits, rows: await rowsWithoutCost(page) })
      // 값은 어디서도 잘리지 않는다
      expect(await costOf(page).evaluate((button) => button.scrollWidth <= button.clientWidth)).toBe(true)

      // 글꼴은 기기마다 다르니 글자 사이를 벌려 넓은 글꼴을 흉내 낸다(카탈로그의 넓은 글꼴과 같은 0.06em)
      await page.addStyleTag({ content: 'header { letter-spacing: 0.06em; }' })
      expect(await layoutOf(page), '넓은 글꼴').toEqual({ ...fits, rows: await rowsWithoutCost(page) })
    })
  }
})

const breakdownOf = (page: Page): Locator => page.getByRole('group', { name: '비용 내역' })
const listOf = (page: Page): Locator => breakdownOf(page).getByRole('list', { name: '요소마다의 비용' })
const scrollTopOf = (page: Page): Promise<number> => listOf(page).evaluate((list) => list.scrollTop)

// 요소 30개의 파일. 내역의 줄은 18개다(사용자와 외부 API 는 없고 EKS 넷은 한 줄)
async function openThirty(page: Page): Promise<void> {
  await importFile(page, { name: 'thirty-elements.json', text: readFileSync('docs/qa/thirty-elements.json', 'utf8') })
  await expect(nameButtonOf(page)).toHaveAccessibleName('요소 30개')
}

// 내역이 화면 안에 있는가, 스크롤하는 것은 줄 목록뿐인가, 합과 아래 글이 내역 안에 다 보이는가
async function fitOf(page: Page) {
  return breakdownOf(page).evaluate((breakdown) => {
    const outer = breakdown.getBoundingClientRect()
    const list = breakdown.querySelector('ul')
    if (list === null) throw new Error('줄 목록이 없다')
    const texts = [...breakdown.children].filter((child) => child !== list).map((child) => child.getBoundingClientRect())
    return {
      insideScreen: outer.left >= 0 && outer.top >= 0 && outer.right <= innerWidth && outer.bottom <= innerHeight,
      listScrolls: list.scrollHeight > list.clientHeight && list.clientHeight > 0,
      onlyListScrolls: breakdown.scrollHeight <= breakdown.clientHeight,
      textsShown: texts.length === 3 && texts.every(({ top, bottom }) => top >= list.getBoundingClientRect().bottom && bottom <= outer.bottom),
      sideways: list.scrollWidth > list.clientWidth || breakdown.scrollWidth > breakdown.clientWidth,
      pageWidth: document.documentElement.scrollWidth,
    }
  })
}

test.describe('SPEC-013 비용 내역', () => {
  test('AC-14 밖을 누르면 닫히고, 내역은 캔버스와 설정 패널 위에 떠서 안을 눌러도 뒤의 것이 눌리지 않는다', async ({ page }) => {
    await page.goto('/')
    await opened(page)
    await blockNamed(page, 'DB').click()
    await costOf(page).click()
    await expect(listOf(page)).toBeFocused()
    await listOf(page).getByRole('listitem').last().click()
    await expect(breakdownOf(page)).toBeVisible()
    await expect(blockNamed(page, 'DB')).toHaveAccessibleName(/고름/)

    // 포커스는 누른 곳의 것이다(이름 메뉴와 같다)
    await blockNamed(page, 'ALB').click()
    await expect(breakdownOf(page)).toHaveCount(0)
    await expect(blockNamed(page, 'ALB')).toBeFocused()
  })

  for (const { width, height } of [
    { width: 1280, height: 720 },
    { width: 760, height: 800 },
    { width: 390, height: 844 },
    { width: 360, height: 640 },
  ]) {
    test(`AC-19 폭 ${width} 에서 요소 30개의 내역이 화면을 넘지 않고 줄 목록만 스크롤된다. 글꼴이 넓어도 그렇다`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await page.goto('/')
      await opened(page)
      await openThirty(page)
      await costOf(page).click()
      await expect(listOf(page).getByRole('listitem')).toHaveCount(18)
      const fits = { insideScreen: true, listScrolls: true, onlyListScrolls: true, textsShown: true, sideways: false, pageWidth: width }
      expect(await fitOf(page), '보통').toEqual(fits)
      await page.addStyleTag({ content: 'header { letter-spacing: 0.06em; }' })
      expect(await fitOf(page), '넓은 글꼴').toEqual(fits)
    })
  }

  test('AC-20 키보드만으로 단추에 가서 열고, 줄 목록을 끝까지 스크롤하고, Esc 로 닫아 단추로 돌아온다', async ({ page }) => {
    await page.goto('/')
    await opened(page)
    await openThirty(page)
    await expect(nameButtonOf(page)).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(costOf(page)).toBeFocused()
    await expect(costOf(page)).toHaveAccessibleName(/^비용 시간당 \$[\d.,]+, 한 달 \$[\d,]+\. 내역 보기$/)

    for (const key of ['Enter', 'Space']) {
      await page.keyboard.press(key)
      await expect(listOf(page)).toBeFocused()
      await page.keyboard.press('End')
      await expect.poll(() => listOf(page).evaluate((list) => Math.ceil(list.scrollTop + list.clientHeight) >= list.scrollHeight)).toBe(true)
      await page.keyboard.press('Escape')
      await expect(breakdownOf(page)).toHaveCount(0)
      await expect(costOf(page)).toBeFocused()
    }
  })

  test('AC-18 열린 동안 값이 초마다 바뀌어도 줄 목록의 스크롤 자리와 포커스가 그대로다', async ({ page }) => {
    await page.goto('/')
    await opened(page)
    await openThirty(page)
    // 시험의 10~60% 동안 양이 계속 오르는 모양. 16배라 그 구간이 4초쯤 뒤에 온다
    await page.getByRole('radio', { name: '16배' }).check()
    await openTraffic(page)
    await page.getByRole('combobox', { name: '사용자 모양' }).selectOption({ label: '서서히' })
    await costOf(page).click()
    await listOf(page).evaluate((list) => list.scrollTo(0, 120))
    const total = breakdownOf(page).getByText(/^시간당 /)
    const before = (await total.textContent()) ?? ''
    await expect(total).not.toHaveText(before, { timeout: 20_000 })
    expect(await scrollTopOf(page)).toBe(120)
    await expect(listOf(page)).toBeFocused()
  })

  test('이름 메뉴와 내역은 키보드로 열어도 한 번에 하나만 열린다', async ({ page }) => {
    await page.goto('/')
    await opened(page)
    await costOf(page).click()
    await page.keyboard.press('Shift+Tab')
    await expect(costOf(page)).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Enter')
    await expect(menuOf(page)).toBeVisible()
    await expect(breakdownOf(page)).toHaveCount(0)
  })
})

// 값은 멈춘 화면에서만 읽는다. 도는 동안에는 노드를 1:15 와 1:30 에 하나씩 불러(16배로 실제 1초쯤 사이) 넘어가는 값을 놓칠 수 있다.
// 5:00 에 저절로 멈춘 뒤에는 "끝 값으로 이어 가기"를 누를 때까지 그대로다. 그때의 트래픽은 처음과 같은 초당 150 이라 오른 값이 고스란히 노드 둘의 값이다
test.describe('SPEC-013 비용 보기 — 전체 흐름', () => {
  test('AC-23 "자동 확장하는 API"를 끝까지 돌리면 늘어난 노드만큼 위 줄의 값과 내역의 클러스터 줄이 오르고, 인스턴스 종류를 바꾸면 바로 바뀐다', async ({ page }) => {
    test.setTimeout(150_000)
    const rows = listOf(page).getByRole('listitem')
    const clusterRow = rows.filter({ hasText: 'EKS 클러스터' })
    const others = rows.filter({ hasNotText: 'EKS 클러스터' })
    const total = breakdownOf(page).getByText(/^시간당 /)
    const clock = page.getByRole('timer', { name: '지난 시간' })
    const finished = page.getByRole('button', { name: '끝 값으로 이어 가기' })
    await page.goto('/')
    await opened(page)
    await openFromMenu(page, '자동 확장하는 API')

    // 1배라 뛰는 1:00 까지 실제 1분이다. 초당 150 이 흐르는 값이 되면 멈추고 읽는다: ALB 0.0657 + 클러스터 0.10 + 노드 하나 0.1003 + RDS 크게 0.4688
    await expect(costOf(page)).toHaveText(/비용 시간당 \$0\.73/)
    await page.getByRole('button', { name: '멈춤' }).click()
    await costOf(page).click()
    await expect(clusterRow).toContainText('$0.20')
    await expect(clusterRow).toContainText('클러스터 $0.10 + m7g.large × 1')
    await expect(total).toHaveText(/^시간당 \$0\.73 · /)
    const before = await others.allTextContents()
    expect(before).toHaveLength(2) // ALB · DB
    await page.keyboard.press('Escape')
    await expect(breakdownOf(page)).toHaveCount(0)

    // 끝까지 돌린다(16배로 19초 남짓). 노드 셋: 0.7348 + 0.1003 × 2 = 0.9354. ALB 와 DB 의 줄은 처음과 같다
    await page.getByRole('radio', { name: '16배' }).check()
    await page.getByRole('button', { name: '이어 가기' }).click()
    await expect(finished).toBeVisible({ timeout: 90_000 })
    await expect(clock).toHaveText('5:00')
    await expect(costOf(page)).toHaveText(/비용 시간당 \$0\.94/)
    await costOf(page).click()
    await expect(clusterRow).toContainText('$0.40')
    await expect(clusterRow).toContainText('클러스터 $0.10 + m7g.large × 3')
    await expect(total).toHaveText(/^시간당 \$0\.94 · /)
    expect(await others.allTextContents()).toEqual(before)

    // 끝난 채 인스턴스 종류를 바꾼다. 시험은 끝난 그대로이고, 비용은 고친 구성으로 한 걸음 간 결과라 바로 바뀐다:
    // 클러스터가 처음 상태로 맞춰져(SPEC-012 AC-10) 노드 하나, 0.4012 다. 클러스터를 누르면 내역은 닫힌다
    await clusterHeadOf(page).click()
    await expect(breakdownOf(page)).toHaveCount(0)
    const panel = page.getByRole('region', { name: '고른 것' })
    await panel.getByRole('combobox', { name: '인스턴스 종류' }).selectOption('m7g.2xlarge')
    await expect(panel.getByText('노드 하나에 시간당 $0.40')).toBeVisible()
    await expect(costOf(page)).toHaveText(/비용 시간당 \$1\.04/)
    await costOf(page).click()
    await expect(clusterRow).toContainText('$0.50')
    await expect(clusterRow).toContainText('클러스터 $0.10 + m7g.2xlarge × 1')
    await expect(total).toHaveText(/^시간당 \$1\.04 · /)
    await expect(finished).toBeVisible()
    await expect(clock).toHaveText('5:00')
  })
})
