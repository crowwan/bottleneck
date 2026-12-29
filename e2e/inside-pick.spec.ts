import { expect, test, type Locator, type Page } from '@playwright/test'
import { serializeArchitecture } from '../src/sim/format'
import { largeCluster } from '../src/test/architectures'
import { blockNamed, blocksOf, boxOf, cardOf, clusterHeadOf, elapsedSeconds, enterButtonOf, importFile, insideOf, nameButtonOf, noticeOf, opened, openFromMenu, openGroup, shownBlocksOf } from './docPage'
import { FRAME_MS, measureFrames } from './frameMeter'

// SPEC-017 안에서 고르기(#336)와 마무리(#337) 가운데 실제 배치와 브라우저가 있어야 확인되는 것: 그림에서 눌리는 자리, 키보드만으로 고르기, 전체 흐름, 프레임.
// 고른 것에 따른 카드와 키는 src/AppInsidePick.test.tsx, 들어가고 나오기는 e2e/inside.spec.ts

const AUTOSCALE = '자동 확장하는 API'
const SHARED = '노드를 나눠 쓰는 API 와 워커'

// 그림은 하나로 읽혀 안의 것에는 역할이 없다. data 속성으로 찾는다("요소 찾기"의 예외)
const plateOf = (page: Page, node: number): Locator => insideOf(page).locator(`[data-node="${node}"]`)
const podsOf = (page: Page, deployment = ''): Locator => insideOf(page).locator(deployment === '' ? '[data-pod]' : `[data-deployment="${deployment}"]`)
const headingOf = (page: Page): Locator => cardOf(page).getByRole('heading')

async function visit(page: Page, name: string): Promise<void> {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.clock.install({ time: '2026-01-01T00:00:00' })
  await page.goto('/')
  await opened(page)
  await page.clock.pauseAt('2026-01-01T00:10:00')
  await openFromMenu(page, name)
  await expect(nameButtonOf(page)).toHaveAccessibleName(name)
  await page.clock.runFor(5000)
  await expect(noticeOf(page)).toBeEmpty()
}

async function enter(page: Page): Promise<void> {
  await enterButtonOf(page).click()
  await expect(insideOf(page)).toBeFocused()
  await expect.poll(() => page.evaluate(() => document.querySelector('.inside-stage')?.getAnimations().length)).toBe(0)
}

test.describe('SPEC-017 안에서 고르기 — 눌리는 자리', () => {
  test('AC-20 파드 상자는 비어 있는 위쪽을 눌러도 그 Deployment, 판의 윗면과 옆면 · 이름은 노드, 바닥은 클러스터다', async ({ page }) => {
    await visit(page, SHARED)
    await enter(page)
    // 맨 앞 노드의 맨 앞 파드: 다른 상자에 가려지지 않는다. 윗변에서 조금 아래는 덜 찬 상자의 빈 곳이다
    const pod = await boxOf(podsOf(page).last())
    await page.mouse.click(pod.x + pod.width / 2, pod.y + pod.height * 0.2)
    await expect(cardOf(page).getByRole('textbox', { name: '이름' })).toBeVisible()
    const id = (await podsOf(page).last().getAttribute('data-deployment')) ?? ''
    await expect(insideOf(page).locator(`[data-pod]:not([data-other]):not([data-deployment="${id}"])`)).toHaveCount(0)
    await expect(insideOf(page).locator(`[data-other][data-deployment="${id}"]`)).toHaveCount(0)

    const plate = await boxOf(plateOf(page, 1))
    await page.mouse.click(plate.x + 6, plate.y + plate.height * 0.42) // 왼쪽 끝 모서리의 윗면
    await expect(headingOf(page)).toHaveText('노드 1')
    const name = await boxOf(insideOf(page).getByText('노드 2', { exact: true }))
    await page.mouse.click(name.x + name.width / 2, name.y + name.height / 2)
    await expect(headingOf(page)).toHaveText('노드 2')

    await page.mouse.click(1100, 120)
    await expect(headingOf(page)).toHaveText('EKS 클러스터')
  })

  test('판을 잡고 끌면 밀리기만 하고 고른 것은 그대로다', async ({ page }) => {
    await visit(page, SHARED)
    await enter(page)
    const plate = await boxOf(plateOf(page, 1))
    const from = { x: plate.x + 6, y: plate.y + plate.height * 0.42 }
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(from.x + 40, from.y + 30, { steps: 8 })
    await page.mouse.up()
    expect((await boxOf(plateOf(page, 1))).x - plate.x).toBeCloseTo(40, 0)
    await expect(headingOf(page)).toHaveText('EKS 클러스터')
  })

  test('올리면 뜨는 정보는 포인터 곁에 뜨고, 벗어나면 없어진다', async ({ page }) => {
    await visit(page, SHARED)
    await enter(page)
    const pod = await boxOf(podsOf(page).last())
    await page.mouse.move(pod.x + pod.width / 2, pod.y + pod.height / 2)
    await expect(page.getByRole('tooltip')).toHaveText(/ · Running 1\/1 · [\d,]+m · [\d,]+Mi$/)
    const tip = await boxOf(page.getByRole('tooltip'))
    expect(Math.abs(tip.x - pod.x)).toBeLessThan(80)
    await page.mouse.move(1100, 120)
    await expect(page.getByRole('tooltip')).toHaveCount(0)
  })
})

test('SPEC-017 AC-24 키보드만으로: 클러스터의 카드에서 Deployment 줄과 노드 줄을 눌러 고르고, 다시 클러스터로 돌아온다', async ({ page }) => {
  await visit(page, SHARED)
  await clusterHeadOf(page).focus()
  await page.keyboard.press('Enter')
  await expect(cardOf(page)).toBeVisible()
  await page.keyboard.press('e')
  await expect(insideOf(page)).toBeFocused()

  const rows = cardOf(page).getByRole('list', { name: 'Deployment' }).getByRole('button')
  await rows.first().focus()
  await page.keyboard.press('Tab')
  await expect(rows.nth(1)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(cardOf(page).getByRole('textbox', { name: '이름' })).toBeVisible()
  await expect(insideOf(page).locator('[data-other]').first()).toBeAttached()

  await cardOf(page).getByRole('button', { name: '클러스터 설정' }).focus()
  await page.keyboard.press('Enter')
  await expect(headingOf(page)).toBeFocused()
  const nodes = cardOf(page).getByRole('button', { name: '노드', exact: true })
  await nodes.focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await expect(headingOf(page)).toHaveText('노드 2')
  await expect(headingOf(page)).toBeFocused()
  await expect(insideOf(page).locator('.inside-ring')).toHaveCount(1)
})

test.describe('SPEC-017 전체', () => {
  // 끝까지 돌린 뒤 바깥에서 읽은 것
  async function outcome(page: Page, inside: boolean): Promise<string[]> {
    await visit(page, AUTOSCALE)
    await blockNamed(page, 'API 서버').click()
    await expect(cardOf(page)).toBeVisible()
    if (inside) {
      await page.keyboard.press('e')
      await expect(insideOf(page)).toBeFocused()
      await expect(insideOf(page).locator('[data-node]')).toHaveCount(1)
    }
    await page.getByRole('radio', { name: '16배' }).check()
    const finished = page.getByRole('button', { name: '끝 값으로 이어 가기' })
    await expect(async () => {
      await page.clock.runFor(2000)
      await expect(finished).toBeVisible({ timeout: 1 })
    }).toPass({ intervals: [0], timeout: 60_000 })
    expect(await elapsedSeconds(page)).toBe(300)
    if (inside) {
      await expect(insideOf(page).locator('[data-node][data-ready="true"]')).toHaveCount(3)
      const pods = await podsOf(page).count()
      expect(pods).toBeGreaterThan(3)
      await expect(insideOf(page).locator('[data-pod="running"]')).toHaveCount(pods)
      await page.keyboard.press('e')
      await expect(page.locator('.inside-stage')).toHaveCount(0)
    }
    const blocks = await (await shownBlocksOf(page)).evaluateAll((all) => all.map((block) => block.getAttribute('aria-label') ?? ''))
    return [...blocks, await clusterHeadOf(page).innerText(), await page.getByRole('region', { name: '요약' }).innerText(), await cardOf(page).innerText()]
  }

  test('AC-26 API 서버를 고르고 E 로 들어가 16배로 끝까지 돌리면 노드가 1 → 3, 파드가 모두 Running 이 되고, 나와서 본 결과가 들어가지 않고 돌린 것과 같다', async ({ page, browser, baseURL }) => {
    test.setTimeout(120_000)
    const visited = await outcome(page, true)
    const other = await browser.newContext({ baseURL })
    expect(visited).toEqual(await outcome(await other.newPage(), false))
    await other.close()
  })

  test('AC-11 · AC-27 파드의 찬 높이는 움직이는 값을 보이지 않을 만큼 잘게 끊은 것이고, 프레임마다 바뀌는 값은 파드에 물려주지 않는다', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.goto('/')
    await opened(page)
    await importFile(page, { name: 'large.json', text: serializeArchitecture(largeCluster(), '노드 서른') })
    await expect(blocksOf(page)).toHaveCount(4)
    await enter(page)
    await page.getByRole('radio', { name: '16배' }).check()
    // 한 순간의 값을 같이 읽는다: 맨 바깥의 움직이는 값, 파드가 읽는 값, 파드에서 본 맨 바깥의 값
    const read = () =>
      insideOf(page).evaluate((picture: SVGSVGElement) => {
        const pod = picture.querySelector('[data-pod="running"]')
        if (pod === null) throw new Error('도는 파드가 없다')
        const [outer, inner] = [getComputedStyle(picture), getComputedStyle(pod)]
        return { moving: Number(outer.getPropertyValue('--fill-0')), drawn: Number(inner.getPropertyValue('--fill')), handedDown: inner.getPropertyValue('--fill-0') }
      })
    const start = (await read()).moving
    await expect.poll(async () => (await read()).moving, { timeout: 30_000 }).toBeGreaterThan(start + 0.05)
    const { moving, drawn, handedDown } = await read()
    expect(Math.abs(drawn - moving)).toBeLessThanOrEqual(0.0026)
    expect(drawn / 0.005).toBeCloseTo(Math.round(drawn / 0.005), 5)
    expect(handedDown).toBe('0')
  })

  test('AC-27 노드 30 · 파드 300 을 16배로 돌리며 안을 보는 동안 한 프레임의 일이 16.7ms 안이다', async ({ page }) => {
    test.setTimeout(90_000)
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.goto('/')
    await opened(page)
    await importFile(page, { name: 'large.json', text: serializeArchitecture(largeCluster(), '노드 서른') })
    await expect(blocksOf(page)).toHaveCount(4)
    await enter(page)
    await expect(insideOf(page).locator('[data-node]')).toHaveCount(30)
    await expect(podsOf(page)).toHaveCount(300)
    await openGroup(page, '노드')
    await page.getByRole('radio', { name: '16배' }).check()

    // 찬 높이가 걸음마다 바뀌는 동안을 잰다
    const fill = () => insideOf(page).evaluate((picture: SVGSVGElement) => picture.style.getPropertyValue('--fill-0'))
    const before = await fill()
    const work = await measureFrames(page)
    expect(await fill()).not.toBe(before)
    test.info().annotations.push({ type: '프레임', description: JSON.stringify(work) })
    // 재는 동안 계산이 돌고 있었다(시험이 끝나 멈춘 화면을 재지 않았다)
    const elapsed = await elapsedSeconds(page)
    expect(elapsed).toBeGreaterThan(30)
    expect(elapsed).toBeLessThan(300)
    expect(work.cpu, JSON.stringify(work)).toBeLessThan(FRAME_MS)
  })
})
