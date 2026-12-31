import { expect, test, type Page } from '@playwright/test'
import { exampleById, type ExampleId } from '../src/sim/examples'
import { blockNamed, canvasOf } from './docPage'
import { louder, openEnglishExample } from './englishPage'
import { ROLLOUT_START, rollingOut } from './rolloutPage'
import { BEFORE_PICK, countText, expectWithin, FIRST_EXAMPLE, FIRST_EXAMPLE_DOWN, FIRST_EXAMPLE_ROLLING, inEnglish, PICKED, TWO_REGIONS, TWO_REGIONS_DOWN, TWO_REGIONS_FULL, TWO_REGIONS_OUTAGE, type Limits } from './typeCount'

// SPEC-021 AC-18 영어 화면의 글자 조각 · 굵은 글씨 · 틀의 글자 · 가리는 넓이. 상한은 한국어 화면(type-count.spec.ts)의 것이고 가리는 넓이만 13% 다: 넘으면 상한이 아니라 조각의 가장 넓은 폭(--piece-*-w-en)을 줄인다

const answerOf = (page: Page) => page.getByRole('region', { name: 'Summary' }).getByRole('status')
const elapsedOf = (page: Page) => page.getByRole('timer', { name: 'Elapsed time' })
const cardOf = (page: Page) => page.getByRole('region', { name: 'Selection' })

async function open(page: Page, id: ExampleId): Promise<void> {
  await openEnglishExample(page, exampleById(id, 'en'))
  await page.getByRole('button', { name: 'Restart' }).click()
  await page.mouse.move(640, 640)
}

async function expectCount(page: Page, limits: Limits, when: string): Promise<void> {
  const count = await countText(page)
  const counted = count.pieces.filter(({ region }) => region !== '구성도 틀')
  const covered = Object.values(count.covered).reduce((sum, value) => sum + value, 0)
  test.info().annotations.push({ type: when, description: `글자 조각 ${counted.length} · 굵은 글씨 ${counted.filter(({ bold }) => bold).length} · 가리는 넓이 ${covered.toFixed(2)}%` })
  expectWithin(count, inEnglish(limits), when)
}

test.describe('SPEC-021 영어 화면의 글자 세기', () => {
  test('AC-18 "Autoscaling API"의 처음 화면과 무너진 뒤, API 서버를 고른 뒤가 상한(가리는 넓이는 13%)을 넘지 않는다', async ({ page }) => {
    await open(page, 'autoscaleApi')
    await expectCount(page, BEFORE_PICK, '처음 화면')
    await page.getByRole('radio', { name: '16×' }).check()
    await page.clock.runFor(8000)
    await expect(answerOf(page)).toHaveText('Bottleneck API server')
    await expect(blockNamed(page, 'API server').getByText('Scaling up')).toBeVisible()
    await expectCount(page, BEFORE_PICK, '무너진 뒤')
    await blockNamed(page, 'API server').click()
    await expect(cardOf(page)).toBeVisible()
    await page.mouse.move(640, 640)
    await page.clock.runFor(1000)
    await expect(page.getByRole('tooltip')).toHaveCount(0)
    await expectCount(page, PICKED, '무너진 뒤 API 서버를 고른 때')
  })

  test('SPEC-014 AC-42 처음 열리는 예시 "Async jobs behind a queue"의 처음 화면과 먼저 무너진 곳이 생긴 뒤가 이 예시의 상한(가리는 넓이는 13%)을 넘지 않는다', async ({ page }) => {
    // 처음 화면의 글자는 요청량과 상관없이 같다. 기본 요청량에서는 버티는 예시라 다섯 배로 올려 무너뜨린다
    await openEnglishExample(page, louder(exampleById('asyncQueue', 'en')))
    await page.getByRole('button', { name: 'Restart' }).click()
    await page.mouse.move(640, 640)
    await expectCount(page, FIRST_EXAMPLE, '첫 예시의 처음 화면')
    await page.clock.runFor(10_000)
    await expect(answerOf(page)).toHaveText('Bottleneck DB')
    await expectCount(page, FIRST_EXAMPLE_DOWN, '첫 예시가 무너진 뒤')
  })

  test('AC-18 "Service across two regions"의 처음 화면과, 장애 조치로 바꿔 주 리전이 무너진 뒤가 리전 둘의 상한을 넘지 않는다', async ({ page }) => {
    await open(page, 'twoRegions')
    await expectCount(page, TWO_REGIONS, '처음 화면')
    await blockNamed(page, 'Route 53').click()
    await cardOf(page).getByRole('combobox', { name: 'Routing policy' }).selectOption({ label: 'Failover' })
    await page.keyboard.press('Escape')
    await expect(cardOf(page)).toHaveCount(0)
    await page.mouse.move(640, 640)
    await page.clock.runFor(20_000)
    await expect(answerOf(page)).toHaveText('Bottleneck DB')
    await expectCount(page, TWO_REGIONS_DOWN, '주 리전이 무너진 뒤')
  })

  test('AC-18 "Service that loses a region"의 처음부터 끝까지 리전 둘의 상한을 넘지 않는다', async ({ page }) => {
    await open(page, 'regionOutage')
    await expectCount(page, TWO_REGIONS, '처음 화면')
    await page.getByRole('radio', { name: '16×' }).check()
    await page.clock.runFor(4000)
    await expect(answerOf(page)).toHaveText('Region outage: Seoul')
    await expectCount(page, TWO_REGIONS_OUTAGE, '판정 전')
    await page.clock.runFor(7000)
    const answers = new Set<string | null>()
    for (let count = 0; count < 20; count += 1) {
      await page.clock.runFor(200)
      const text = await answerOf(page).textContent()
      answers.add(text)
      expectWithin(await countText(page), inEnglish(TWO_REGIONS_FULL), `${await elapsedOf(page).textContent()} ${text}`)
    }
    expect([...answers]).toEqual(['Region outage: Seoul', 'Bottleneck API server'])
    await page.clock.runFor(4000)
    await expectCount(page, TWO_REGIONS_OUTAGE, '끝까지 돌린 뒤')
    await expect(canvasOf(page).getByRole('button', { name: /^Region ap-northeast-2 .* Outage$/ })).toBeVisible()
  })

  test('AC-18 시험이 끝나 멈춤 단추가 길어지고 조각 셋이 저마다 가장 넓어져도 가리는 넓이가 13% 를 넘지 않는다', async ({ page }) => {
    const example = exampleById('memoryWorker', 'en')
    const { architecture } = example
    const elements = architecture.elements.map((element) => ({ ...element, name: `${element.name} with a very long name that never fits` }))
    await openEnglishExample(page, louder({ ...example, architecture: { ...architecture, elements } }))
    await page.getByRole('radio', { name: '16×' }).check()
    await page.clock.runFor(25_000)
    await expect(page.getByRole('button', { name: 'Continue at final rate' })).toBeVisible()
    await expect(answerOf(page)).toHaveText(/^Bottleneck /)
    await page.mouse.move(640, 640)
    await expectCount(page, BEFORE_PICK, '끝난 뒤')
  })

  // 첫 예시의 처음 화면은 블록이 여덟이라 제 상한과 견준다(SPEC-014 AC-42)
  for (const id of ['autoscaleApi', 'asyncQueue'] as const) {
    test(`SPEC-024 AC-19 "${exampleById(id, 'en').name}"에서 배포하는 동안의 처음 화면과 API 서버를 고른 뒤가 상한(가리는 넓이는 13%)을 넘지 않는다`, async ({ page }) => {
      await openEnglishExample(page, rollingOut(exampleById(id, 'en')))
      await page.getByRole('button', { name: 'Restart' }).click()
      await page.mouse.move(640, 640)
      await page.clock.runFor((ROLLOUT_START + 5) * 1000)
      await expect(blockNamed(page, 'API server').getByText('Rolling out')).toBeVisible()
      await expectCount(page, id === 'autoscaleApi' ? BEFORE_PICK : FIRST_EXAMPLE_ROLLING, '배포 중의 처음 화면')
      await blockNamed(page, 'API server').click()
      await expect(cardOf(page).getByRole('button', { name: 'Rollout', exact: true })).toHaveAccessibleDescription(/^Rolling out · New version /)
      await page.mouse.move(640, 640)
      await page.clock.runFor(1000)
      await expect(page.getByRole('tooltip')).toHaveCount(0)
      await expectCount(page, PICKED, '배포 중에 API 서버를 고른 뒤')
    })
  }
})
