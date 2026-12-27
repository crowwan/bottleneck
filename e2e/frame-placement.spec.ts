import { expect, test, type Locator, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { misfitsOf } from '../src/edit/fit'
import type { Architecture } from '../src/sim/architecture'
import { BASELINE_ARCHITECTURE } from '../src/sim/baseline'
import { parseArchitecture, serializeArchitecture } from '../src/sim/format'
import { BASELINE_BEFORE_FRAMES } from '../src/test/examplesBeforeFrames'
import { blockNamed, blocksOf, boxOf, canvasOf, cardOf, elapsedSeconds, expectInView, exportFile, importFile, innerAreaOf, nameButtonOf, noticeOf, openBlank, opened, openTwoRows, paletteButton, shownBlocksOf, type Box } from './docPage'
import { FRAME_MS, measureFrames, type FrameWork } from './frameMeter'

// SPEC-016 맞는 자리에 놓이기(#328)와 정리(#329) 가운데 실제 포인터 · 배치가 있어야 확인되는 것: 끌어 놓기, 끄는 동안의 파란 틀과 점선 네모,
// 여럿 같이 끌기, 돌아가기와 알림, 정리한 뒤의 화면. 자리의 규칙은 src/edit/fit.test.ts · tidy.test.ts, 알림은 src/AppTidy.test.tsx

const REGION = '리전 ap-northeast-2'
const [PUBLIC, PRIVATE, DATA] = ['퍼블릭 서브넷', '프라이빗 서브넷', '데이터 서브넷']
const BLUE = 'rgb(29, 78, 216)' // --color-home

function frameNamed(page: Page, name: string): Locator {
  return canvasOf(page).getByText(name, { exact: true }).locator('..')
}

// 역할도 이름도 없는 그림이라 식별자로 찾는다(PLAYBOOK "요소 찾기"의 예외)
const landingOf = (page: Page) => canvasOf(page).getByTestId('landing-spot')
const undoOf = (page: Page) => page.getByRole('button', { name: '되돌리기' })
const tidyOf = (page: Page) => page.locator('.canvas-buttons').getByRole('button', { name: '정리' })

function centerOf(box: Box) {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.width - 1 && b.x < a.x + a.width - 1 && a.y < b.y + b.height - 1 && b.y < a.y + a.height - 1
}

// 블록을 잡아 그 블록의 가운데가 to 에 오게 끈다. 아직 놓지 않는다
async function grab(page: Page, name: string, to: { x: number; y: number }): Promise<void> {
  const from = centerOf(await boxOf(blockNamed(page, name)))
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 10 })
}

// 있는 서브넷끼리 겹치지 않고, 블록마다 제 서브넷 안에만 있다
async function expectAligned(page: Page, homes: Readonly<Record<string, readonly string[]>>): Promise<void> {
  await expect(async () => {
    const names = Object.keys(homes)
    const subnets = await Promise.all(names.map((name) => boxOf(frameNamed(page, name))))
    subnets.forEach((box, index) => {
      for (const next of subnets.slice(index + 1)) expect(overlaps(box, next)).toBe(false)
    })
    for (const block of await (await shownBlocksOf(page)).all()) {
      const name = ((await block.getAttribute('aria-label')) ?? '').split(',')[0]
      const box = await boxOf(block)
      for (const [index, subnet] of names.entries()) expect(overlaps(box, subnets[index]), `${name} 와 ${subnet}`).toBe(homes[subnet].includes(name))
    }
  }).toPass({ timeout: 5000 })
}

// 이어진 종류의 짝들
function wiresOf({ elements, connections }: Architecture): string[] {
  const kindOf = (id: string) => elements.find((element) => element.id === id)?.kind
  return connections.map(({ from, to }) => `${kindOf(from)} → ${kindOf(to)}`).sort()
}

const BASELINE_HOMES = { [PUBLIC]: ['ALB'], [PRIVATE]: ['API 서버', '작업 처리'], [DATA]: ['캐시', 'DB'] }

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/')
  await opened(page)
})

test.describe('SPEC-016 맞는 자리에 놓이기', () => {
  test('AC-10 빈 캔버스에서 놓기 조각을 눌러 사용자 · 로드 밸런서 · 컴퓨트 · DB 를 차례로 놓으면 틀이 어긋나지 않고 왼쪽에서 오른쪽으로 놓인다', async ({ page }) => {
    await openBlank(page)
    const names = ['사용자', 'ALB', 'EKS', 'RDS 작게']
    for (const [index, kind] of ['발생원', '로드 밸런서', '컴퓨트', 'DB'].entries()) {
      await paletteButton(page, kind).click()
      await expect(blockNamed(page, names[index])).toHaveAccessibleName(/, 고름$/)
      await expectInView(page, [names[index]])
    }
    await expectAligned(page, { [PUBLIC]: ['ALB'], [PRIVATE]: ['EKS'], [DATA]: ['RDS 작게'] })
    const boxes = await Promise.all(names.map((name) => boxOf(blockNamed(page, name))))
    boxes.slice(1).forEach((box, index) => {
      expect(box.x).toBeGreaterThan(boxes[index].x + boxes[index].width)
      expect(box.y).toBeCloseTo(boxes[index].y, 0)
    })
  })

  test('AC-11 · AC-12 · AC-15 DB 를 퍼블릭 서브넷에 끄는 동안 데이터 서브넷이 파랗고 옮겨질 자리가 점선 네모로 보인다. 놓으면 그 자리로 가고, 되돌리기 한 번에 돌아온다', async ({ page }) => {
    const start = await boxOf(blockNamed(page, 'DB'))
    await grab(page, 'DB', centerOf(await boxOf(blockNamed(page, 'ALB'))))
    await expect(frameNamed(page, DATA)).toHaveCSS('outline-color', BLUE)
    await expect(frameNamed(page, DATA)).toHaveCSS('outline-style', 'solid')
    for (const other of [PUBLIC, PRIVATE]) await expect(frameNamed(page, other)).toHaveCSS('outline-style', 'none')
    await expect(landingOf(page)).toHaveCount(1)
    await expect(landingOf(page)).toHaveCSS('border-top-style', 'dashed')
    const landing = await boxOf(landingOf(page))
    await page.mouse.up()

    await expect(landingOf(page)).toHaveCount(0)
    await expect(frameNamed(page, DATA)).toHaveCSS('outline-style', 'none')
    await expect.poll(async () => Math.round((await boxOf(blockNamed(page, 'DB'))).x)).toBe(Math.round(landing.x))
    expect((await boxOf(blockNamed(page, 'DB'))).y).toBeCloseTo(landing.y, 0)
    await expectAligned(page, BASELINE_HOMES)

    await undoOf(page).click()
    await expect.poll(async () => (await boxOf(blockNamed(page, 'DB'))).x).toBeCloseTo(start.x, 0)
    await expect(undoOf(page)).toBeDisabled()
  })

  test('AC-12 놓기 조각에서 끄는 동안에도 들 틀이 파랗고 점선 네모가 보이며, 놓으면 그 자리에 생긴다. 조각 위로 나가면 꺼진다', async ({ page }) => {
    const button = centerOf(await boxOf(paletteButton(page, '캐시')))
    const alb = centerOf(await boxOf(blockNamed(page, 'ALB')))
    await page.mouse.move(button.x, button.y)
    await page.mouse.down()
    await page.mouse.move(alb.x, alb.y, { steps: 10 })
    await expect(frameNamed(page, DATA)).toHaveCSS('outline-style', 'solid')
    await expect(landingOf(page)).toHaveCount(1)
    await page.mouse.move(button.x, button.y, { steps: 10 })
    await expect(landingOf(page)).toHaveCount(0)
    await expect(frameNamed(page, DATA)).toHaveCSS('outline-style', 'none')

    await page.mouse.move(alb.x, alb.y, { steps: 10 })
    const landing = await boxOf(landingOf(page))
    await page.mouse.up()
    await expect(blockNamed(page, 'ElastiCache')).toHaveAccessibleName(/, 고름$/)
    expect((await boxOf(blockNamed(page, 'ElastiCache'))).x).toBeCloseTo(landing.x, 0)
    await expectAligned(page, { ...BASELINE_HOMES, [DATA]: ['캐시', 'DB', 'ElastiCache'] })
  })

  test('AC-13 여럿을 같이 끌어 어긋난 곳에 놓으면 묶음째로 옮겨지고, 가까이에 맞는 자리가 없으면 끌기 전 자리로 돌아가고 알림이 뜬다', async ({ page }) => {
    await blockNamed(page, '캐시').click()
    await blockNamed(page, 'DB').click({ modifiers: ['Shift'] })
    await expect(cardOf(page).getByRole('heading', { name: '요소 2개' })).toBeVisible()
    const gapOf = async () => {
      const [cache, db] = [await boxOf(blockNamed(page, '캐시')), await boxOf(blockNamed(page, 'DB'))]
      return [Math.round(db.x - cache.x), Math.round(db.y - cache.y)]
    }
    const [gap, start] = [await gapOf(), await boxOf(blockNamed(page, '캐시'))]
    await grab(page, '캐시', centerOf(await boxOf(blockNamed(page, 'API 서버'))))
    await expect(landingOf(page)).toHaveCount(2)
    await page.mouse.up()
    await expectAligned(page, BASELINE_HOMES)
    expect(await gapOf()).toEqual(gap)
    await undoOf(page).click()
    await expect.poll(async () => (await boxOf(blockNamed(page, '캐시'))).x).toBeCloseTo(start.x, 0)

    // 멀리서 보며 사용자의 왼쪽까지 끈다. 데이터 서브넷의 맞는 자리에서 블록 여섯의 폭보다 멀다.
    // 화면의 끝에 가까이 가면 캔버스가 저절로 밀리므로 끝에서 떨어진 곳에 놓는다
    await page.keyboard.press('Escape')
    await expect(cardOf(page)).toHaveCount(0)
    await page.mouse.move(640, 360)
    await page.mouse.wheel(0, 500)
    await expect.poll(async () => (await boxOf(blockNamed(page, '사용자'))).width / 116).toBeLessThan(0.55)
    const [user, before] = [await boxOf(blockNamed(page, '사용자')), await boxOf(blockNamed(page, 'DB'))]
    expect(user.x).toBeGreaterThan(250)
    await grab(page, 'DB', { x: user.x - 100, y: user.y })
    await page.mouse.up()
    await expect(noticeOf(page)).toHaveText('가까이에 맞는 자리가 없어 제자리로 돌아갔습니다')
    await expect.poll(async () => (await boxOf(blockNamed(page, 'DB'))).x).toBeCloseTo(before.x, 0)
    await expect(undoOf(page)).toBeDisabled()
  })

  test('AC-14 숫자 키로 이어 놓은 요소가 제 틀 안에 놓이고 한 줄로 이어진다', async ({ page }) => {
    await openBlank(page)
    for (const [digit, name] of [['1', '사용자'], ['2', 'ALB'], ['3', 'EKS'], ['5', 'ElastiCache'], ['6', 'RDS 작게']]) {
      await page.keyboard.press(digit)
      await expect(blockNamed(page, name)).toBeFocused()
      await expectInView(page, [name])
    }
    await expectAligned(page, { [PUBLIC]: ['ALB'], [PRIVATE]: ['EKS'], [DATA]: ['ElastiCache', 'RDS 작게'] })
    const tops = await Promise.all(['사용자', 'ALB', 'EKS', 'ElastiCache', 'RDS 작게'].map(async (name) => Math.round((await boxOf(blockNamed(page, name))).y)))
    expect(new Set(tops).size).toBe(1)
  })
})

test.describe('SPEC-016 정리', () => {
  test('AC-16 "정리"를 누르면 틀이 어긋나지 않고 모두 안쪽 영역에 보인다. 되돌리기 한 번에 돌아온다', async ({ page }) => {
    await openTwoRows(page)
    await page.getByRole('button', { name: '전체 보기' }).click()
    const spots = () => Promise.all(['사용자', '큐', '외부 AI API'].map((name) => boxOf(blockNamed(page, name))))
    const start = await spots()
    await tidyOf(page).click()
    await expectAligned(page, BASELINE_HOMES)
    const area = innerAreaOf(page)
    await expect(async () => {
      const region = await boxOf(frameNamed(page, REGION))
      expect(region.y).toBeGreaterThanOrEqual(area.y)
      expect(region.y + region.height).toBeLessThanOrEqual(area.y + area.height)
      for (const name of ['사용자', '외부 AI API']) {
        const box = await boxOf(blockNamed(page, name))
        expect(box.x).toBeGreaterThanOrEqual(area.x)
        expect(box.x + box.width).toBeLessThanOrEqual(area.x + area.width)
      }
    }).toPass({ timeout: 5000 })
    await undoOf(page).click()
    await page.getByRole('button', { name: '전체 보기' }).click()
    await expect(undoOf(page)).toBeDisabled()
    await expect.poll(spots).toEqual(start)
  })

  test('기준 예시의 첫 화면은 0.9배 이상이다(글자가 읽힌다)', async ({ page }) => {
    await expect.poll(async () => (await boxOf(blockNamed(page, '사용자'))).width / 116).toBeGreaterThanOrEqual(0.9)
  })

  for (const width of [1280, 1104, 1103, 760]) {
    test(`폭 ${width} 에서 "정리"가 "전체 보기" 곁에 있고 조각 · 알림과 겹치지 않는다`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 })
      await openTwoRows(page)
      await expect(noticeOf(page)).toHaveText(/열림|틀이 겹칩니다/)
      const [fit, tidy] = [await boxOf(page.getByRole('button', { name: '전체 보기' })), await boxOf(tidyOf(page))]
      expect(tidy.x).toBeGreaterThanOrEqual(fit.x + fit.width)
      expect(tidy.y).toBeCloseTo(fit.y, 0)
      for (const piece of ['문서', '요약', '놓기', '조작']) expect(overlaps(tidy, await boxOf(page.getByRole('region', { name: piece, exact: true }))), piece).toBe(false)
      expect(overlaps(tidy, await boxOf(noticeOf(page).locator('..'))), '알림').toBe(false)
    })
  }

  test('AC-19 틀이 어긋난 문서를 열면 자리는 그대로이고 알림의 "정리"로 고친다. 폭 390 에서도 된다', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await importFile(page, { name: '두 줄.json', text: serializeArchitecture(BASELINE_BEFORE_FRAMES, '두 줄') })
    await expect(nameButtonOf(page)).toHaveAccessibleName('두 줄')
    await expect(blocksOf(page)).toHaveCount(8)
    const notice = noticeOf(page)
    await expect(notice).toHaveText('틀이 겹칩니다', { timeout: 10_000 }) // "열림" 알림(4초)이 사라진 뒤
    const [line, buttons] = [await boxOf(notice.locator('..')), await boxOf(page.locator('.canvas-buttons'))]
    expect(overlaps(line, buttons)).toBe(false)
    await notice.locator('..').getByRole('button', { name: '정리' }).click()
    await expect(notice).toHaveText('')
    await expectAligned(page, BASELINE_HOMES)
  })
})

test.describe('SPEC-016 전체 — 흐름', () => {
  test('AC-26 빈 캔버스에서 "큐로 나눈 비동기 작업"과 같은 구성을 놓기 조각 · 숫자 키 · ＋ 로만 만들면, 손으로 옮기지 않아도 틀이 어긋나지 않는다', async ({ page }) => {
    await openBlank(page)
    const placed = async (name: string) => {
      await expect(blockNamed(page, name)).toHaveAccessibleName(/, 고름$/)
      await expect(cardOf(page).getByRole('textbox', { name: '이름' })).toHaveValue(name)
      await expectInView(page, [name])
    }
    // 고른 블록의 뒤에 이어 놓는다
    const byDigit = async (digit: string, name: string) => {
      await page.keyboard.press(digit)
      await placed(name)
    }

    await paletteButton(page, '발생원').click()
    await placed('사용자')
    await byDigit('2', 'ALB')
    await byDigit('3', 'EKS')
    await byDigit('5', 'ElastiCache')
    await byDigit('6', 'RDS 작게')

    // API 서버로 돌아가 큐로 갈라진다. 큐는 ＋ 로 잇는다. 카드에 가려져 있을 수 있어 카드를 닫고 누른다
    await page.keyboard.press('Escape')
    await expect(cardOf(page)).toHaveCount(0)
    await page.getByRole('button', { name: '전체 보기' }).click()
    await blockNamed(page, 'EKS').click()
    await expect(cardOf(page).getByRole('textbox', { name: '이름' })).toHaveValue('EKS')
    await page.getByRole('button', { name: '이어 놓기' }).click()
    await page.getByRole('group', { name: '이어 놓을 종류' }).getByRole('button', { name: '큐' }).click()
    await placed('SQS')
    await byDigit('3', 'EKS 2')
    await byDigit('7', '외부 AI API')

    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: '전체 보기' }).click()
    await expectAligned(page, { [PUBLIC]: ['ALB'], [PRIVATE]: ['EKS', 'EKS 2'], [DATA]: ['ElastiCache', 'RDS 작게'] })

    // 만들어진 문서로 본다: 예시와 같은 종류끼리 이어져 있고 어긋남이 하나도 없다
    const made = parseArchitecture((await exportFile(page)).text)
    if (!made.ok) throw new Error('내보낸 파일을 읽지 못했다')
    expect(wiresOf(made.architecture)).toEqual(wiresOf(BASELINE_ARCHITECTURE))
    expect([...misfitsOf(made.architecture)]).toEqual([])

    // 다시 열어도 "틀이 겹칩니다"가 뜨지 않는다
    await page.reload()
    await opened(page)
    await expect(blocksOf(page)).toHaveCount(8)
    await expect(noticeOf(page)).toBeEmpty()
  })
})

test.describe('SPEC-016 전체 — 프레임', () => {
  // 요소 30개를 정리한 자리(기준 예시와 같은 모양의 갈래 넷)로 열고, 하던 끌기의 자리를 재기 쉽게 고른 것 없이 시작한다
  async function openThirty(page: Page): Promise<void> {
    await importFile(page, { name: 'thirty-elements.json', text: await readFile('docs/qa/thirty-elements.json', 'utf8') })
    await expect(blocksOf(page)).toHaveCount(30)
    await tidyOf(page).click()
    await expect(undoOf(page)).toBeEnabled()
  }

  // 잡은 블록을 두 점 사이로 오가며 끄는 동안의 프레임. 한 번에 격자 한 칸 넘게 움직여 프레임마다 맞는 자리를 새로 찾게 한다
  async function measureDragging(page: Page, from: { x: number; y: number }, to: { x: number; y: number }): Promise<FrameWork & { moves: number }> {
    const steps = 24
    let [moves, measuring] = [0, true]
    const measured = measureFrames(page).finally(() => (measuring = false))
    while (measuring) {
      const turn = moves % (steps * 2)
      const at = (turn < steps ? turn : steps * 2 - turn) / steps
      await page.mouse.move(from.x + (to.x - from.x) * at, from.y + (to.y - from.y) * at)
      moves += 1
    }
    return { ...(await measured), moves }
  }

  function expectSmooth(work: FrameWork, when: string): void {
    test.info().annotations.push({ type: `프레임 — ${when}`, description: JSON.stringify(work) })
    expect(work.cpu, `${when} ${JSON.stringify(work)}`).toBeLessThan(FRAME_MS)
  }

  test('AC-27 요소 30개의 구성에서 블록을 끄는 동안 한 프레임의 일이 16.7ms 안이다: 맞는 자리로 옮겨질 곳과, 가까이에 맞는 자리가 없는 곳', async ({ page }) => {
    test.setTimeout(90_000)
    await openThirty(page)
    const api = centerOf(await boxOf(blockNamed(page, 'API 서버 1')))
    // 점선 네모가 옆의 캐시에서 얼마나 떨어졌는가. 끄는 사이에 화면이 밀려도 같다
    const fromCache = async (spot: Locator) => Math.round((await boxOf(spot)).x - (await boxOf(blockNamed(page, '캐시 1'))).x)
    const start = await fromCache(blockNamed(page, 'DB 1'))
    await grab(page, 'DB 1', api)
    await expect(landingOf(page)).toHaveCount(1)
    expectSmooth(await measureDragging(page, api, { x: api.x, y: api.y + 200 }), '옮겨질 곳')

    // 사용자보다 조금 왼쪽의 아래는 데이터 서브넷의 맞는 자리에서 블록 여섯의 폭보다 멀다: 점선 네모가 끌기 전 자리에 있다
    const user = centerOf(await boxOf(blockNamed(page, '사용자')))
    const [top, bottom] = [100, 300].map((below) => ({ x: user.x - 40, y: user.y + below }))
    expect(top.x).toBeGreaterThan(60) // 창의 끝에 가까우면 캔버스가 저절로 밀린다
    for (const spot of [bottom, top]) {
      await page.mouse.move(spot.x, spot.y)
      await expect.poll(() => fromCache(landingOf(page))).toBe(start)
    }
    expectSmooth(await measureDragging(page, top, bottom), '맞는 자리가 없는 곳')
    await page.mouse.up()
  })

  test('AC-27 요소 30개의 구성을 16배로 돌리는 동안 한 프레임의 일이 16.7ms 안이다', async ({ page }) => {
    test.setTimeout(90_000)
    await openThirty(page)
    await page.getByRole('radio', { name: '16배' }).check()
    expectSmooth(await measureFrames(page), '16배')
    // 재는 동안 계산이 돌고 있었다(시험이 끝나 멈춘 화면을 재지 않았다)
    const elapsed = await elapsedSeconds(page)
    expect(elapsed).toBeGreaterThan(30)
    expect(elapsed).toBeLessThan(300)
  })
})
