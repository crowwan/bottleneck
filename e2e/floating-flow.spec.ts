import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { blockNamed, blocksOf, boxOf, cardOf, elapsedSeconds, elementGraphOf, importFile, nameButtonOf, opened, openFromMenu, openGraph, openGroup, overviewOf } from './docPage'
import { FRAME_MS, measureFrames } from './frameMeter'

// SPEC-014 의 전체: 뜬 화면 틀을 한 번에 지나가는 흐름과, 큰 구성에서 카드와 그래프 판을 연 채의 프레임

const AUTOSCALE = '자동 확장하는 API'

test.describe('SPEC-014 뜬 화면 틀 — 전체', () => {
  test('AC-37 예시를 열어 API 서버를 고르고, 카드에서 replicas 를 바꾸고, 클러스터 묶음과 그래프 판을 펼쳐 끝까지 돌린 뒤 새로 고쳐도 구성이 남는다', async ({ page }) => {
    test.setTimeout(90_000)
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.goto('/')
    await opened(page)
    await openFromMenu(page, AUTOSCALE)
    await blockNamed(page, 'API 서버').click()

    const replicas = cardOf(page).getByRole('textbox', { name: 'replicas' })
    await expect(replicas).toHaveValue('3')
    await replicas.fill('5')
    await replicas.press('Enter')
    await expect(replicas).toHaveValue('5')
    await openGroup(page, '클러스터')
    const cluster = cardOf(page).getByRole('img', { name: /^EKS 클러스터\. / })
    await expect(cluster).toBeVisible()
    await openGraph(page)
    await expect(overviewOf(page)).toBeVisible()

    await page.getByRole('radio', { name: '16배' }).check()
    await expect.poll(() => elapsedSeconds(page), { timeout: 60_000 }).toBe(300)
    await expect(page.getByRole('button', { name: '끝 값으로 이어 가기' })).toBeVisible()
    // 끝까지 돌린 뒤에도 고른 것 · 카드 · 두 그래프가 그대로 있다
    await expect(blockNamed(page, 'API 서버')).toHaveAccessibleName(/, 고름$/)
    await expect(cluster).toBeVisible()
    await expect(elementGraphOf(page)).toBeVisible()
    await expect(cardOf(page).getByText(/^못 따라간 동안 /)).toBeVisible()
    // 카드는 펼친 판 위에서 멈춘다
    const [card, sheet] = [await boxOf(cardOf(page)), await boxOf(page.getByRole('region', { name: '그래프', exact: true }))]
    expect(card.y + card.height).toBeLessThan(sheet.y)

    await page.reload()
    await expect(nameButtonOf(page)).toHaveAccessibleName(AUTOSCALE)
    // 고른 것과 그래프 판의 펼침은 저장하지 않고, 구성(바꾼 replicas)은 남는다
    await expect(blocksOf(page)).toHaveCount(4)
    await expect(cardOf(page)).toHaveCount(0)
    await expect(overviewOf(page)).toHaveCount(0)
    await blockNamed(page, 'API 서버').click()
    await expect(replicas).toHaveValue('5')
  })

  test('AC-38 요소 30개의 구성을 16배로 돌리며 카드와 그래프 판을 연 채 한 프레임의 일이 16.7ms 안이다', async ({ page }) => {
    test.setTimeout(90_000)
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.goto('/')
    await opened(page)
    await importFile(page, { name: 'thirty-elements.json', text: await readFile('docs/qa/thirty-elements.json', 'utf8') })
    await expect(blocksOf(page)).toHaveCount(30)
    await blockNamed(page, 'API 서버 1').click()
    await expect(elementGraphOf(page)).toBeVisible()
    await openGroup(page, '클러스터')
    await openGraph(page)
    await page.getByRole('radio', { name: '16배' }).check()

    const work = await measureFrames(page)
    test.info().annotations.push({ type: '프레임', description: JSON.stringify(work) })
    // 재는 동안 계산이 돌고 있었다(시험이 끝나 멈춘 화면을 재지 않았다)
    const elapsed = await elapsedSeconds(page)
    expect(elapsed).toBeGreaterThan(30)
    expect(elapsed).toBeLessThan(300)
    expect(work.cpu, JSON.stringify(work)).toBeLessThan(FRAME_MS)
  })
})
