import { expect, test, type Locator } from '@playwright/test'
import { examplesIn } from '../src/sim/examples'
import { koreanLeft } from '../src/test/koreanLeft'
import { canvasOf } from './docPage'
import { louder, openEnglishExample } from './englishPage'

// SPEC-021 AC-9 영어로 연 예시 아홉의 캔버스 · 무너진 뒤 · 올리면 뜨는 정보 · 그래프 판 · 클러스터의 안쪽 화면에 한글이 없다.
// 멈춘 채로 바꾸는 것은 src/AppLanguageCanvas.test.tsx
// 영어 이름의 예시로 열어 빼는 것이 없다. 카드와 조각은 e2e/language-cards.spec.ts

async function expectNoKorean(area: Locator, what: string): Promise<void> {
  expect(await area.evaluate(koreanLeft), what).toEqual([])
}

for (const example of examplesIn('en').map(louder)) {
  test(`SPEC-021 AC-9 영어로 연 "${example.name}"의 캔버스 · 무너진 뒤 · 뜨는 정보 · 그래프 · 클러스터의 안에 한글이 없다`, async ({ page }) => {
    await openEnglishExample(page, example)
    const canvas = canvasOf(page)
    await expectNoKorean(canvas, '처음 화면')

    await page.getByRole('radio').last().check() // 가장 빠르게(16배)
    // 계산의 2분 반을 넘긴다: 예시마다 무너진 것이나 리전 장애가 있다
    const down = canvas.getByRole('group', { name: /, (Bottleneck|Region outage|Scaling up|Backlogged), / })
    let everDown = false // 늘어나는 예시는 무너졌다가 돌아온다
    for (let half = 0; half < 20; half += 1) {
      await page.clock.runFor(500)
      everDown ||= (await down.count()) > 0
      await expectNoKorean(canvas, `도는 중 ${half}`)
    }

    expect((await page.getByRole('timer').first().textContent()) ?? '').toMatch(/^2:[3-5]\d/)
    expect(everDown).toBe(true)
    await expectNoKorean(page.locator('body'), '무너진 뒤의 화면 전체')

    const tip = page.locator('.tip-layer')
    const blocks = canvas.getByRole('group')
    for (let index = 0; index < example.architecture.elements.length; index += 1) {
      await blocks.nth(index).focus()
      await expectNoKorean(tip, `요소 ${index} 의 정보`)
    }
    for (const line of await canvas.getByTestId('connection').all()) {
      await line.dispatchEvent('pointermove', { pointerType: 'mouse', clientX: 600, clientY: 300 })
      await expect(tip.locator('.element-tip-lines')).toBeVisible()
      await expectNoKorean(tip, '연결의 정보')
    }

    // 틀의 글자(이름표 · 영역 띠)에 뜨는 뜻 한 줄
    const words = canvas.locator('.frame-word')
    expect(await words.count()).toBeGreaterThan(0)
    for (const word of await words.all()) {
      await word.focus()
      await expect(word).toHaveAttribute('aria-describedby')
      await expectNoKorean(page.locator('.tip-line'), '틀의 뜻 한 줄')
    }

    await page.getByRole('button', { name: 'Graph', exact: true }).click()
    const graph = page.getByRole('img', { name: 'Traffic and response time over time' })
    await graph.hover({ position: { x: 60, y: 40 } })
    await expectNoKorean(page.locator('.sheet[data-place="graph"]'), '그래프 판')

    for (const enter of (await canvas.getByRole('button', { name: /^Enter cluster/ }).all()).slice(0, 1)) {
      await enter.click()
      const inside = page.locator('.inside-stage')
      await expect(inside.getByRole('img', { name: /EKS cluster\. Nodes \d/ })).toBeVisible()
      await expectNoKorean(inside, '클러스터의 안')
      await expect(page.getByRole('button', { name: 'Back to diagram' })).toBeVisible()
    }
  })
}
