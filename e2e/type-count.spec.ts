import { expect, test, type Page } from '@playwright/test'
import { exampleById } from '../src/sim/examples'
import { serializeArchitecture } from '../src/sim/format'
import { regionOutage, twoRegions } from '../src/test/architectures'
import { blockNamed, boxOf, canvasOf, cardBodyOf, cardOf, enterButtonOf, importFile, insideOf, noticeOf, opened, openFromMenu } from './docPage'
import { louder } from './englishPage'
import { ROLLOUT_START, rollingOut } from './rolloutPage'
import { BEFORE_PICK, countText, expectWithin, FIRST_EXAMPLE, FIRST_EXAMPLE_DOWN, FIRST_EXAMPLE_ROLLING, FRAMES, PICKED, TWO_REGIONS, TWO_REGIONS_DOWN, TWO_REGIONS_FULL, TWO_REGIONS_MOVED, TWO_REGIONS_OUTAGE, type Limits } from './typeCount'

// SPEC-014 "글자의 위계와 되풀이": 화면의 글자가 다시 늘면 실패한다. 상한은 스펙의 숫자이고, 넘으면 글자를 줄인다.
// 시계를 멈춰 두고 손으로 넘겨 늘 같은 시각에서 잰다
// Route 53 을 고른 뒤(리전 둘)는 e2e/route53-view.spec.ts 가 같은 상한으로 잰다: 지연 기반 87 · 14, 가중치 88 · 14, 장애 조치 90 · 15(#366)

const elapsedOf = (page: Page) => page.getByRole('timer', { name: '지난 시간' })

// 점검 때의 화면: 1280×720, "자동 확장하는 API". 연 뒤의 알림 한 줄은 저절로 사라진 뒤에 잰다
const openAutoscale = (page: Page): Promise<void> => openExample(page, '자동 확장하는 API')

async function openExample(page: Page, name: string): Promise<void> {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.clock.install({ time: '2026-01-01T00:00:00' })
  await page.goto('/')
  await opened(page)
  await page.clock.pauseAt('2026-01-01T00:10:00')
  await openFromMenu(page, name)
  await expect(blockNamed(page, 'API 서버').first()).toBeVisible()
  await page.mouse.move(640, 640) // 올리면 뜨는 정보가 세어지지 않게 빈 바닥으로
  await page.clock.runFor(10_000)
  await expect(noticeOf(page)).toBeEmpty()
}

async function pickApi(page: Page): Promise<void> {
  await blockNamed(page, 'API 서버').click()
  await expect(cardOf(page)).toBeVisible()
  await page.mouse.move(640, 640)
  await page.clock.runFor(1000)
  await expect(page.getByRole('tooltip')).toHaveCount(0)
}

// 트래픽이 갑자기 늘어 API 서버가 무너지고 노드가 뜨는 중인 때(가장 글자가 많다)
async function runUntilDown(page: Page): Promise<void> {
  await page.getByRole('radio', { name: '16배' }).check()
  await page.clock.runFor(8000)
  await expect(elapsedOf(page)).toHaveText(/^2:/)
  await expect(page.getByRole('region', { name: '요약' }).getByRole('status')).toHaveText('먼저 무너진 곳 API 서버')
  await expect(blockNamed(page, 'API 서버').getByText('늘리는 중')).toBeVisible()
}

test.describe('SPEC-014 글자의 위계와 되풀이', () => {
  test('AC-31 AC-32 AC-33 처음 화면의 글자 조각 60 · 굵은 글씨 16 · 가리는 넓이 12% 를 넘지 않고, API 서버를 고른 뒤 95 · 16 · 32% 를 넘지 않는다', async ({ page }) => {
    await openAutoscale(page)
    expectWithin(await countText(page), BEFORE_PICK, '처음 화면')
    await pickApi(page)
    expectWithin(await countText(page), PICKED, 'API 서버를 고른 뒤')
  })

  // 블록이 여덟이라 캔버스의 숫자가 많다. 굵은 글씨가 상한 16 에 닿아 있다: 카드에 굵은 글씨를 하나만 더해도 여기서 걸린다
  test('SPEC-023 AC-17 처음 열리는 예시 "큐로 나눈 비동기 작업"에서도 API 서버를 고른 뒤 95 · 16 · 32% 를 넘지 않는다', async ({ page }) => {
    await openExample(page, '큐로 나눈 비동기 작업')
    await pickApi(page)
    await expect(cardOf(page).getByRole('button', { name: 'Events', exact: true })).toHaveAttribute('aria-expanded', 'false')
    expectWithin(await countText(page), PICKED, '첫 예시에서 API 서버를 고른 뒤')
  })

  test('AC-31 AC-32 AC-33 먼저 무너진 곳이 생긴 뒤에도 같은 상한을 지킨다', async ({ page }) => {
    await openAutoscale(page)
    await runUntilDown(page)
    expectWithin(await countText(page), BEFORE_PICK, '무너진 뒤')
    await pickApi(page)
    expectWithin(await countText(page), PICKED, '무너진 뒤 API 서버를 고른 때')
  })

  // 기본 요청량에서는 버티는 예시라 다섯 배로 올려 무너뜨린다. 자동 확장이 없어 노드는 늘지 않고, 무너진 뒤로 글자의 수가 바뀌지 않는다(3분까지 초마다 세어 봄)
  test('AC-42 처음 열리는 예시 "큐로 나눈 비동기 작업"의 처음 화면과 먼저 무너진 곳이 생긴 뒤가 이 예시의 상한(글자 조각 61 · 굵은 글씨 12, 무너진 뒤 67 · 13, 가리는 넓이 12%)을 넘지 않는다', async ({ page }) => {
    await openExample(page, '큐로 나눈 비동기 작업')
    expectWithin(await countText(page), FIRST_EXAMPLE, '첫 예시의 처음 화면')
    const { name, architecture } = louder(exampleById('asyncQueue'))
    await importFile(page, { name: '다섯 배.json', text: serializeArchitecture(architecture, name) })
    await page.mouse.move(640, 640)
    await page.clock.runFor(10_000)
    await expect(noticeOf(page)).toBeEmpty()
    await expect(page.getByRole('region', { name: '요약' }).getByRole('status')).toHaveText('먼저 무너진 곳 DB')
    expectWithin(await countText(page), FIRST_EXAMPLE_DOWN, '첫 예시가 무너진 뒤')
  })

  test('SPEC-019 AC-16 리전이 둘인 "두 리전에 나눈 서비스"의 처음 화면과, 장애 조치로 바꿔 주 리전이 무너진 뒤가 리전 둘의 상한을 넘지 않는다', async ({ page }) => {
    await openExample(page, '두 리전에 나눈 서비스')
    expectWithin(await countText(page), TWO_REGIONS, '처음 화면')
    await blockNamed(page, 'Route 53').click()
    await cardOf(page).getByRole('combobox', { name: '정책' }).selectOption({ label: '장애 조치' })
    await page.keyboard.press('Escape')
    await expect(cardOf(page)).toHaveCount(0)
    await page.mouse.move(640, 640)
    await page.clock.runFor(20_000)
    await expect(page.getByRole('region', { name: '요약' }).getByRole('status')).toHaveText('먼저 무너진 곳 DB')
    expectWithin(await countText(page), TWO_REGIONS_DOWN, '주 리전이 무너진 뒤')
  })

  test('SPEC-020 AC-12 리전이 멈춘 동안에도 리전 둘의 글자가 늘지 않는다: "장애"는 이름표와 한 조각이고, 판정 전과 다 넘어간 뒤가 상한을 넘지 않는다', async ({ page }) => {
    await openExample(page, '두 리전에 나눈 서비스')
    await importFile(page, { name: '장애.json', text: serializeArchitecture(regionOutage(), '두 리전에 나눈 서비스') })
    await page.mouse.move(640, 640)
    await page.clock.runFor(10_000)
    await expect(noticeOf(page)).toBeEmpty()
    expectWithin(await countText(page), TWO_REGIONS, '장애가 시작하기 전')
    await page.getByRole('radio', { name: '16배' }).check()
    await page.clock.runFor(4000)
    await expect(elapsedOf(page)).toHaveText(/^1:/)
    await expect(canvasOf(page).getByRole('button', { name: /^리전 ap-northeast-2 .* 장애$/ })).toBeVisible()
    expectWithin(await countText(page), TWO_REGIONS_OUTAGE, '판정 전')
    await page.clock.runFor(9500)
    await expect(elapsedOf(page)).toHaveText(/^3:[3-5]/)
    expectWithin(await countText(page), TWO_REGIONS_MOVED, '다 넘어간 뒤')
  })

  test('SPEC-020 AC-17 "리전 하나가 죽는 서비스"의 처음 화면은 여덟째와 글자 수가 같고, 판정 전과 버지니아가 넘친 동안과 끝까지 돌린 뒤가 리전 둘의 상한을 넘지 않는다', async ({ page }) => {
    await openExample(page, '리전 하나가 죽는 서비스')
    const answer = page.getByRole('region', { name: '요약' }).getByRole('status')
    expectWithin(await countText(page), TWO_REGIONS, '처음 화면')
    await page.getByRole('radio', { name: '16배' }).check()
    await page.clock.runFor(4000)
    await expect(answer).toHaveText('리전 장애 서울')
    expectWithin(await countText(page), TWO_REGIONS_OUTAGE, '판정 전')
    // 넘어가는 동안 요약의 값과 배지가 계속 바뀐다. 넘치기 전부터 버티게 된 뒤까지(3:00 ~ 4:00) 0.2초마다 센다
    await page.clock.runFor(7000)
    const answers = new Set<string | null>()
    for (let count = 0; count < 20; count += 1) {
      await page.clock.runFor(200)
      const text = await answer.textContent()
      answers.add(text)
      expectWithin(await countText(page), TWO_REGIONS_FULL, `${await elapsedOf(page).textContent()} ${text}`)
    }
    expect([...answers]).toEqual(['리전 장애 서울', '먼저 무너진 곳 API 서버'])
    await expect(answer).toHaveText('리전 장애 서울')
    await page.clock.runFor(4000)
    await expect(elapsedOf(page)).toHaveText(/^5:/) // 모양이 "일정"이라 시험 끝에서 멈추지 않는다
    await expect(noticeOf(page)).toBeEmpty()
    await expect(answer).toHaveText('리전 장애 서울')
    expectWithin(await countText(page), TWO_REGIONS_OUTAGE, '끝까지 돌린 뒤')
  })

  test('SPEC-024 AC-19 "배포하는 동안의 서비스"의 처음 화면과 배포로 넘친 동안, API 서버를 고른 뒤와 배포가 끝난 뒤가 상한을 넘지 않는다', async ({ page }) => {
    await openExample(page, '배포하는 동안의 서비스')
    const restart = page.getByRole('button', { name: '처음부터', exact: true })
    expectWithin(await countText(page), BEFORE_PICK, '처음 화면')
    await restart.click()
    await page.mouse.move(640, 640)
    await page.clock.runFor(100_000)
    await expect(page.getByRole('region', { name: '요약' }).getByRole('status')).toHaveText('먼저 무너진 곳 API 서버')
    expectWithin(await countText(page), BEFORE_PICK, '배포로 넘친 동안')
    await pickApi(page)
    expectWithin(await countText(page), PICKED, '넘친 동안 API 서버를 고른 때')
    await page.clock.runFor(60_000)
    expectWithin(await countText(page), PICKED, '배포가 끝난 뒤')
  })

  // 따로 세는 것이 틀의 글자뿐인지: 다른 글자가 여기에 섞이면 상한을 빠져나간다
  test('SPEC-016 AC-25 상한과 따로 세는 것은 틀의 이름표 여섯과 영역 이름 셋뿐이고, 고르거나 노드가 늘어도 그대로다', async ({ page }) => {
    const NAMES = ['2a', '2b', '2c', 'VPC', '가용 영역 2a · 2b · 2c', '데이터 서브넷', '리전 ap-northeast-2', '퍼블릭 서브넷', '프라이빗 서브넷'].sort()
    const frameTexts = async () => (await countText(page)).pieces.filter(({ region }) => region === FRAMES).map(({ text }) => text).sort()
    await openAutoscale(page)
    expect(await frameTexts()).toEqual(NAMES)
    expectWithin(await countText(page), BEFORE_PICK, '처음 화면')
    await pickApi(page)
    expectWithin(await countText(page), PICKED, 'API 서버를 고른 뒤')
    await runUntilDown(page)
    expect((await countText(page)).pieces.filter(({ region, bold }) => region === FRAMES && bold)).toEqual([])
    await page.keyboard.press('Escape')
    await expect(cardOf(page)).toHaveCount(0)
    expect(await frameTexts()).toEqual(NAMES)
  })

  test('SPEC-018 리전이나 사용자를 고른 뒤에도 고른 뒤의 상한을 지킨다', async ({ page }) => {
    await openAutoscale(page)
    const floor = async () => {
      await page.mouse.move(640, 640)
      await expect(page.getByRole('tooltip')).toHaveCount(0)
    }
    await canvasOf(page).getByRole('button', { name: '리전 ap-northeast-2', exact: true }).click()
    await expect(cardOf(page).getByRole('heading', { name: '서울' })).toBeVisible()
    await floor()
    expectWithin(await countText(page), PICKED, '리전을 고른 뒤')
    await page.keyboard.press('Escape')
    await blockNamed(page, '사용자').click()
    await expect(cardOf(page).getByRole('combobox', { name: '위치' })).toBeVisible()
    await floor()
    expectWithin(await countText(page), PICKED, '사용자를 고른 뒤')
  })

  // 틀의 글자는 리전마다 아홉이라 하나인 문서의 아홉과 견주지 않고 뺀다(e2e/regions.spec.ts 가 센다)
  test('SPEC-018 리전이 둘인 문서에서도 사용자를 고른 뒤의 상한을 지킨다', async ({ page }) => {
    await openAutoscale(page)
    await importFile(page, { name: '둘.json', text: serializeArchitecture(twoRegions(), '둘') })
    await blockNamed(page, '한국 사용자').click()
    await expect(cardOf(page).getByRole('combobox', { name: '위치' })).toBeVisible()
    await page.mouse.move(640, 650)
    await page.clock.runFor(10_000)
    await expect(page.getByRole('tooltip')).toHaveCount(0)
    const { pieces, covered } = await countText(page)
    const counted = pieces.filter(({ region }) => region !== FRAMES)
    test.info().annotations.push({ type: '글자 조각 · 굵은 글씨', description: `${counted.length} · ${counted.filter(({ bold }) => bold).length}` })
    expectWithin({ pieces: counted, covered }, PICKED, '리전이 둘인 문서에서 사용자를 고른 뒤')
  })

  test('SPEC-017 클러스터 안은 늘 카드가 떠 있어 고른 뒤의 상한을 쓴다: 클러스터 · 노드 · Deployment 를 고른 때, 들어간 직후와 무너진 뒤', async ({ page }) => {
    // 그림에서 눌러 고르고 센다. 그림 안에는 역할이 없어 data 속성으로 찾는다
    const countPicks = async (when: string): Promise<void> => {
      await enterButtonOf(page).click()
      await expect(insideOf(page)).toBeFocused()
      // 들어가는 움직임이 끝나야 그림이 창 전체에서 눌린다
      await expect.poll(() => page.evaluate(() => document.querySelector('.inside-stage')?.getAnimations().length)).toBe(0)
      const count = async (picked: string): Promise<void> => {
        await page.mouse.move(1100, 110) // 올리면 뜨는 정보가 세어지지 않게 빈 바닥으로
        await expect(page.getByRole('tooltip')).toHaveCount(0)
        expectWithin(await countText(page), PICKED, `${when}, ${picked}`)
      }
      await expect(cardOf(page).getByRole('heading')).toHaveText('EKS 클러스터')
      await count('클러스터를 고른 때')
      const name = await boxOf(insideOf(page).getByText('노드 1', { exact: true }))
      await page.mouse.click(name.x + name.width / 2, name.y + name.height / 2)
      await expect(cardOf(page).getByRole('heading')).toHaveText('노드 1')
      await count('노드를 고른 때')
      const pod = await boxOf(insideOf(page).locator('[data-pod]').first())
      await page.mouse.click(pod.x + pod.width / 2, pod.y + pod.height / 4)
      await expect(cardOf(page).getByRole('textbox', { name: '이름' })).toHaveValue('API 서버')
      await count('Deployment 를 고른 때')
    }
    await openAutoscale(page)
    await countPicks('클러스터 안')
    await page.keyboard.press('e')
    await runUntilDown(page)
    await countPicks('무너진 뒤의 클러스터 안')
  })

  test('SPEC-015 바꾼 흔적이 떠 있는 동안에는 이름표 셋까지만 는다', async ({ page }) => {
    await openAutoscale(page)
    const before = (await countText(page)).pieces.length
    // 맨 앞의 연결을 지웠다 되돌리면 뒤의 길이 모두 달라진 것이 된다
    const line = canvasOf(page).getByRole('img', { name: /^호출: 사용자에서 ALB까지/ }).getByTestId('connection')
    const { x, y, width, height } = await boxOf(line)
    await page.mouse.click(x + width / 2, y + height / 2)
    await expect(cardOf(page)).toBeVisible()
    await page.keyboard.press('Delete')
    await expect(cardOf(page)).toHaveCount(0)
    await page.getByRole('button', { name: '되돌리기' }).click()
    await page.mouse.move(640, 640)
    await expect(page.getByRole('tooltip')).toHaveCount(0)
    const labels = await canvasOf(page).getByRole('img', { name: / → / }).count()
    expect(labels).toBeGreaterThan(0)
    expect(labels).toBeLessThanOrEqual(3)
    const count = await countText(page)
    test.info().annotations.push({ type: '글자 조각(평소 → 흔적이 떠 있는 동안)', description: `${before} → ${count.pieces.length}` })
    expect(count.pieces.length).toBeLessThanOrEqual(before + labels)
    expectWithin(count, { ...BEFORE_PICK, pieces: BEFORE_PICK.pieces + 3 }, '흔적이 떠 있는 동안')
  })

  test('무너진 뒤 API 서버를 고르면 카드의 첫 설정 칸인 replicas 까지 스크롤 없이 다 보인다', async ({ page }) => {
    await openAutoscale(page)
    await runUntilDown(page)
    await pickApi(page)
    const [body, field] = [await boxOf(cardBodyOf(page)), await boxOf(cardOf(page).getByRole('textbox', { name: 'replicas' }))]
    expect(await cardBodyOf(page).evaluate((element) => element.scrollTop)).toBe(0)
    expect(field.y + field.height).toBeLessThanOrEqual(body.y + body.height - 8)
  })

  test('조작 조각에서 고른 빠르기는 글자 색 말고 옅은 면으로도 갈리고 굵지 않다', async ({ page }) => {
    await openAutoscale(page)
    await page.mouse.move(640, 400)
    const looks = await page.getByRole('region', { name: '조작', exact: true }).getByRole('radio').evaluateAll((radios) =>
      radios.map((radio) => {
        const option = radio.parentElement ?? radio
        const { color, fontWeight } = getComputedStyle(option)
        return { backgroundColor: getComputedStyle(option, '::before').backgroundColor, color, fontWeight }
      }),
    )
    const [picked, ...others] = looks
    expect(others).toHaveLength(2)
    for (const other of others) {
      expect(other.backgroundColor).not.toBe(picked.backgroundColor)
      expect(other.color).not.toBe(picked.color)
      expect(other.fontWeight).toBe(picked.fontWeight)
    }
  })

  // 배지는 상태 배지의 자리이고, 카드에는 접힌 한 줄이 바뀔 뿐이다. 카드에서 느는 것은 그래프의 "배포" 하나다
  for (const id of ['asyncQueue', 'autoscaleApi'] as const) {
    test(`SPEC-024 AC-19 "${exampleById(id).name}"에서 배포하는 동안 API 서버를 고른 뒤와 끝난 뒤가 95 · 16 · 32% 를 넘지 않고, 처음 화면에는 배지와 뜨는 중인 노드의 수만 는다`, async ({ page }) => {
      const { name, architecture } = rollingOut(exampleById(id))
      await openExample(page, '자동 확장하는 API')
      await importFile(page, { name: '배포.json', text: serializeArchitecture(architecture, name) })
      const count = async (limits: Limits, when: string): Promise<number> => {
        await page.mouse.move(640, 640)
        await page.clock.runFor(100)
        await expect(page.getByRole('tooltip')).toHaveCount(0)
        const { pieces, covered } = await countText(page)
        const counted = pieces.filter(({ region }) => region !== FRAMES)
        test.info().annotations.push({ type: when, description: `글자 조각 ${counted.length} · 굵은 글씨 ${counted.filter(({ bold }) => bold).length}` })
        expectWithin({ pieces, covered }, limits, when)
        return counted.length
      }
      // "큐로 나눈 비동기 작업"은 블록이 여덟이라 제 상한과 견준다(SPEC-014 AC-42)
      const [beforePick, rolling] = id === 'autoscaleApi' ? [BEFORE_PICK, BEFORE_PICK] : [FIRST_EXAMPLE, FIRST_EXAMPLE_ROLLING]
      await page.clock.runFor(5000) // 알림이 사라진 뒤에 처음부터
      await expect(noticeOf(page)).toBeEmpty()
      await page.getByRole('button', { name: '처음부터' }).click()
      const before = await count(beforePick, '배포 전의 처음 화면')
      await page.clock.runFor((ROLLOUT_START + 5) * 1000)
      await expect(blockNamed(page, 'API 서버').getByText('배포 중')).toBeVisible()
      expect(await count(rolling, '배포 중의 처음 화면')).toBeLessThanOrEqual(before + 2)
      await pickApi(page)
      await expect(cardOf(page).getByRole('button', { name: '배포', exact: true })).toHaveAccessibleDescription(/^배포 중 · 새 버전 /)
      await count(PICKED, '배포 중에 API 서버를 고른 뒤')
      await page.getByRole('radio', { name: '16배' }).check()
      await page.clock.runFor(17_000)
      await expect(cardOf(page).getByRole('button', { name: '배포', exact: true })).toHaveAccessibleDescription('0:05 · 25% · 25%')
      await count(PICKED, '배포가 끝난 뒤')
    })
  }
})
