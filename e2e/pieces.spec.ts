import { expect, test, type Locator, type Page } from '@playwright/test'
import { blockNamed, boxOf, cardOf, closeTraffic, emptyFloorPoint, exportFile, importFile, nameButtonOf, opened, openGraph, openTraffic, paletteButton, trafficSheetOf } from './docPage'

// SPEC-014 요약 · 조작 조각과 트래픽 판(#306) 가운데 실제 모양과 포커스가 있어야 확인되는 것.
// 무엇이 어디에 있고 값이 어떻게 이어지는지는 src/AppPieces.test.tsx

const PIECE_H = 46 // --piece-h
const LONG_NAME = '결제 서버와 주문 처리와 알림 발송과 정산 배치를 모두 담은 아주 긴 이름의 아키텍처'
const LONG_ELEMENT = '결제와 주문과 알림을 모두 담은 데이터베이스'

const pieceOf = (page: Page, name: string): Locator => page.getByRole('region', { name, exact: true })
const trafficButtonOf = (page: Page): Locator => page.getByRole('button', { name: '모양 · 길이' })

async function visit(page: Page, width: number): Promise<void> {
  await page.setViewportSize({ width, height: 720 })
  await page.goto('/')
  await opened(page)
}

// 보이는 글자 가운데 굵은(600 이상) 것
function boldTextsOf(piece: Locator): Promise<string[]> {
  return piece.evaluate((element) => {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
    const texts: string[] = []
    while (walker.nextNode()) {
      const text = walker.currentNode.textContent?.trim() ?? ''
      const parent = walker.currentNode.parentElement
      if (text !== '' && parent?.checkVisibility({ visibilityProperty: true }) && Number(getComputedStyle(parent).fontWeight) >= 600) texts.push(text)
    }
    return texts
  })
}

// 한 줄이고 안의 것이 조각을 넘지 않으며 서로 겹치지 않는다
async function expectOneRow(page: Page, when: string): Promise<void> {
  const layout = await pieceOf(page, '조작').evaluate((piece) => {
    const outer = piece.getBoundingClientRect()
    const boxes = [...piece.querySelectorAll('button, input:not([type="radio"]), .speed-option, [role="timer"]')].map((part) => part.getBoundingClientRect())
    return {
      height: outer.height,
      inside: boxes.every((box) => box.left > outer.left && box.right < outer.right && box.top >= outer.top && box.bottom <= outer.bottom),
      ordered: boxes.every((box, index) => index === 0 || box.left >= boxes[index - 1].right - 0.5),
    }
  })
  expect(layout, when).toEqual({ height: PIECE_H, inside: true, ordered: true })
}

test.describe('SPEC-014 요약 조각', () => {
  test('AC-14 답만 굵다: 먼저 무너진 곳이 없으면 "모두 버팀", 있으면 빨간 "먼저 무너진 곳 DB"', async ({ page }) => {
    await visit(page, 1280)
    const summary = pieceOf(page, '요약')
    expect(await boldTextsOf(summary)).toEqual(['모두 버팀'])

    await page.getByRole('slider', { name: '사용자 트래픽' }).fill('1500')
    await page.getByRole('radio', { name: '16배' }).check()
    await expect(summary.getByRole('status')).toHaveText('먼저 무너진 곳 DB', { timeout: 15_000 })
    expect(await boldTextsOf(summary)).toEqual(['먼저 무너진 곳', 'DB'])
    const colorOf = (locator: Locator) => locator.evaluate((element) => getComputedStyle(element).color)
    expect(await colorOf(summary.getByText('DB'))).not.toBe(await colorOf(summary.getByText('68ms').or(summary.getByText(/초$/)).first()))
  })

  for (const width of [1280, 1023, 760]) {
    test(`AC-15 폭 ${width} 에서 문서 이름과 무너진 요소의 이름이 길어도 문서 조각과 겹치지 않고 한 줄이다`, async ({ page }) => {
      await visit(page, width)
      const saved = JSON.parse((await exportFile(page)).text)
      saved.name = LONG_NAME
      for (const element of saved.elements) {
        if (element.id === 'user') element.settings.requestsPerSecond = 3000
        if (element.id === 'db') element.name = LONG_ELEMENT
      }
      await importFile(page, { name: 'long.json', text: JSON.stringify(saved) })
      await expect(nameButtonOf(page)).toHaveAccessibleName(LONG_NAME)
      const summary = pieceOf(page, '요약')
      await expect(summary.getByRole('status')).toContainText(LONG_ELEMENT)
      await expect(summary.getByText('오류율')).toHaveCount(width < 1024 ? 0 : 1)

      const [doc, box] = [await boxOf(pieceOf(page, '문서')), await boxOf(summary)]
      expect(doc.x + doc.width).toBeLessThan(box.x)
      expect([doc.height, box.height]).toEqual([PIECE_H, PIECE_H])
      // 비용 단추는 조각 안에 다 보인다
      const cost = await boxOf(summary.getByRole('button', { name: /^비용/ }))
      expect(cost.x + cost.width).toBeLessThan(box.x + box.width)
    })
  }
})

test.describe('SPEC-014 조작 조각', () => {
  test('AC-16 채운 단추는 멈춤(이어 가기) 하나이고, 굵은 것은 그 단추와 지난 시간뿐이다', async ({ page }) => {
    await visit(page, 1280)
    const controls = pieceOf(page, '조작')
    const filled = (): Promise<string[]> =>
      controls.evaluate((piece) =>
        [...piece.querySelectorAll<HTMLElement>('button, .speed-option')]
          .filter((part) => !['rgba(0, 0, 0, 0)', getComputedStyle(piece).backgroundColor].includes(getComputedStyle(part).backgroundColor))
          .map((part) => part.innerText.trim()),
      )
    expect(await filled()).toEqual(['멈춤'])

    await page.getByRole('button', { name: '멈춤' }).click()
    await page.mouse.move(640, 400)
    expect(await filled()).toEqual(['이어 가기'])
    expect(await boldTextsOf(controls)).toEqual(['이어 가기', await page.getByRole('timer', { name: '지난 시간' }).innerText()])
  })

  for (const width of [1280, 1024, 1023, 760]) {
    test(`폭 ${width} 에서 한 줄이고 안의 것이 넘치거나 겹치지 않는다. 시험이 끝나 단추 이름이 길어져도, 발생원이 늘어도, 글꼴이 넓어도 그렇다`, async ({ page }) => {
      test.setTimeout(60_000)
      await visit(page, width)
      await expectOneRow(page, '처음')
      await paletteButton(page, '발생원').click()
      await openTraffic(page)
      await trafficSheetOf(page).getByRole('combobox', { name: '사용자 모양' }).selectOption('갑자기')
      await closeTraffic(page)
      await page.getByRole('radio', { name: '16배' }).check()
      await expect(page.getByRole('button', { name: '끝 값으로 이어 가기' })).toBeVisible({ timeout: 40_000 })
      await expectOneRow(page, '끝난 때')
      // 글꼴은 기기마다 다르니 글자 사이를 벌려 넓은 글꼴을 흉내 낸다(cost.spec.ts 와 같다)
      await page.addStyleTag({ content: '.piece { letter-spacing: 0.06em; }' })
      await expectOneRow(page, '넓은 글꼴')
    })
  }
})

test.describe('SPEC-014 트래픽 판', () => {
  test('AC-17 바닥이나 조각의 빈 곳을 누르면 닫히고 포커스가 단추로 돌아오며, 블록을 누르면 포커스는 블록의 것이다', async ({ page }) => {
    await visit(page, 1280)
    const summary = await boxOf(pieceOf(page, '요약'))
    for (const point of [await emptyFloorPoint(page), { x: summary.x + 4, y: summary.y + 4 }]) {
      await openTraffic(page)
      await page.mouse.click(point.x, point.y)
      await expect(trafficSheetOf(page)).toHaveCount(0)
      await expect(trafficButtonOf(page)).toBeFocused()
    }

    await openTraffic(page)
    await blockNamed(page, 'ALB').click()
    await expect(trafficSheetOf(page)).toHaveCount(0)
    await expect(blockNamed(page, 'ALB')).toBeFocused()
  })

  test('AC-17 키보드로 열어 모양을 고르고 Esc 로 닫으면 포커스가 단추로 돌아온다. 판의 빈 곳을 누른 뒤의 Esc 도 판만 닫는다', async ({ page }) => {
    await visit(page, 1280)
    await blockNamed(page, 'ALB').click()
    await trafficButtonOf(page).focus()
    await page.keyboard.press('Enter')
    await expect(trafficSheetOf(page)).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(trafficSheetOf(page).getByRole('slider', { name: '사용자 트래픽' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(trafficSheetOf(page)).toHaveCount(0)
    await expect(trafficButtonOf(page)).toBeFocused()

    await openTraffic(page)
    const sheet = await boxOf(trafficSheetOf(page))
    await page.mouse.click(sheet.x + 4, sheet.y + 4)
    await page.keyboard.press('Escape')
    await expect(trafficSheetOf(page)).toHaveCount(0)
    await expect(cardOf(page)).toBeVisible()
  })

  for (const width of [1280, 760]) {
    test(`폭 ${width} 에서 판이 조작 조각 바로 위에 오른쪽 끝을 맞춰 뜨고, 카드와 펼친 그래프 판보다 위다. 발생원 둘의 칸이 세로로 맞는다`, async ({ page }) => {
      await visit(page, width)
      await openGraph(page)
      await paletteButton(page, '발생원').click()
      await openTraffic(page)
      const [sheet, controls] = [await boxOf(trafficSheetOf(page)), await boxOf(pieceOf(page, '조작'))]
      expect(sheet.y + sheet.height).toBeLessThan(controls.y)
      expect(Math.abs(sheet.x + sheet.width - (controls.x + controls.width))).toBeLessThanOrEqual(1)
      expect(await trafficSheetOf(page).evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
      const sliders = await Promise.all((await trafficSheetOf(page).getByRole('slider').all()).map(boxOf))
      expect(sliders).toHaveLength(2)
      expect([sliders[1].x, sliders[1].width]).toEqual([sliders[0].x, sliders[0].width])
      // 네 모서리 안쪽에서 맨 위에 있는 것이 판이다
      for (const [x, y] of [[sheet.x + 8, sheet.y + 8], [sheet.x + sheet.width - 8, sheet.y + sheet.height - 8], [sheet.x + 8, sheet.y + sheet.height - 8]]) {
        expect(await trafficSheetOf(page).evaluate((element, point) => element.contains(document.elementFromPoint(point.x, point.y)), { x, y })).toBe(true)
      }
    })
  }
})
