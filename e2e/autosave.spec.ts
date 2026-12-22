import { expect, test, type Locator, type Page } from '@playwright/test'
import { canvasOf, blocksOf, blockNamed, nameButtonOf, paletteButton, noticeOf, boxOf, elapsedSeconds, exportFile, importFile, opened, openFromMenu, type Box } from './docPage'

// SPEC-004 저절로 저장과 다시 열기: 실제 localStorage 와 새로 고침으로 본다(AC-1·2·3·4·5·7·38·39).
// Playwright 는 테스트마다 새 컨텍스트라 저장소가 비어 있는 데서 시작한다(첫 테스트가 그것을 확인한다).
// 저장을 기다릴 때는 시간에 기대지 않고 저장소의 값이 바뀔 때까지 expect.poll 로 다시 본다

const CURRENT_KEY = 'bottleneck.current'
const ELEMENT_COUNT = 8
const BLOCK_W = 116 // 요소 블록의 설계 폭(--block-w). 화면 폭 ÷ 이것 = 지금 배율
const FIRST_NAME = '큐로 나눈 비동기 작업'
const UNREADABLE = '저장된 것을 읽지 못해 예시를 열었습니다'
const SAVE_FAILED = '이 브라우저에 저장하지 못했습니다 — 파일로 내보내 두세요'

function fieldOf(page: Page, name: string): Locator {
  return page.getByRole('complementary', { name: '설정' }).getByRole('textbox', { name })
}

// 알림 한 줄의 면(먹 바탕). 알림 영역(글자)을 감싼 상자라 구조로 찾는다
function noticeSurfaceOf(page: Page): Locator {
  return noticeOf(page).locator('..')
}

function intersects(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

type SavedElement = { name: string; x: number; y: number; settings: Record<string, unknown> }

// 저장소에 쓰인 지금 문서의 저장 형식(없으면 null)
async function savedFile(page: Page): Promise<{ name: string; elements: SavedElement[] } | null> {
  return page.evaluate((key) => {
    const text = localStorage.getItem(key)
    if (text === null) return null
    const saved: unknown = JSON.parse(text)
    if (typeof saved !== 'object' || saved === null || !('file' in saved) || typeof saved.file !== 'string') return null
    return JSON.parse(saved.file)
  }, CURRENT_KEY)
}

// 저장 값 글자 → 지금 문서의 요소 수
function elementCountOf(text: string | null): number | null {
  if (text === null) return null
  const saved: unknown = JSON.parse(text)
  if (typeof saved !== 'object' || saved === null || !('file' in saved) || typeof saved.file !== 'string') return null
  const file: unknown = JSON.parse(saved.file)
  if (typeof file !== 'object' || file === null || !('elements' in file) || !Array.isArray(file.elements)) return null
  return file.elements.length
}

async function savedElementCount(page: Page): Promise<number | null> {
  return (await savedFile(page))?.elements.length ?? null
}

test.describe('SPEC-004 저절로 저장과 다시 열기', () => {
  test('AC-4 저장된 것이 없으면 "큐로 나눈 비동기 작업"이 고르는 화면 없이 열린다(테스트는 빈 저장소에서 시작한다)', async ({ page }) => {
    await page.goto('/')
    await opened(page)

    expect(await page.evaluate(() => localStorage.getItem('bottleneck.current'))).toBeNull()
    await expect(page.getByRole('banner').getByText(FIRST_NAME)).toBeVisible()
    await expect(blocksOf(page)).toHaveCount(ELEMENT_COUNT)
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

  test('AC-1·5 요소를 놓으면 저장되고, 새로 고치면 그 요소가 그대로이며 지난 시간은 처음부터·되돌리기는 꺼져 있다', async ({ page }) => {
    await page.goto('/')
    await opened(page)
    await paletteButton(page, '컴퓨트').click()
    await expect(blocksOf(page)).toHaveCount(ELEMENT_COUNT + 1)
    await expect.poll(() => savedElementCount(page)).toBe(ELEMENT_COUNT + 1)
    await expect.poll(() => elapsedSeconds(page)).toBeGreaterThanOrEqual(4)

    await page.reload()
    await opened(page)
    await expect(blocksOf(page)).toHaveCount(ELEMENT_COUNT + 1)
    await expect(blockNamed(page, 'EKS')).toBeVisible()
    expect(await elapsedSeconds(page)).toBeLessThan(4)
    await expect(page.getByRole('button', { name: '되돌리기' })).toBeDisabled()
    await expect(page.getByRole('banner').getByText(FIRST_NAME)).toBeVisible()
  })

  test('AC-3 고친 직후(0.5초 전) 탭이 가려지면 바로 저장된다', async ({ page }) => {
    await page.goto('/')
    await opened(page)

    // 누르기·탭 가림·읽기를 한 번에(그 사이에 0.5초 타이머가 돌 수 없다)
    const [before, after] = await paletteButton(page, '컴퓨트').evaluate((button, key) => {
      button.dispatchEvent(new MouseEvent('click', { bubbles: true }))
      const beforeHidden = localStorage.getItem(key)
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
      document.dispatchEvent(new Event('visibilitychange'))
      return [beforeHidden, localStorage.getItem(key)]
    }, CURRENT_KEY)

    expect(before).toBeNull()
    expect(elementCountOf(after)).toBe(ELEMENT_COUNT + 1)
  })

  test('AC-3 고친 직후(0.5초 전) 페이지가 닫히면(pagehide) 바로 저장된다', async ({ page }) => {
    await page.goto('/')
    await opened(page)

    const [before, after] = await paletteButton(page, '컴퓨트').evaluate((button, key) => {
      button.dispatchEvent(new MouseEvent('click', { bubbles: true }))
      const beforeHide = localStorage.getItem(key)
      window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false }))
      return [beforeHide, localStorage.getItem(key)]
    }, CURRENT_KEY)

    expect(before).toBeNull()
    expect(elementCountOf(after)).toBe(ELEMENT_COUNT + 1)
  })

  test('AC-2·4 트래픽·설정값·요소 이름·자리를 바꾼 것이 새로 고친 뒤 그대로고, 슬라이더 끝은 그 트래픽의 4배다', async ({ page }) => {
    await page.goto('/')
    await opened(page)
    const traffic = page.getByRole('textbox', { name: '사용자 초당 요청 수' })
    await traffic.fill('800')
    await traffic.press('Enter')
    await blockNamed(page, 'API 서버').click()
    await fieldOf(page, '자기 일 시간').fill('120')
    await fieldOf(page, '자기 일 시간').press('Enter')
    await fieldOf(page, '이름').fill('앞단 서버')
    await fieldOf(page, '이름').press('Enter')
    await blockNamed(page, '앞단 서버').focus()
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')
    // 옮긴 블록과 옮기지 않은 블록의 거리(설계 단위)
    const designGap = async () => {
      const moved = await boxOf(blockNamed(page, '앞단 서버'))
      const still = await boxOf(blockNamed(page, '사용자'))
      return Math.round((moved.x - still.x) / (still.width / BLOCK_W))
    }
    const gapBefore = await designGap()
    // 마지막 고침(옮기기)까지 저장될 때까지: 저장된 두 요소의 거리가 화면의 거리와 같다
    const savedGap = async () => {
      const elements = (await savedFile(page))?.elements ?? []
      const moved = elements.find((element) => element.name === '앞단 서버')
      const still = elements.find((element) => element.name === '사용자')
      return moved && still ? moved.x - still.x : null
    }
    await expect.poll(savedGap).toBe(gapBefore)
    const saved = JSON.stringify(await savedFile(page))
    expect(saved).toContain('"requestsPerSecond":800')
    expect(saved).toContain('"workTime":0.12')

    await page.reload()
    await expect(blockNamed(page, '앞단 서버')).toBeVisible()
    const slider = page.getByRole('slider', { name: '사용자 트래픽' })
    await expect(slider).toHaveValue('800')
    await expect(slider).toHaveAttribute('max', '3200')
    expect(await designGap()).toBe(gapBefore)
    await blockNamed(page, '앞단 서버').click()
    await expect(fieldOf(page, '자기 일 시간')).toHaveValue('120')
  })

  test('AC-7 폭 390 에서 트래픽만 바꿔도 저장되고, 새로 고치면 그 값이다', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    await expect(blocksOf(page).first()).toBeVisible()
    const traffic = page.getByRole('textbox', { name: '사용자 초당 요청 수' })
    await traffic.fill('700')
    await traffic.press('Enter')
    await expect.poll(async () => JSON.stringify(await savedFile(page))).toContain('"requestsPerSecond":700')

    await page.reload()
    await expect(page.getByRole('slider', { name: '사용자 트래픽' })).toHaveValue('700')
  })

  test('AC-39 저장된 것이 깨져 있으면 기준 예시와 알림이 뜨고, 덮어써서 다시 새로 고치면 알림이 없다', async ({ page }) => {
    await page.goto('/')
    await opened(page)
    await page.evaluate((key) => localStorage.setItem(key, '{깨짐'), CURRENT_KEY)

    await page.reload()
    await opened(page)
    await expect(noticeOf(page)).toHaveText(UNREADABLE)
    await expect(blocksOf(page)).toHaveCount(ELEMENT_COUNT)
    await expect(page.getByRole('banner').getByText(FIRST_NAME)).toBeVisible()
    await expect.poll(() => savedElementCount(page)).toBe(ELEMENT_COUNT)

    await page.reload()
    await opened(page)
    await expect(noticeOf(page)).toBeEmpty()
  })

  test('AC-39 폭 390 에서 알림이 전체 보기 단추와 겹치지 않는다', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    await page.evaluate((key) => localStorage.setItem(key, '{깨짐'), CURRENT_KEY)

    await page.reload()
    await expect(noticeOf(page)).toHaveText(UNREADABLE)
    const notice = await boxOf(noticeSurfaceOf(page))
    const fit = await boxOf(page.getByRole('button', { name: '전체 보기' }))
    expect(intersects(notice, fit)).toBe(false)
    expect(notice.x).toBeGreaterThanOrEqual(0)
    expect(notice.x + notice.width).toBeLessThanOrEqual(390)
  })

  test.describe('저장이 안 되는 브라우저', () => {
    test.beforeEach(async ({ page }) => {
      // 사생활 보호 모드·용량 초과처럼 쓰기가 던진다
      await page.addInitScript(() => {
        Storage.prototype.setItem = () => {
          throw new DOMException('저장 공간이 없다', 'QuotaExceededError')
        }
      })
    })

    test('AC-38 저장이 실패하면 알림이 뜨고 고치기는 계속 된다', async ({ page }) => {
      await page.goto('/')
      await opened(page)
      await paletteButton(page, '컴퓨트').click()

      await expect(noticeOf(page)).toHaveText(SAVE_FAILED)
      await paletteButton(page, '컴퓨트').click()
      await expect(blocksOf(page)).toHaveCount(ELEMENT_COUNT + 2)
    })

    test('AC-38 저장이 실패하는 동안 이름 메뉴에 "저장하지 못하고 있습니다"가 보인다', async ({ page }) => {
      await page.goto('/')
      await opened(page)
      await paletteButton(page, '컴퓨트').click()
      await expect(noticeOf(page)).toHaveText(SAVE_FAILED)

      await nameButtonOf(page).click()
      const menu = page.getByRole('group', { name: '이름 메뉴' })
      await expect(menu.getByText('저장하지 못하고 있습니다')).toBeVisible()
      await expect(menu.getByText('이 브라우저에 저절로 저장됩니다')).toHaveCount(0)
    })

    test('알림이 떠 있는 동안 그 아래의 블록을 누를 수 있다(알림 면이 포인터를 막지 않는다)', async ({ page }) => {
      await page.goto('/')
      await opened(page)
      const traffic = page.getByRole('textbox', { name: '사용자 초당 요청 수' })
      await traffic.fill('600')
      await traffic.press('Enter')
      await expect(noticeOf(page)).toHaveText(SAVE_FAILED)

      // 캔버스를 밀어 DB 블록의 가운데를 알림 면의 가운데로 옮긴다
      const notice = await boxOf(noticeSurfaceOf(page))
      const db = await boxOf(blockNamed(page, 'DB'))
      const canvas = await boxOf(canvasOf(page))
      const from = { x: canvas.x + 24, y: canvas.y + 24 }
      const by = { x: notice.x + notice.width / 2 - (db.x + db.width / 2), y: notice.y + notice.height / 2 - (db.y + db.height / 2) }
      await page.mouse.move(from.x, from.y)
      await page.mouse.down()
      await page.mouse.move(from.x + by.x, from.y + by.y, { steps: 4 })
      await page.mouse.up()
      const center = { x: notice.x + notice.width / 2, y: notice.y + notice.height / 2 }

      // 알림이 떠 있는 채로 그 점의 맨 위 요소가 DB 블록 안이다(알림 면이 아니다)
      const hit = await page.evaluate(({ x, y }) => {
        const top = document.elementFromPoint(x, y)
        return {
          shown: document.querySelector('.notice[data-shown="true"]') !== null,
          inDb: top?.closest('[role="group"]')?.getAttribute('aria-label')?.startsWith('DB,') ?? false,
        }
      }, center)
      expect(hit).toEqual({ shown: true, inDb: true })
      // 알림 면의 가운데를 누른다. Playwright 는 그 점의 맨 위 요소가 DB 블록이 아니면(가로막히면) 누르지 않고 실패한다.
      // (캔버스를 민 직후 바로 누르면 React Flow(d3-zoom)가 끌기 뒤의 click 하나를 삼켜, 기다림이 있는 locator 의 click 을 쓴다)
      const dbAfter = await boxOf(blockNamed(page, 'DB'))
      await blockNamed(page, 'DB').click({ position: { x: center.x - dbAfter.x, y: center.y - dbAfter.y } })
      await expect(blockNamed(page, 'DB')).toHaveAccessibleName(/, 고름$/)
    })
  })
})

test.describe('SPEC-006 노드 설정의 저장', () => {
  test('AC-35 노드 설정을 바꾸고 새로 고치면 그대로이고, 내보낸 파일에 그 값이 있으며 다시 불러오면 같은 값이다', async ({ page }) => {
    const changed = { podsPerNode: 8, min: 2, max: 20, startupTime: 15 }
    const fields: Array<[string, string]> = [
      ['노드당 파드 수', '8'],
      ['노드 최소', '2'],
      ['노드 최대', '20'],
      ['노드가 뜨는 시간', '15'],
    ]
    // "노드 확장" 묶음은 새로 고치면 접힌다. 펼침은 다른 것을 열어도 이어져, 접혀 있을 때만 누른다
    const openNodes = async () => {
      await blockNamed(page, 'API 서버').click()
      const head = page.getByRole('complementary', { name: '설정' }).getByRole('button', { name: '노드 확장' })
      if ((await head.getAttribute('aria-expanded')) === 'false') await head.click()
    }
    const expectFields = async () => {
      await openNodes()
      for (const [name, value] of fields) await expect(fieldOf(page, name)).toHaveValue(value)
    }
    await page.goto('/')
    await opened(page)
    await openNodes()
    for (const [name, value] of fields) {
      await fieldOf(page, name).fill(value)
      await fieldOf(page, name).press('Enter')
    }
    const savedNodes = async () => (await savedFile(page))?.elements.find((element) => element.name === 'API 서버')?.settings.nodes
    await expect.poll(savedNodes).toMatchObject(changed)

    await page.reload()
    await opened(page)
    await expectFields()

    const exported = await exportFile(page)
    const file: { version: number; elements: SavedElement[] } = JSON.parse(exported.text)
    expect(file.version).toBe(4)
    expect(file.elements.find((element) => element.name === 'API 서버')?.settings.nodes).toMatchObject(changed)

    await openFromMenu(page, '빈 캔버스')
    await expect(blocksOf(page)).toHaveCount(0)
    await importFile(page, exported)
    await opened(page)
    await expectFields()
  })
})
