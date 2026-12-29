import { expect, test, type Locator, type Page } from '@playwright/test'
import { canvasOf, blocksOf, blockNamed, nameButtonOf, menuOf, rowOf, noticeOf, boxOf, elapsedSeconds, opened, openFromMenu, openTraffic } from './docPage'

// SPEC-004 이름 메뉴와 예시 열기: 실제 배치(메뉴의 자리·말줄임·위 줄 한 줄), 키보드, 새로 고침으로 본다
// (AC-8·10·11·12·13·14·15·16·21·28·29·30). 테스트마다 새 컨텍스트라 저장소가 비어 있는 데서 시작한다

// 헤드리스는 스크롤바를 숨긴다. 메뉴가 넘칠 때의 스크롤바까지 보려고 켠다(cluster-size.spec.ts 와 같다)
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } })

const FIRST_NAME = '큐로 나눈 비동기 작업'
const AUTOSCALE_NAME = '자동 확장하는 API'
const IDLE_NAME = '쉬다가 깨어나는 워커'
const SHARED_NAME = '노드를 나눠 쓰는 API 와 워커'
const MEMORY_NAME = '메모리가 먼저 차는 워커'
const REGIONS_NAME = '두 리전에 나눈 서비스'
const OUTAGE_NAME = '리전 하나가 죽는 서비스'
const ROLLOUT_NAME = '배포하는 동안의 서비스'
const LONG_NAME = '결제 서버와 주문 처리와 알림 발송과 정산 배치와 검색 색인과 추천 계산과 쿠폰 발급과 리뷰 모음을 모두 담은 아주아주 긴 이름의 아키텍처'
const EDGE = 8 // --tip-edge

// 예시 열: 이름, 요소 수, 연결 수, 처음 트래픽(슬라이더 끝은 4배) — SPEC-004 "예시 셋" 표, SPEC-005 "예시 넷째", SPEC-008·SPEC-010·SPEC-012 "예시", SPEC-019 "예시 여덟째", SPEC-020 "예시 아홉째", SPEC-024 "예시 열째"(슬라이더는 첫 사용자의 것).
// 여는 순서다(메뉴의 순서가 아니다). 처음 방문의 것을 마지막에 둔다
const EXAMPLES: readonly { name: string; elements: number; connections: number; traffic: number; user?: string }[] = [
  { name: 'API 서버 + DB', elements: 4, connections: 3, traffic: 200 },
  { name: '캐시를 둔 API', elements: 5, connections: 4, traffic: 500 },
  { name: AUTOSCALE_NAME, elements: 4, connections: 3, traffic: 600 },
  { name: IDLE_NAME, elements: 5, connections: 4, traffic: 300 },
  { name: SHARED_NAME, elements: 5, connections: 4, traffic: 500 },
  { name: MEMORY_NAME, elements: 4, connections: 3, traffic: 1000 },
  { name: REGIONS_NAME, elements: 9, connections: 8, traffic: 300, user: '한국 사용자' },
  { name: OUTAGE_NAME, elements: 9, connections: 8, traffic: 300, user: '한국 사용자' },
  { name: ROLLOUT_NAME, elements: 4, connections: 3, traffic: 650 },
  { name: FIRST_NAME, elements: 8, connections: 7, traffic: 500 },
]

function sliderOf(page: Page, user = '사용자'): Locator {
  return page.getByRole('slider', { name: `${user} 트래픽`, exact: true })
}

// 이름 칸에 이름을 넣고 Enter
async function rename(page: Page, name: string): Promise<void> {
  await nameButtonOf(page).click()
  const field = menuOf(page).getByRole('textbox', { name: '이름' })
  await field.fill(name)
  await field.press('Enter')
}

// 줄이 가장 많을 때: 트래픽을 바꾼 뒤 다른 것을 열어 방금 것 줄을 만든다
async function openFullMenu(page: Page, size: { width: number; height: number }): Promise<void> {
  await page.setViewportSize(size)
  await page.goto('/')
  await opened(page)
  await sliderOf(page).press('ArrowRight')
  await openFromMenu(page, AUTOSCALE_NAME)
  await nameButtonOf(page).click()
  await expect(menuOf(page).getByRole('button', { name: '방금 것 되살리기' })).toBeVisible()
  const menu = await boxOf(menuOf(page))
  expect(menu.y + menu.height).toBeLessThanOrEqual(size.height - EDGE + 0.5)
}
const overflowOf = (page: Page): Promise<number> => menuOf(page).evaluate((element) => element.scrollHeight - element.clientHeight)

test.describe('SPEC-004 이름 메뉴와 예시 열기', () => {
  test('AC-16·28·29 예시 열을 차례로 열면 각 구성대로 열리고, 지난 시간은 처음부터·되돌리기는 꺼짐·슬라이더 끝은 처음 값의 4배다', async ({ page }) => {
    await page.goto('/')
    await opened(page)
    await page.getByRole('group', { name: '요소 놓기' }).getByRole('button', { name: '컴퓨트' }).click()
    await expect(page.getByRole('button', { name: '되돌리기' })).toBeEnabled()

    // 마지막은 처음 방문의 것과 같은 예시라, 고친 문서에서 고르면 처음 값으로 다시 열린다
    for (const example of EXAMPLES) {
      await expect.poll(() => elapsedSeconds(page)).toBeGreaterThanOrEqual(2)
      await openFromMenu(page, example.name)

      await expect(menuOf(page)).toHaveCount(0)
      await expect(nameButtonOf(page)).toHaveAccessibleName(example.name)
      await expect.poll(() => blocksOf(page).count()).toBe(example.elements)
      await expect(canvasOf(page).getByRole('img', { name: /^(호출|넣기|꺼내기):/ })).toHaveCount(example.connections)
      expect(await elapsedSeconds(page)).toBeLessThan(2)
      await expect(page.getByRole('button', { name: '되돌리기' })).toBeDisabled()
      await expect(sliderOf(page, example.user)).toHaveValue(String(example.traffic))
      await expect(sliderOf(page, example.user)).toHaveAttribute('max', String(example.traffic * 4))
      // 늘 고친 문서에서 열어 고치던 것이 방금 것 칸에 들어간다(#90)
      await expect(noticeOf(page)).toHaveText(`${example.name} 열림 · 방금 것은 메뉴에 남았습니다`)
      // 고른 것이 없다(새 문서에서 고친 것도 없다)
      await expect(canvasOf(page).getByRole('group', { name: /, 고름$/ })).toHaveCount(0)
      await page.getByRole('group', { name: '요소 놓기' }).getByRole('button', { name: '큐' }).click()
    }
  })

  test('AC-28 고른 요소가 있어도 다른 것을 열면 풀리고 설정 패널은 안내로 돌아간다', async ({ page }) => {
    await page.goto('/')
    await opened(page)
    await blockNamed(page, 'API 서버').click()
    await expect(blockNamed(page, 'API 서버')).toHaveAccessibleName(/, 고름$/)

    await openFromMenu(page, '캐시를 둔 API')
    await expect.poll(() => blocksOf(page).count()).toBe(5)
    await expect(canvasOf(page).getByRole('group', { name: /, 고름$/ })).toHaveCount(0)
    await expect(page.getByRole('region', { name: '고른 것' }).getByRole('textbox', { name: '이름' })).toHaveCount(0)
  })

  test('AC-29 멈춘 채·4배에서 다른 것을 열면 멈춤·빠르기가 그대로다', async ({ page }) => {
    await page.goto('/')
    await opened(page)
    await page.getByRole('radio', { name: '4배' }).check()
    await page.getByRole('button', { name: '멈춤' }).click()

    await openFromMenu(page, 'API 서버 + DB')
    await expect.poll(() => blocksOf(page).count()).toBe(4)
    await expect(page.getByRole('button', { name: '이어 가기' })).toBeVisible()
    await expect(page.getByRole('radio', { name: '4배' })).toBeChecked()
    expect(await elapsedSeconds(page)).toBe(0)
  })

  test('AC-30 지금 열린 손대지 않은 예시를 다시 고르면 메뉴만 닫히고 지난 시간이 이어진다', async ({ page }) => {
    await page.goto('/')
    await opened(page)
    await expect.poll(() => elapsedSeconds(page)).toBeGreaterThanOrEqual(3)

    await nameButtonOf(page).click()
    await expect(rowOf(page, FIRST_NAME)).toHaveAttribute('aria-current', 'true')
    await rowOf(page, FIRST_NAME).click()

    await expect(menuOf(page)).toHaveCount(0)
    expect(await elapsedSeconds(page)).toBeGreaterThanOrEqual(3)
    await expect(noticeOf(page)).toHaveText('')
  })

  test('AC-30 새로 고친 뒤에도 손대지 않은 예시 줄에 지금 열린 표시가 남는다', async ({ page }) => {
    await page.goto('/')
    await opened(page)
    await openFromMenu(page, 'API 서버 + DB')
    await expect.poll(() => page.evaluate(() => localStorage.getItem('bottleneck.current'))).not.toBeNull()

    await page.reload()
    await expect.poll(() => blocksOf(page).count()).toBe(4)
    await nameButtonOf(page).click()
    await expect(rowOf(page, 'API 서버 + DB')).toHaveAttribute('aria-current', 'true')
    await expect(rowOf(page, FIRST_NAME)).not.toHaveAttribute('aria-current', 'true')
  })

  test('AC-8·10·11 단추로 열고 닫고, Esc 는 메뉴만 닫아 포커스가 단추로 오고 고른 요소는 그대로, 밖을 누르면 닫힌다', async ({ page }) => {
    await page.goto('/')
    await opened(page)
    await blockNamed(page, 'API 서버').click()

    await nameButtonOf(page).click()
    await expect(nameButtonOf(page)).toHaveAttribute('aria-expanded', 'true')
    await expect(menuOf(page)).toBeVisible()
    await nameButtonOf(page).click()
    await expect(menuOf(page)).toHaveCount(0)
    await expect(nameButtonOf(page)).toHaveAttribute('aria-expanded', 'false')

    await nameButtonOf(page).click()
    await page.keyboard.press('Escape')
    await expect(menuOf(page)).toHaveCount(0)
    await expect(nameButtonOf(page)).toBeFocused()
    await expect(blockNamed(page, 'API 서버')).toHaveAccessibleName(/, 고름$/)

    await nameButtonOf(page).click()
    const canvas = await boxOf(canvasOf(page))
    await page.mouse.click(canvas.x + canvas.width - 40, canvas.y + canvas.height - 120)
    await expect(menuOf(page)).toHaveCount(0)
  })

  test('AC-12 이름을 바꾸면 위 줄의 단추 글자가 바뀌고, 비우면 앞 이름, 새로 고친 뒤에도 그 이름이다', async ({ page }) => {
    await page.goto('/')
    await opened(page)

    await rename(page, '우리 서비스')
    await expect(nameButtonOf(page)).toHaveAccessibleName('우리 서비스')
    const field = menuOf(page).getByRole('textbox', { name: '이름' })
    await field.fill('')
    await field.press('Enter')
    await expect(field).toHaveValue('우리 서비스')
    await page.keyboard.press('Escape') // 이름 칸의 Esc 는 칸에서 끝난다
    await expect(menuOf(page)).toBeVisible()
    await expect.poll(() => page.evaluate(() => localStorage.getItem('bottleneck.current') ?? '')).toContain('우리 서비스')

    await page.reload()
    await opened(page)
    await expect(nameButtonOf(page)).toHaveAccessibleName('우리 서비스')
  })

  test('AC-13 키보드만으로 메뉴를 열고(Enter) 예시를 골라(Tab·Enter) 연다', async ({ page }) => {
    await page.goto('/')
    await opened(page)

    // 위 줄의 버전 단추 다음이 이름 단추다
    await page.keyboard.press('Tab')
    await page.keyboard.press('Tab')
    await expect(nameButtonOf(page)).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(rowOf(page, 'API 서버 + DB')).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(rowOf(page, '캐시를 둔 API')).toBeFocused()
    await page.keyboard.press('Enter')

    await expect(nameButtonOf(page)).toHaveAccessibleName('캐시를 둔 API')
    await expect.poll(() => blocksOf(page).count()).toBe(5)
    await expect(nameButtonOf(page)).toBeFocused()
  })

  test('AC-21 빈 캔버스를 열면 요소가 없고 이름은 "이름 없는 아키텍처", 안내 문장과 요약 "—" 가 보인다', async ({ page }) => {
    await page.goto('/')
    await opened(page)
    await openFromMenu(page, '빈 캔버스')

    await expect(nameButtonOf(page)).toHaveAccessibleName('이름 없는 아키텍처')
    await expect(blocksOf(page)).toHaveCount(0)
    await expect(canvasOf(page).getByText('오른쪽 줄에서 요소를 끌어다 놓으세요')).toBeVisible()
    await expect(page.getByRole('banner').getByRole('status').locator('..')).toContainText('—')
    await expect(sliderOf(page)).toHaveCount(0)
  })

  test('AC-14 폭 390 에서 메뉴가 화면 안에 뜨고 "빈 캔버스"가 없으며, 예시를 열 수 있다', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    await opened(page)

    await nameButtonOf(page).click()
    const menu = await boxOf(menuOf(page))
    expect(menu.x).toBeGreaterThanOrEqual(EDGE)
    expect(menu.x + menu.width).toBeLessThanOrEqual(390 - EDGE + 0.5)
    expect(menu.y + menu.height).toBeLessThanOrEqual(844)
    await expect(rowOf(page, '빈 캔버스')).toHaveCount(0)

    await rowOf(page, 'API 서버 + DB').click()
    await expect(nameButtonOf(page)).toHaveAccessibleName('API 서버 + DB')
    await expect.poll(() => blocksOf(page).count()).toBe(4)
  })

  test('폭 390 에서 화면이 낮으면 메뉴가 화면 높이 안에서 끝나고 메뉴 안에서 스크롤된다', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 300 })
    await page.goto('/')
    await opened(page)

    await nameButtonOf(page).click()
    const menu = await boxOf(menuOf(page))
    expect(menu.y + menu.height).toBeLessThanOrEqual(300 - EDGE + 0.5)
    const scroll = await menuOf(page).evaluate((element) => ({ scroll: element.scrollHeight, client: element.clientHeight }))
    expect(scroll.scroll).toBeGreaterThan(scroll.client)
    await rowOf(page, FIRST_NAME).scrollIntoViewIfNeeded()
    await expect(rowOf(page, FIRST_NAME)).toBeInViewport()
  })

  test('메뉴는 캔버스·놓기 줄·설정 패널 위에 뜬다(메뉴의 줄 가운데를 누르면 그 줄이 눌린다)', async ({ page }) => {
    await page.goto('/')
    await opened(page)
    await blockNamed(page, 'API 서버').click()
    await nameButtonOf(page).click()

    // 메뉴 끝의 줄은 캔버스 위에 떠 있다. Playwright 는 그 점의 맨 위 요소가 줄이 아니면(가로막히면) 누르지 않고 실패한다
    const last = rowOf(page, '빈 캔버스')
    const hit = await last.evaluate((row) => {
      const box = row.getBoundingClientRect()
      return document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)?.closest('.doc-menu-row') === row
    })
    expect(hit).toBe(true)
  })

  for (const width of [800, 1280]) {
    test(`AC-15 폭 ${width} 에서 긴 이름은 단추에서 말줄임이 되고 요약 조각을 밀어내지 않는다(문서 조각의 높이 그대로)`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 })
      await page.goto('/')
      await opened(page)
      const before = await boxOf(page.getByRole('region', { name: '문서', exact: true }))
      const summary = await boxOf(page.getByRole('banner').getByRole('status'))

      await rename(page, LONG_NAME)
      await page.keyboard.press('Escape') // 이름 칸에서 끝난다
      await page.keyboard.press('Tab')
      await page.keyboard.press('Escape') // 메뉴를 닫는다
      await expect(menuOf(page)).toHaveCount(0)
      await expect(nameButtonOf(page)).toHaveAccessibleName(LONG_NAME)
      const after = await boxOf(page.getByRole('region', { name: '문서', exact: true }))
      expect(after.height).toBe(before.height)
      const summaryAfter = await boxOf(page.getByRole('banner').getByRole('status'))
      expect(summaryAfter.y).toBe(summary.y)

      const text = nameButtonOf(page).locator('.doc-name-text')
      const overflow = await text.evaluate((element) => ({ scroll: element.scrollWidth, client: element.clientWidth }))
      expect(overflow.scroll).toBeGreaterThan(overflow.client)
      const button = await boxOf(nameButtonOf(page))
      expect(button.width).toBeLessThanOrEqual(width / 2)
      expect(button.x + button.width).toBeLessThan(summaryAfter.x)
      // 화면이 가로로 넓어지지 않는다
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    })
  }
})

test.describe('SPEC-005 부하 테스트 — 예시 넷째', () => {
  test('AC-41 이름 메뉴에서 "자동 확장하는 API"가 셋째 예시 다음·빈 캔버스 앞이고, 열면 모양 칸이 "갑자기"다', async ({ page }) => {
    await page.goto('/')
    await opened(page)
    await nameButtonOf(page).click()
    const row = await boxOf(rowOf(page, AUTOSCALE_NAME))
    expect(row.y).toBeGreaterThan((await boxOf(rowOf(page, FIRST_NAME))).y)
    expect(row.y).toBeLessThan((await boxOf(rowOf(page, '빈 캔버스'))).y)

    await rowOf(page, AUTOSCALE_NAME).click()
    await expect(nameButtonOf(page)).toHaveAccessibleName(AUTOSCALE_NAME)
    await openTraffic(page)
    await expect(page.getByRole('combobox', { name: '사용자 모양' })).toHaveValue('spike')
  })

  for (const openName of [AUTOSCALE_NAME, IDLE_NAME, SHARED_NAME, MEMORY_NAME, REGIONS_NAME, OUTAGE_NAME, ROLLOUT_NAME]) {
    test(`"${openName}"가 열려 있어 줄 끝에 표시가 붙어도 설명이 한 줄이다(예시 열의 줄 높이가 같다)`, async ({ page }) => {
      await page.goto('/')
      await opened(page)
      await openFromMenu(page, openName)
      await nameButtonOf(page).click()
      await expect(rowOf(page, openName)).toHaveAttribute('aria-current', 'true')
      const heights = new Set<number>()
      for (const { name } of EXAMPLES) heights.add(Math.round((await boxOf(rowOf(page, name))).height))
      expect(heights.size).toBe(1)
    })
  }

  test('390×844 에서 줄이 가장 많을 때(방금 것까지)도 메뉴가 스크롤 없이 화면 안에 든다', async ({ page }) => {
    await openFullMenu(page, { width: 390, height: 844 })
    expect(await overflowOf(page)).toBeLessThanOrEqual(0)
    await expect(rowOf(page, '파일 불러오기')).toBeInViewport({ ratio: 1 })
  })
})

test.describe('SPEC-019 리전에 나누기 — 이름 메뉴의 스크롤', () => {
  test('1280×720 에서 줄이 가장 많을 때는 메뉴가 화면 안에서 끝나고 안에서 스크롤된다: 가는 스크롤바가 보이고 설명은 한 줄이며, 끝까지 내리면 "파일 불러오기"가 다 보인다', async ({ page }) => {
    await openFullMenu(page, { width: 1280, height: 720 })
    expect(await overflowOf(page)).toBeGreaterThan(0)
    // 스크롤바의 폭(--menu-scroll-w) = 상자의 폭 − 테두리 둘 − 안의 폭
    // 상자의 폭은 글자만큼이라 소수가 있고 안의 폭은 정수다
    expect(await menuOf(page).evaluate((menu) => Math.round(menu.getBoundingClientRect().width - menu.clientWidth - menu.clientLeft * 2))).toBe(4)
    const heights = new Set<number>()
    // 예시 열은 내리지 않아도 다 보인다. 빈 캔버스부터는 내려야 다 보인다
    for (const { name } of EXAMPLES) {
      await expect(rowOf(page, name)).toBeInViewport({ ratio: 1 })
      heights.add(Math.round((await boxOf(rowOf(page, name))).height))
    }
    heights.add(Math.round((await boxOf(rowOf(page, '빈 캔버스'))).height))
    expect(heights.size).toBe(1)
    await menuOf(page).hover()
    await page.mouse.wheel(0, 500)
    await expect(rowOf(page, '빈 캔버스')).toBeInViewport({ ratio: 1 })
    await expect(rowOf(page, '파일 불러오기')).toBeInViewport({ ratio: 1 })
  })
})

test.describe('SPEC-008 확장 방식 설정 — 예시 여섯째', () => {
  test('AC-31·AC-32 이름 메뉴의 예시 열 가운데 다섯째가 "쉬다가 깨어나는 워커"이고, 열면 모양 칸이 "몰아서", 워커가 "쉬는 중"이다', async ({ page }) => {
    await page.goto('/')
    await opened(page)
    await nameButtonOf(page).click()
    const examples = menuOf(page).getByRole('group', { name: '예시' }).getByRole('button')
    await expect(examples).toHaveCount(EXAMPLES.length + 1) // 빈 캔버스까지
    await expect(examples.nth(4)).toHaveAccessibleName(IDLE_NAME)
    await expect(examples.nth(5)).toHaveAccessibleName(SHARED_NAME)
    await expect(examples.nth(6)).toHaveAccessibleName(MEMORY_NAME)
    await expect(examples.nth(7)).toHaveAccessibleName(REGIONS_NAME)
    await expect(examples.nth(8)).toHaveAccessibleName(OUTAGE_NAME)

    await rowOf(page, IDLE_NAME).click()
    await openTraffic(page)
    await expect(page.getByRole('combobox', { name: '사용자 모양' })).toHaveValue('burst')
    await expect(blockNamed(page, '워커')).toHaveAccessibleName(/^워커, 쉬는 중,/)
  })
})

test.describe('SPEC-024 롤링 배포 — 이름 메뉴의 예시 열째', () => {
  for (const [language, name] of [['ko', ROLLOUT_NAME], ['en', 'Service during a rollout']] as const) {
    for (const width of [1280, 1024, 760, 390]) {
      test(`AC-21 폭 ${width}(${language}): 열째가 아홉째 다음 · 빈 캔버스 앞이고, 열려 있어 ✓ 가 붙어도 예시마다 이름과 설명이 한 줄이며 넓은 글꼴에서도 줄 밖으로 나가지 않는다`, async ({ page }) => {
        await page.setViewportSize({ width, height: 720 })
        await page.goto(language === 'en' ? '/?lang=en' : '/')
        await opened(page)
        const [button, menu] = [page.locator('.doc-name-button'), page.locator('.doc-menu')] // 두 언어를 한 길로 찾는다
        await button.click()
        const rows = menu.getByRole('group').first().getByRole('button')
        await expect(rows.nth(9)).toHaveAccessibleName(name)
        await rows.nth(9).click()
        await button.click()
        await expect(rows.nth(9)).toHaveAttribute('aria-current', 'true')
        await expect(rows).toHaveCount(width >= 760 ? 11 : 10) // 좁은 화면에는 빈 캔버스가 없다
        for (const spacing of ['normal', '0.01em', '0.06em', '0.09em']) {
          // CI 의 글꼴은 로컬보다 넓어 0.09em 까지 벌려 본다(language-overflow.spec.ts 의 LEGEND_FONTS 와 같은 까닭). 단추는 글자 사이를 물려받지 않아 줄에 바로 건다
          await rows.evaluateAll((all, value) => all.forEach((row) => row instanceof HTMLElement && row.style.setProperty('letter-spacing', value)), spacing)
          const heights = await rows.evaluateAll((all) => all.map((row) => Math.round(row.getBoundingClientRect().height)))
          expect(new Set(heights).size, spacing).toBe(1)
          expect(await menu.evaluate((element) => element.scrollWidth - element.clientWidth), spacing).toBe(0)
          const box = await boxOf(menu)
          expect(box.x, spacing).toBeGreaterThanOrEqual(EDGE)
          expect(box.x + box.width, spacing).toBeLessThanOrEqual(width - EDGE)
          // 자리가 있으면 메뉴가 글자만큼 늘어나 말줄임이 없다. 390 은 자리가 없어 영어의 긴 설명이 말줄임될 수 있다
          if (width === 390) continue
          const cut = await rows.locator('.doc-menu-row-title, .doc-menu-row-description').evaluateAll((texts) => texts.filter((text) => {
            const range = document.createRange()
            range.selectNodeContents(text)
            return range.getBoundingClientRect().width > text.getBoundingClientRect().width + 0.01 // 1px 이 안 되게 모자라도 …이 된다
          }).map((text) => text.textContent))
          expect(cut, spacing).toEqual([])
        }
      })
    }
  }
})
