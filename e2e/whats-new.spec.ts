import { readFileSync } from 'node:fs'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { blockNamed, blocksOf, boxOf, canvasOf, elapsedSeconds, menuOf, nameButtonOf, noticeOf, opened, openFromMenu, paletteButton, versionButtonOf } from './docPage'
import { ringArea } from './focusRing'

// SPEC-007 새로운 기능 보기 가운데 실제 브라우저가 있어야 확인되는 것: 위 줄의 배치(한 줄·폭 390), 누르는 곳과 포커스 링,
// 창의 포커스(열 때 안으로, Tab 가두기, 닫으면 버전 단추로)와 뒤 막기, Esc 가 창만 닫는 것, 창의 크기와 스크롤,
// 새로 고쳐도 이어지는 본 버전과 새 버전 알림(실제 localStorage)

const TOUCH_MIN = 44 // --touch-min
const DIALOG_W = 460 // --dialog-w
const EDGE = 16 // --dialog-edge
const LONG_NAME = '아주 긴 이름의 아키텍처 '.repeat(8).trim()

function dialogOf(page: Page): Locator {
  return page.getByRole('dialog', { name: '새로운 기능' })
}

function closeOf(page: Page): Locator {
  return dialogOf(page).getByRole('button', { name: '닫기' })
}

function bodyOf(page: Page): Locator {
  return dialogOf(page).getByRole('group', { name: '내용' })
}

async function visit(page: Page, width: number, height: number): Promise<void> {
  await page.setViewportSize({ width, height })
  await page.goto('/')
  await opened(page)
}

async function openWhatsNew(page: Page): Promise<void> {
  await versionButtonOf(page).click()
  await expect(dialogOf(page)).toBeVisible()
}

async function rename(page: Page, name: string): Promise<void> {
  await nameButtonOf(page).click()
  await menuOf(page).getByRole('textbox', { name: '이름' }).fill(name)
  await page.keyboard.press('Enter')
  await nameButtonOf(page).click()
  await expect(menuOf(page)).toHaveCount(0)
  await expect(nameButtonOf(page)).toHaveAccessibleName(name)
}

// 그 점의 맨 위 요소가 이 단추(또는 그 안)인가
async function hits(button: Locator, x: number, y: number): Promise<boolean> {
  return button.evaluate((element, point) => element.contains(document.elementFromPoint(point.x, point.y)), { x, y })
}

function middleOf(box: { y: number; height: number }): number {
  return box.y + box.height / 2
}

test.describe('SPEC-007 새로운 기능 보기 — 버전 단추', () => {
  for (const width of [760, 1280]) {
    test(`AC-3 폭 ${width} 에서 위 줄이 한 줄이고, 이름이 길면 이름 단추가 줄어들며 버전 단추와 요약은 그대로다`, async ({ page }) => {
      await visit(page, width, 720)
      const banner = page.getByRole('banner')
      const summary = banner.getByText('응답 시간').locator('xpath=../..')
      const measure = async () => ({ banner: await boxOf(banner), version: await boxOf(versionButtonOf(page)), summary: await boxOf(summary) })
      const before = await measure()

      await rename(page, LONG_NAME)

      const after = await measure()
      expect(after.banner.height).toBe(before.banner.height)
      expect(after.version).toEqual(before.version)
      expect(after.summary.height).toBe(before.summary.height)
      expect(after.summary.x + after.summary.width).toBeLessThanOrEqual(width)
      const name = await boxOf(nameButtonOf(page))
      expect(name.x).toBeGreaterThanOrEqual(after.version.x + after.version.width)
      expect(name.x + name.width).toBeLessThanOrEqual(after.summary.x)
      // 버전 글자와 요약이 잘리지 않고(요약의 폭은 도는 값의 글자에 따라 조금 달라져 견주지 않는다), 이름 단추와 한 줄이다
      for (const part of [versionButtonOf(page), summary]) {
        expect(await part.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
      }
      expect(Math.abs(middleOf(name) - middleOf(after.version))).toBeLessThan(2)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    })
  }

  test('AC-3 폭 390 에서 긴 이름이어도 앱 이름·버전·이름 단추가 한 줄에 있고 가로로 넘치지 않는다', async ({ page }) => {
    await visit(page, 390, 844)
    await rename(page, LONG_NAME)

    const [title, version, name] = [
      await boxOf(page.getByRole('heading', { level: 1 })),
      await boxOf(versionButtonOf(page)),
      await boxOf(nameButtonOf(page)),
    ]
    expect(version.x).toBeGreaterThanOrEqual(title.x + title.width)
    expect(name.x).toBeGreaterThanOrEqual(version.x + version.width)
    expect(name.x + name.width).toBeLessThanOrEqual(390)
    expect(Math.abs(middleOf(title) - middleOf(version))).toBeLessThan(2)
    expect(Math.abs(middleOf(name) - middleOf(version))).toBeLessThan(2)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  })

  test('AC-4 Tab 으로 닿고 포커스 링이 보이며, 누르는 곳이 위아래로 44px 이상이다', async ({ page }) => {
    await visit(page, 1280, 720)
    await page.keyboard.press('Tab')
    await expect(versionButtonOf(page)).toBeFocused()

    const box = await boxOf(versionButtonOf(page))
    const png = await page.screenshot({ clip: { x: box.x - 8, y: Math.max(0, box.y - 8), width: box.width + 16, height: box.height + 16 } })
    const ring = await ringArea(page, png.toString('base64'))
    expect(ring.width).toBeGreaterThanOrEqual(box.width)
    expect(ring.height).toBeGreaterThanOrEqual(box.height)

    expect(box.width).toBeGreaterThanOrEqual(TOUCH_MIN)
    const x = box.x + box.width / 2
    for (const y of [middleOf(box) - TOUCH_MIN / 2 + 0.5, middleOf(box) + TOUCH_MIN / 2 - 0.5]) {
      expect(await hits(versionButtonOf(page), x, y), `높이 ${y}`).toBe(true)
    }
  })
})

test.describe('SPEC-007 새로운 기능 보기 — 창', () => {
  test('AC-7 × · 창 바깥 · Esc 로 닫히고, 닫으면 포커스가 버전 단추로 돌아간다', async ({ page }) => {
    await visit(page, 1280, 720)
    const ways: Array<() => Promise<void>> = [
      () => closeOf(page).click(),
      () => page.mouse.click(20, 360),
      () => page.keyboard.press('Escape'),
    ]
    for (const close of ways) {
      await openWhatsNew(page)
      await close()
      await expect(dialogOf(page)).toHaveCount(0)
      await expect(versionButtonOf(page)).toBeFocused()
    }
  })

  test('AC-7 창 안에서 글자를 골라 끌다가 바깥에서 떼어도 닫히지 않는다', async ({ page }) => {
    await visit(page, 1280, 720)
    await openWhatsNew(page)
    const lead = await boxOf(bodyOf(page).getByRole('paragraph').first())

    await page.mouse.move(lead.x + 20, middleOf(lead))
    await page.mouse.down()
    await page.mouse.move(100, middleOf(lead), { steps: 5 })
    await page.mouse.up()
    // 이어서 바깥을 누르면 닫힌다(앞의 누르기가 처리된 뒤에도 떠 있었다)
    await expect(dialogOf(page)).toBeVisible()
    await page.mouse.click(20, 360)
    await expect(dialogOf(page)).toHaveCount(0)
  })

  test('AC-8 열면 포커스가 창 안(닫기)에 있고, Tab·Shift+Tab 을 이어 눌러도 뒤의 것으로 나가지 않는다', async ({ page }) => {
    await visit(page, 1280, 720)
    await versionButtonOf(page).focus()
    await page.keyboard.press('Enter')
    await expect(closeOf(page)).toBeFocused()

    // 창의 끝을 지나면 브라우저의 것(주소 줄)으로 갔다가 창으로 돌아온다. 그동안 문서의 포커스는 body 다
    const stops = new Set<string>()
    for (const key of [...Array<string>(6).fill('Tab'), ...Array<string>(6).fill('Shift+Tab')]) {
      await page.keyboard.press(key)
      stops.add(
        await dialogOf(page).evaluate((dialog) => {
          const active = document.activeElement
          if (active === null || active === document.body) return '브라우저'
          return dialog.contains(active) ? '창' : `뒤의 것: ${active.outerHTML.slice(0, 80)}`
        }),
      )
    }
    expect([...stops].filter((stop) => stop.startsWith('뒤의 것'))).toEqual([])
    expect(stops).toContain('창')
  })

  test('AC-8 창이 떠 있는 동안 뒤의 것을 누를 수 없다(누른 것은 창만 닫는다)', async ({ page }) => {
    await visit(page, 1280, 720)
    const queue = paletteButton(page, '큐')
    const box = await boxOf(queue)
    const blocks = await canvasOf(page).getByRole('group').count()
    await openWhatsNew(page)

    expect(await hits(queue, box.x + box.width / 2, middleOf(box))).toBe(false)
    await page.mouse.click(box.x + box.width / 2, middleOf(box))

    await expect(dialogOf(page)).toHaveCount(0)
    await expect(canvasOf(page).getByRole('group')).toHaveCount(blocks)
  })

  test('AC-9·AC-10 창이 떠 있는 동안 지난 시간이 오르고, Esc 는 창만 닫아 고른 것이 그대로다. 한 번 더 누르면 풀린다', async ({ page }) => {
    await visit(page, 1280, 720)
    await blockNamed(page, 'DB').click()
    const selected = canvasOf(page).getByRole('group', { name: /^DB,.*, 고름$/ })
    await expect(selected).toHaveCount(1)
    await openWhatsNew(page)

    // 뒤의 것은 접근성 트리에서 빠지므로 숨은 것까지 찾는다
    const elapsed = page.getByRole('timer', { name: '지난 시간', includeHidden: true })
    const start = await elapsed.textContent()
    await expect(elapsed).not.toHaveText(start ?? '')

    await page.keyboard.press('Delete')
    await page.keyboard.press('Escape')
    await expect(dialogOf(page)).toHaveCount(0)
    await expect(selected).toHaveCount(1)
    // 브라우저가 창을 닫은 뒤 앱이 그것을 알 때까지 잠깐 있어, 풀릴 때까지 다시 누른다
    await expect(async () => {
      await page.keyboard.press('Escape')
      await expect(selected).toHaveCount(0, { timeout: 500 })
    }).toPass()
  })

  for (const [width, height] of [
    [1280, 720],
    [390, 720],
    [390, 844],
    [390, 400],
  ]) {
    test(`AC-12 ${width}×${height} 에서 창이 화면 가운데에 있고 네 쪽에 16px 이상 남는다`, async ({ page }) => {
      await visit(page, width, height)
      await openWhatsNew(page)

      const box = await boxOf(dialogOf(page))
      expect(box.width).toBeCloseTo(Math.min(DIALOG_W, width - EDGE * 2), 0)
      expect(box.x).toBeCloseTo((width - box.width) / 2, 0)
      expect(middleOf(box)).toBeCloseTo(height / 2, 0)
      expect(box.y).toBeGreaterThanOrEqual(EDGE - 0.5)
      expect(box.y + box.height).toBeLessThanOrEqual(height - EDGE + 0.5)
      // 몸이 가로로 넘치지 않는다
      expect(await bodyOf(page).evaluate((body) => body.scrollWidth - body.clientWidth)).toBe(0)
    })
  }

  for (const [width, height] of [
    [1280, 720],
    [390, 844],
    [390, 400],
  ]) {
    test(`AC-12 ${width}×${height} 에서 글이 창보다 길어 키보드로 몸만 스크롤되고 머리와 뒤의 화면은 그대로다`, async ({ page }) => {
      await visit(page, width, height)
      await openWhatsNew(page)
      const last = bodyOf(page).getByRole('listitem').last()
      const head = await boxOf(closeOf(page))
      await expect(last).not.toBeInViewport()

      await bodyOf(page).focus()
      await page.keyboard.press('End')

      await expect(last).toBeInViewport({ ratio: 1 })
      expect(await boxOf(closeOf(page))).toEqual(head)
      expect(await page.evaluate(() => window.scrollY)).toBe(0)
    })
  }
})

const SEEN_KEY = 'bottleneck.seenVersion'
const NOTICE = /^v\d+\.\d+ 에 새 기능이 있습니다$/

function viewOf(page: Page): Locator {
  return canvasOf(page).getByRole('button', { name: '보기', exact: true })
}

function freshOf(page: Page): Locator {
  return dialogOf(page).getByText('새로', { exact: true })
}

function noteOf(page: Page, version: string): Locator {
  return dialogOf(page).getByRole('region', { name: `v${version} · ` })
}

// 열린 창의 글 묶음의 버전("0.2"), 보이는 차례대로. 버전이 올라가도 고치지 않게 화면에서 읽는다
async function noteVersions(page: Page): Promise<string[]> {
  const titles = await dialogOf(page).getByRole('heading', { level: 3 }).allTextContents()
  return titles.map((title) => title.replace(/^v(\d+\.\d+) · .*$/, '$1'))
}

// 브라우저에 적힌 것을 바꾸고 새로 고친다
async function reopenWith(page: Page, items: Record<string, string>): Promise<void> {
  await page.evaluate((entries) => entries.forEach(([key, value]) => localStorage.setItem(key, value)), Object.entries(items))
  await page.reload()
  await opened(page)
}

// 옛것(글 묶음의 어느 버전보다도 앞)을 본 브라우저로 연다. 어느 버전에서 돌려도 알림이 뜬다
async function visitAfterOldVersion(page: Page, width = 1280, height = 720): Promise<void> {
  await visit(page, width, height)
  await reopenWith(page, { [SEEN_KEY]: '0.0' })
  await expect(noticeOf(page)).toHaveText(NOTICE)
}

// 새로 고쳐도 알림이 없다. 알림은 여는 때에만 뜨므로 계산이 돌기 시작한 뒤에 본다
async function expectNoNoticeAfterReload(page: Page): Promise<void> {
  await page.reload()
  await opened(page)
  await expect.poll(() => elapsedSeconds(page)).toBeGreaterThanOrEqual(1)
  await expect(noticeOf(page)).toBeEmpty()
  await expect(viewOf(page)).toHaveCount(0)
}

test.describe('SPEC-007 새로운 기능 보기 — 새 버전 알림', () => {
  test('AC-14·AC-15·AC-11 "보기"로 열면 알림이 사라지고 "새로"가 붙으며, 닫으면 버전 단추로 가고 새로 고쳐도 다시 뜨지 않는다', async ({ page }) => {
    await visitAfterOldVersion(page)
    await expect(canvasOf(page).getByRole('button', { name: '알림 닫기' })).toBeVisible()

    await viewOf(page).click()
    await expect(freshOf(page).first()).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialogOf(page)).toHaveCount(0)
    await expect(noticeOf(page)).toBeEmpty()
    await expect(versionButtonOf(page)).toBeFocused()

    await openWhatsNew(page)
    await expect(freshOf(page)).toHaveCount(0)
    await expectNoNoticeAfterReload(page)
  })

  test('AC-14·AC-11 바로 앞 버전을 본 브라우저에서는 지금 버전을 알리고, "새로"가 맨 위 글 묶음에만 붙는다', async ({ page }) => {
    await visit(page, 1280, 720)
    await openWhatsNew(page)
    const [current, previous] = await noteVersions(page)
    await reopenWith(page, { [SEEN_KEY]: previous })
    await expect(noticeOf(page)).toHaveText(`v${current} 에 새 기능이 있습니다`)
    await expect(versionButtonOf(page)).toHaveAccessibleName(`새로운 기능, v${current}`)

    await viewOf(page).click()
    await expect(freshOf(page)).toHaveCount(1)
    await expect(noteOf(page, current).getByText('새로', { exact: true })).toBeVisible()
  })

  test('AC-19 v0.1 을 쓰던 브라우저(v0.1.0 이 쓴 문서만 있다)에서는 하던 것이 열린 채 알림이 뜨고, v0.1 에는 "새로"가 없다', async ({ page }) => {
    await visit(page, 1280, 720)
    const file = readFileSync('docs/qa/thirty-elements.json', 'utf8')
    await page.evaluate(([key, saved]) => {
      localStorage.clear()
      localStorage.setItem(key, saved)
    }, ['bottleneck.current', JSON.stringify({ modified: true, file })])
    await page.reload()
    await expect.poll(() => blocksOf(page).count()).toBe(30)
    await expect(noticeOf(page)).toHaveText(NOTICE)

    await viewOf(page).click()
    const versions = await noteVersions(page)
    await expect(freshOf(page)).toHaveCount(versions.length - 1)
    await expect(noteOf(page, '0.1').getByText('새로', { exact: true })).toHaveCount(0)
  })

  test('AC-16 알림의 ×를 누르거나 버전 단추로 창을 열면 새로 고쳐도 다시 뜨지 않는다', async ({ page }) => {
    await visitAfterOldVersion(page)
    await canvasOf(page).getByRole('button', { name: '알림 닫기' }).click()
    await expectNoNoticeAfterReload(page)

    await reopenWith(page, { [SEEN_KEY]: '0.0' })
    await expect(noticeOf(page)).toHaveText(NOTICE)
    await openWhatsNew(page)
    await expectNoNoticeAfterReload(page)
  })

  test('AC-17 다른 알림에 자리를 내주고 사라졌으면 새로 고칠 때 다시 뜬다', async ({ page }) => {
    await visitAfterOldVersion(page)
    await openFromMenu(page, 'API 서버 + DB')
    await expect(noticeOf(page)).toHaveText(/^API 서버 \+ DB 열림/)
    await expect(viewOf(page)).toHaveCount(0)

    await page.reload()
    await expect(noticeOf(page)).toHaveText(NOTICE)
  })

  test('AC-18 처음 온 사람에게는 알림이 없고, 새로 고쳐도 없다', async ({ page }) => {
    await visit(page, 1280, 720)
    await expect.poll(() => elapsedSeconds(page)).toBeGreaterThanOrEqual(1)
    await expect(noticeOf(page)).toBeEmpty()
    await expectNoNoticeAfterReload(page)
  })

  test('AC-20 저장된 것을 읽지 못했으면 그 알림이 보이고, 새 버전 알림은 다음에 열 때 뜬다', async ({ page }) => {
    await visit(page, 1280, 720)
    await reopenWith(page, { [SEEN_KEY]: '0.0', 'bottleneck.current': '{깨짐' })
    await expect(noticeOf(page)).toHaveText('저장된 것을 읽지 못해 예시를 열었습니다')
    await expect(viewOf(page)).toHaveCount(0)

    await page.reload()
    await expect(noticeOf(page)).toHaveText(NOTICE)
  })

  test('AC-14 폭 390 에서 알림이 한 줄로 캔버스 안에 있고, "보기"로 연 창이 화면에 들어온다', async ({ page }) => {
    await visitAfterOldVersion(page, 390, 844)
    const [canvas, text, close] = [
      await boxOf(canvasOf(page)),
      await boxOf(noticeOf(page)),
      await boxOf(canvasOf(page).getByRole('button', { name: '알림 닫기' })),
    ]
    expect(text.x).toBeGreaterThanOrEqual(canvas.x)
    expect(close.x + close.width).toBeLessThanOrEqual(canvas.x + canvas.width)
    // 글자가 차지한 줄의 수
    const lines = await noticeOf(page).evaluate((line) => {
      const range = document.createRange()
      range.selectNodeContents(line)
      return new Set([...range.getClientRects()].map(({ top }) => top)).size
    })
    expect(lines).toBe(1)

    await viewOf(page).click()
    const box = await boxOf(dialogOf(page))
    expect(box.x).toBeGreaterThanOrEqual(EDGE - 0.5)
    expect(box.x + box.width).toBeLessThanOrEqual(390 - EDGE + 0.5)
  })

  test('AC-28 키보드만으로 알림의 "보기" → 읽기 → 닫기 → 버전 단추 → 다시 열어 읽기 → 닫기가 된다', async ({ page }) => {
    await visitAfterOldVersion(page, 1280, 400)
    // 읽기: 닫기에서 Tab 으로 몸에 가서 End 로 끝까지 스크롤하고, Esc 로 닫으면 버전 단추다
    const readAndClose = async (): Promise<void> => {
      await expect(closeOf(page)).toBeFocused()
      const last = bodyOf(page).getByRole('listitem').last()
      await expect(last).not.toBeInViewport()
      await page.keyboard.press('Tab')
      await expect(bodyOf(page)).toBeFocused()
      await page.keyboard.press('End')
      await expect(last).toBeInViewport({ ratio: 1 })
      await page.keyboard.press('Escape')
      await expect(dialogOf(page)).toHaveCount(0)
      await expect(versionButtonOf(page)).toBeFocused()
    }

    // 위 줄에서 Tab 으로만 "보기"까지 간다(놓기 줄·블록을 지난다)
    await expect(async () => {
      await page.keyboard.press('Tab')
      await expect(viewOf(page)).toBeFocused({ timeout: 50 })
    }).toPass({ intervals: [0] })
    await page.keyboard.press('Enter')
    await readAndClose()

    await page.keyboard.press('Enter')
    await readAndClose()
  })
})
