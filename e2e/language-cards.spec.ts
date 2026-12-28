import { expect, test, type Locator, type Page } from '@playwright/test'
import { examplesIn, exampleById } from '../src/sim/examples'
import { serializeArchitecture } from '../src/sim/format'
import { koreanLeft, OTHERS_IN_PIECES } from '../src/test/koreanLeft'
import { blockNamed, menuOf, nameButtonOf, noticeOf, opened, exportFile, shownBlocksOf, type SavedFile } from './docPage'

// SPEC-021 카드와 조각의 글자(#390): 영어로 연 카드 · 조작 조각과 트래픽 판 · 이름 메뉴 · 비용 내역 · 단축키 창 · 알림에 한글이 없고, 예시와 새 요소의 이름이 영어다.
// 여기서 보지 않는 것: 캔버스 쪽(블록 · 길 · 틀 · 그래프 · 요약의 리전 이름)과 알아보기 · 새로운 기능의 글(다른 이슈).
// 카드와 조각 안에 섞여 있는 것은 src/test/koreanLeft.ts 의 OTHERS_IN_PIECES 가 뺀다.
// 문제 목록 화면은 브라우저에서 열 길이 없어(검사를 통과하지 못한 문서는 열리지 않는다) src/AppLanguageCards.test.tsx 가 본다

const canvas = (page: Page): Locator => page.getByRole('region', { name: /^(캔버스|Canvas)$/ })
const card = (page: Page): Locator => page.getByRole('region', { name: 'Selection' })
const controls = (page: Page): Locator => page.getByRole('region', { name: 'Controls' })
const menu = (page: Page): Locator => page.getByRole('group', { name: 'Document menu' })

async function visitEnglish(page: Page, width = 1280, height = 720): Promise<void> {
  await page.setViewportSize({ width, height })
  await page.goto('/?lang=en')
  await opened(page)
}

async function expectNoKorean(part: Locator): Promise<void> {
  await expect(part).toBeVisible()
  expect(await part.evaluate(koreanLeft, OTHERS_IN_PIECES)).toEqual([])
}

async function openExample(page: Page, name: string): Promise<void> {
  await nameButtonOf(page).click()
  await menu(page).getByRole('button', { name, exact: true }).click()
  await expect(nameButtonOf(page)).toHaveAccessibleName(name)
  await shownBlocksOf(page)
}

async function importEnglish(page: Page, file: SavedFile): Promise<void> {
  await nameButtonOf(page).click()
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), menu(page).getByRole('button', { name: 'Import file' }).click()])
  await chooser.setFiles({ name: file.name, mimeType: 'application/json', buffer: Buffer.from(file.text) })
}

async function unfoldAll(page: Page): Promise<void> {
  const folded = card(page).locator('.panel-fold-head[aria-expanded="false"]')
  while ((await folded.count()) > 0) await folded.first().click()
}

// 카드가 블록을 가리지 않게 키보드로 고른다
async function pick(block: Locator): Promise<void> {
  await block.focus()
  await block.press('Enter')
}

for (const { id, name, architecture } of examplesIn('en')) {
  test(`SPEC-021 AC-9 AC-10 영어로 연 예시 "${name}"의 모든 카드에 한글이 없고 이름이 영어다`, async ({ page }) => {
    await visitEnglish(page)
    if (id !== 'asyncQueue') await openExample(page, name)
    await page.getByRole('button', { name: 'Pause', exact: true }).click()
    const blocks = await (await shownBlocksOf(page)).all()
    const names = await Promise.all(blocks.map(async (block) => (await block.getAttribute('aria-label'))?.split(',')[0]))
    expect(names).toEqual(architecture.elements.map((element) => element.name))
    for (const block of blocks) {
      await pick(block)
      await unfoldAll(page)
      await expectNoKorean(card(page))
    }
    // 클러스터의 카드
    await canvas(page).locator('.cluster-frame button').first().press('Enter')
    await expect(card(page).getByRole('combobox', { name: 'Instance type' })).toBeVisible()
    await unfoldAll(page)
    await expectNoKorean(card(page))
  })
}

test.describe('SPEC-021 영어 화면의 카드와 조각', () => {
  test('AC-9 연결과 여럿의 카드', async ({ page }) => {
    await visitEnglish(page)
    await page.getByRole('button', { name: 'Pause', exact: true }).click()
    for (const { from, to, id } of exampleById('asyncQueue', 'en').architecture.connections) {
      await canvas(page).locator(`.react-flow__edge[data-id="${id}"]`).dispatchEvent('click')
      await expect(card(page).getByRole('heading', { name: /^From .+ to .+$/ }), `${from} ${to}`).toBeVisible()
      await unfoldAll(page)
      await expectNoKorean(card(page))
    }
    await page.keyboard.press('Escape')
    await page.keyboard.press('ControlOrMeta+a')
    await expect(card(page).getByRole('heading', { name: '8 elements' })).toBeVisible()
    await expectNoKorean(card(page))
  })

  test('AC-9 이름 메뉴 · 비용 내역 · 트래픽 판', async ({ page }) => {
    await visitEnglish(page)
    await nameButtonOf(page).click()
    await expectNoKorean(menu(page))
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: /^Cost / }).click()
    await expect(page.getByRole('group', { name: 'Cost breakdown' })).toBeVisible()
    await expectNoKorean(page.locator('.cost-menu'))
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Load profile · Duration' }).click()
    await expect(page.getByRole('group', { name: 'Traffic', exact: true })).toBeVisible()
    await expectNoKorean(controls(page))
  })

  test('AC-9 단축키 창의 줄', async ({ page }) => {
    await visitEnglish(page)
    await page.keyboard.press('Shift+Slash')
    const dialog = page.getByRole('dialog', { name: 'Keyboard shortcuts' })
    await expect(dialog.getByRole('listitem')).toHaveCount(19)
    // 닫기와 "내용"은 창의 틀(#391), "알아보기" 줄은 알아보기의 이름이다
    expect(await dialog.evaluate(koreanLeft, { except: ['^닫기$', '^내용$', '^알아보기$'] })).toEqual([])
  })

  test('AC-5 AC-9 알림 한 줄이 영어이고, 떠 있는 동안 언어를 바꾸면 이름까지 바뀐다', async ({ page }) => {
    await page.clock.install({ time: '2026-01-01T00:00:00' })
    await visitEnglish(page)
    await page.clock.pauseAt('2026-01-01T00:10:00')
    await openExample(page, 'Autoscaling API')
    const notice = page.locator('.notice')
    await expect(notice.getByRole('status')).toHaveText('Opened Autoscaling API')
    await expectNoKorean(notice)
    await page.getByRole('button', { name: '한국어로 바꾸기' }).click()
    await expect(noticeOf(page)).toHaveText('자동 확장하는 API 열림')
  })

  test('AC-9 좁은 화면의 위 줄과 조작 줄', async ({ page }) => {
    await visitEnglish(page, 390, 844)
    await expectNoKorean(page.getByRole('contentinfo'))
    await expectNoKorean(page.locator('.cost-menu'))
    await nameButtonOf(page).click()
    await expectNoKorean(menu(page))
  })
})

test.describe('SPEC-021 이름과 저장된 문서', () => {
  test('AC-10 영어 화면에서 놓은 요소와 새 문서의 이름이 영어다', async ({ page }) => {
    await visitEnglish(page)
    await nameButtonOf(page).click()
    await menu(page).getByRole('button', { name: 'Blank canvas' }).click()
    await expect(nameButtonOf(page)).toHaveAccessibleName('Untitled architecture')
    for (const kind of ['Traffic source', 'Database', 'External API']) {
      await page.keyboard.press('Escape')
      await page.getByRole('group', { name: 'Add elements' }).getByRole('button', { name: kind }).click()
    }
    for (const name of ['Users', 'RDS small', 'External AI API']) await expect(blockNamed(page, name)).toBeVisible()

    // 끌어 놓는 동안 따라오는 것도 놓이면 붙을 이름이다
    await page.getByRole('group', { name: 'Add elements' }).getByRole('button', { name: 'Traffic source' }).hover()
    await page.mouse.down()
    await page.mouse.move(700, 500, { steps: 4 })
    await expect(page.locator('.drag-layer')).toHaveText('Users 2')
    await page.keyboard.press('Escape')
    await page.mouse.up()
  })

  test('AC-10 이름 없는 파일에는 영어의 기본 이름이 붙는다', async ({ page }) => {
    await visitEnglish(page)
    const { architecture } = exampleById('apiDb')
    const nameless = JSON.stringify({ ...JSON.parse(serializeArchitecture(architecture, '')), name: undefined })
    await importEnglish(page, { name: '.json', text: nameless })
    await expect(nameButtonOf(page)).toHaveAccessibleName('Untitled architecture')
    await expect(blockNamed(page, 'API 서버')).toBeVisible()
  })

  test('AC-12 한국어로 고친 문서는 영어 화면에서 이름 그대로 열리고, 내보낸 글자가 같으며, 그 파일도 이름 그대로 열린다', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.goto('/')
    await opened(page)
    await pick(blockNamed(page, '캐시'))
    await page.keyboard.press('Delete')
    await expect(blockNamed(page, '캐시')).toHaveCount(0)
    const korean = await exportFile(page)

    await page.getByRole('button', { name: 'Switch to English' }).click()
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(nameButtonOf(page)).toHaveAccessibleName('큐로 나눈 비동기 작업')
    await expect(blockNamed(page, 'API 서버')).toBeVisible()
    await nameButtonOf(page).click()
    const [download] = await Promise.all([page.waitForEvent('download'), menu(page).getByRole('button', { name: 'Export to file' }).click()])
    const chunks: Buffer[] = []
    for await (const chunk of await download.createReadStream()) chunks.push(Buffer.from(chunk))
    expect(Buffer.concat(chunks).toString('utf8')).toBe(korean.text)

    await openExample(page, 'API with a cache')
    await importEnglish(page, korean)
    await expect(nameButtonOf(page)).toHaveAccessibleName('큐로 나눈 비동기 작업')
    await expect(blockNamed(page, 'API 서버')).toBeVisible()
  })

  test('AC-11 손대지 않은 예시를 바꾼 언어로 저장해, 새로 고쳐도 그 이름이다', async ({ page }) => {
    await page.goto('/')
    await opened(page)
    await page.getByRole('button', { name: 'Switch to English' }).click()
    await expect(blockNamed(page, 'API server')).toBeVisible()
    await page.reload()
    await expect(nameButtonOf(page)).toHaveAccessibleName('Async jobs behind a queue')
    await page.getByRole('button', { name: '한국어로 바꾸기' }).click()
    await expect(nameButtonOf(page)).toHaveAccessibleName('큐로 나눈 비동기 작업')
    await nameButtonOf(page).click()
    await expect(menuOf(page).getByRole('button', { name: '큐로 나눈 비동기 작업' })).toHaveAttribute('aria-current', 'true')
  })
})
