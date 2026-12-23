import { expect, test, type Locator, type Page } from '@playwright/test'
import { exportFile, importFile, nameButtonOf, opened } from './docPage'

// SPEC-013 위 줄의 비용 단추(#277): 실제 배치에서 위 줄의 줄 수와 넘침(AC-13). 값이 바뀌는 때는 src/AppCost.test.tsx 가 본다

const LONG_NAME = '결제 서버와 주문 처리와 알림 발송과 정산 배치를 모두 담은 아주 긴 이름의 아키텍처'
const LONG_ELEMENT = '결제와 주문과 알림을 모두 담은 데이터베이스'

type SavedDocument = { name: string; elements: Array<{ id: string; name: string; settings: Record<string, unknown> }> }

const bannerOf = (page: Page): Locator => page.getByRole('banner')
const costOf = (page: Page): Locator => bannerOf(page).getByRole('button', { name: /^비용 시간당 / })

// 위 줄의 칸들이 놓인 모양. 줄 수는 세로로 겹치지 않는 칸의 묶음을 센다(글꼴 폭에 기대지 않게 높이를 재지 않는다)
async function layoutOf(page: Page) {
  return bannerOf(page).evaluate((header) => {
    // 요약은 감기면 안에서 줄이 늘어나므로 칸마다 본다
    const parts = [...header.children].flatMap((child) => (child.matches('.summary') ? [...child.children] : [child])).filter((child) => child.getClientRects().length > 0)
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
      await page.addStyleTag({ content: '.app-top { letter-spacing: 0.06em; }' })
      expect(await layoutOf(page), '넓은 글꼴').toEqual({ ...fits, rows: await rowsWithoutCost(page) })
    })
  }
})
