import { readFile } from 'node:fs/promises'
import { expect, type Locator, type Page } from '@playwright/test'
import { serializeArchitecture } from '../src/sim/format'
import { BASELINE_BEFORE_FRAMES } from '../src/test/examplesBeforeFrames'

// SPEC-004 저장과 예시의 E2E 가 같이 쓰는 도우미: 캔버스·위 줄의 이름 단추와 메뉴·알림·놓기 줄을 찾고,
// 메뉴로 열기·내보내기·불러오기를 한다(autosave·doc-menu·kept·file·save-flow, #92 에서 모음)

export type Box = { x: number; y: number; width: number; height: number }

// 내려받거나 고르는 파일의 이름과 글자
export type SavedFile = { name: string; text: string }

// 옮긴 글자로 찾는 것은 두 언어를 다 받는다(SPEC-021): 언어를 바꾼 뒤에도 같은 도우미로 찾는다

export function canvasOf(page: Page): Locator {
  return page.getByRole('region', { name: /^(캔버스|Canvas)$/ })
}

export function blocksOf(page: Page): Locator {
  return canvasOf(page).getByRole('group')
}

// 블록 전부를 한 번에 읽을 때(evaluateAll·all) 쓴다. 고른 것이나 문서가 바뀌면 React Flow 가 블록을 다시 재는 동안(약 30ms, 그려지지는 않는다)
// 모두 숨겨 두어, 바로 읽으면 역할로 찾은 목록이 비거나 덜 찬다. 숨은 것이 없을 때까지 기다린다. 숨은 것은 역할로 찾을 수 없어 클래스로 본다
export async function shownBlocksOf(page: Page): Promise<Locator> {
  await expect(canvasOf(page).locator('.react-flow__node').filter({ visible: false })).toHaveCount(0)
  return blocksOf(page)
}

export function blockNamed(page: Page, name: string): Locator {
  return canvasOf(page).getByRole('group', { name: new RegExp(`^${name},`) })
}

// 클러스터 틀의 머리(SPEC-010). 누르면 클러스터를 고른다
export function clusterHeadOf(page: Page): Locator {
  return canvasOf(page).getByRole('button', { name: /^EKS (클러스터|cluster)/ })
}

// 클러스터 틀의 머리에 있는 들어가기 단추(SPEC-017)
export function enterButtonOf(page: Page): Locator {
  return canvasOf(page).getByRole('button', { name: /클러스터 안으로 들어가기|Enter cluster/ })
}

// 클러스터 안의 그림. 카드의 묶음 "클러스터"를 펼치면 같은 이름의 칸이 하나 더 있어 클래스로 가른다
export function insideOf(page: Page): Locator {
  return page.locator('.inside-stage:not([inert])').getByRole('img', { name: /^EKS (클러스터|cluster)\. / })
}

export function paletteButton(page: Page, name: string): Locator {
  return page.getByRole('group', { name: '요소 놓기' }).getByRole('button', { name })
}

// 앱 이름 뒤의 버전 단추. 이름은 "새로운 기능, v0.1"처럼 버전으로 끝난다(SPEC-007)
export function versionButtonOf(page: Page): Locator {
  return page.getByRole('banner').getByRole('button', { name: /^새로운 기능, v\d+\.\d+$/ })
}

// 위 줄에서 버전 단추 다음이 이름 단추다(메뉴가 열리면 그 줄들이 뒤에 온다)
export function nameButtonOf(page: Page): Locator {
  return page.getByRole('banner').getByRole('button').nth(1)
}

export function menuOf(page: Page): Locator {
  return page.getByRole('group', { name: '이름 메뉴' })
}

export function rowOf(page: Page, name: string): Locator {
  return menuOf(page).getByRole('button', { name, exact: true })
}

// 알림 한 줄의 영역. 넓은 화면은 조작 조각 위에(SPEC-014), 좁은 화면은 캔버스 안에 있다
export function noticeOf(page: Page): Locator {
  return canvasOf(page).or(page.getByRole('contentinfo')).getByRole('status')
}

// 넓은 화면의 안쪽 영역(SPEC-014): 창에서 조각이 가리는 것을 토큰의 값만큼 뺀 네모(docs/design.md "안쪽 영역").
// 위아래 74, 왼쪽 16(카드가 있으면 316), 오른쪽 92, 펼친 그래프 188
export function innerAreaOf(page: Page, { card = false, graph = false } = {}): Box {
  const size = page.viewportSize()
  if (size === null) throw new Error('화면 크기가 없다')
  const left = card ? 316 : 16
  return { x: left, y: 74, width: size.width - left - 92, height: size.height - 148 - (graph ? 188 : 0) }
}

// 요소가 없는 바닥의 한 점. 넓은 화면에서는 문서 · 요약 조각의 아래이고 카드(왼쪽 304 까지)와 블록들을 비킨 곳이다
export async function emptyFloorPoint(page: Page): Promise<{ x: number; y: number }> {
  const { width } = await boxOf(canvasOf(page))
  return width < 760 ? { x: 24, y: (await boxOf(canvasOf(page))).y + 24 } : { x: 400, y: 100 }
}

// 고른 것의 카드. 고른 것이 없으면 없다
export function cardOf(page: Page): Locator {
  return page.getByRole('region', { name: '고른 것' })
}

// 카드의 몸. 내용이 길면 여기만 스크롤한다
export function cardBodyOf(page: Page): Locator {
  return cardOf(page).getByRole('group', { name: '내용' })
}

// 카드의 접힌 묶음을 펼친다(SPEC-014). 이미 펼쳐져 있으면(펼침은 다른 것을 골라도 이어진다) 그대로 둔다
export async function openGroup(page: Page, title: string): Promise<void> {
  const head = cardOf(page).getByRole('button', { name: title, exact: true })
  if ((await head.getAttribute('aria-expanded')) === 'false') await head.click()
  await expect(head).toHaveAttribute('aria-expanded', 'true')
}

// 그래프를 여닫는 단추: 넓은 화면은 조작 조각의 작은 그래프(SPEC-014), 좁은 화면은 그래프 띠의 접는 단추
export function graphButtonOf(page: Page): Locator {
  return page.getByRole('button', { name: /^(그래프|Graph)$/ })
}

// 접힌 채 시작하는 그래프 판(좁은 화면은 그래프 띠)을 펼친다
export async function openGraph(page: Page): Promise<void> {
  await graphButtonOf(page).and(page.locator('[aria-expanded="false"]')).click()
}

// 시험 전체의 그래프(그래프 판, 좁은 화면의 띠)
export function overviewOf(page: Page): Locator {
  return page.getByRole('img', { name: /시간에 따른 트래픽과 응답 시간|Traffic and response time over time/ })
}

// 고른 요소의 그래프(카드의 "그래프" 구역)
export function elementGraphOf(page: Page): Locator {
  return cardOf(page).getByRole('group', { name: '그래프' }).getByRole('img')
}

// 트래픽 판(발생원마다의 트래픽 · 모양과 시험 길이, SPEC-014)
export function trafficSheetOf(page: Page): Locator {
  return page.getByRole('group', { name: '트래픽', exact: true })
}

// 조작 조각의 "모양 · 길이"로 트래픽 판을 연다
export async function openTraffic(page: Page): Promise<void> {
  await page.getByRole('button', { name: '모양 · 길이', expanded: false }).click()
  await expect(trafficSheetOf(page)).toBeVisible()
}

export async function closeTraffic(page: Page): Promise<void> {
  await page.getByRole('button', { name: '모양 · 길이', expanded: true }).click()
}

export async function boxOf(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox()
  if (box === null) throw new Error('화면에 그려지지 않았다')
  return box
}

// 블록들이 이름표까지 캔버스 안에 다 보일 때까지. 이름표는 블록의 상자 밖이라 따로 본다(장식이라 글자로 찾는다)
export async function expectInView(page: Page, names: readonly string[]): Promise<void> {
  await expect(async () => {
    const canvas = await boxOf(canvasOf(page))
    for (const name of names) {
      const block = blockNamed(page, name)
      for (const box of [await boxOf(block), await boxOf(block.getByText(name, { exact: true }))]) {
        expect(box.x, name).toBeGreaterThanOrEqual(canvas.x)
        expect(box.y, name).toBeGreaterThanOrEqual(canvas.y)
        expect(box.x + box.width, name).toBeLessThanOrEqual(canvas.x + canvas.width)
        expect(box.y + box.height, name).toBeLessThanOrEqual(canvas.y + canvas.height)
      }
    }
  }).toPass({ timeout: 5000 })
}

// 지난 시간(분:초)을 초로
// 창이 떠 있으면 뒤의 것은 접근성 트리에서 빠지므로 숨은 것까지 찾는다
export async function elapsedSeconds(page: Page): Promise<number> {
  const text = (await page.getByRole('timer', { name: '지난 시간', includeHidden: true }).textContent()) ?? ''
  const match = /(\d+):(\d+)/.exec(text)
  if (!match) throw new Error(`지난 시간을 읽지 못했다: ${text}`)
  return Number(match[1]) * 60 + Number(match[2])
}

// 처음 방문 문서("큐로 나눈 비동기 작업", 영어 화면이면 영어 이름, SPEC-021)가 캔버스에 그려지고 글꼴이 실릴 때까지. 자리를 재는 테스트는 열거나 새로 고친 뒤 이것을 지나서 잰다.
// 글꼴이 늦게 실리면 재는 사이에 대체 글꼴에서 바뀌어 글자의 폭과 줄 높이가 달라진다(#242)
export async function opened(page: Page): Promise<void> {
  await expect(blockNamed(page, '(외부|External) AI API')).toBeVisible()
  await loadFonts(page)
}

// 웹폰트는 글자 범위마다 조각으로 나뉘어 그 글자가 처음 그려질 때 실린다. document.fonts.ready 는 이미 달라고 한 조각만 기다려서,
// 뒤에 여는 창·메뉴의 글자(예: 닫기의 ×)가 또 바뀐다. 그래서 조각을 모두 싣는다
async function loadFonts(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await Promise.all(Array.from(document.fonts, (font) => font.load()))
  })
}

export async function openFromMenu(page: Page, name: string): Promise<void> {
  await nameButtonOf(page).click()
  await rowOf(page, name).click()
}

// 빈 캔버스를 연다. 놓은 자리 그대로인지를 재는 테스트가 쓴다(예시 위에 놓으면 틀에 맞는 자리로 옮겨질 수 있다, SPEC-016)
export async function openBlank(page: Page): Promise<void> {
  await openFromMenu(page, '빈 캔버스')
  await expect(blocksOf(page)).toHaveCount(0)
}

// 처음 방문 문서를 구성도 틀 전의 자리(가로 200 · 세로 180 간격의 두 줄, 1배로 열린다)로 연다.
// 옮기기 · 비키기 · 화면 따라가기처럼 예시의 모양이 아니라 간격과 배율로 재는 테스트가 쓴다
export async function openTwoRows(page: Page): Promise<void> {
  await importFile(page, { name: '두 줄.json', text: serializeArchitecture(BASELINE_BEFORE_FRAMES, '두 줄') })
  await expect(nameButtonOf(page)).toHaveAccessibleName('두 줄')
  await opened(page)
}

// 메뉴의 "파일로 내보내기"를 눌러 내려받은 파일의 이름과 글자
export async function exportFile(page: Page): Promise<SavedFile> {
  await nameButtonOf(page).click()
  const [download] = await Promise.all([page.waitForEvent('download'), rowOf(page, '파일로 내보내기').click()])
  const path = await download.path()
  return { name: download.suggestedFilename(), text: await readFile(path, 'utf8') }
}

// 메뉴의 "파일 불러오기"를 눌러 뜬 고르는 창에서 파일을 고른다
export async function importFile(page: Page, file: SavedFile): Promise<void> {
  await nameButtonOf(page).click()
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), rowOf(page, '파일 불러오기').click()])
  await chooser.setFiles({ name: file.name, mimeType: 'application/json', buffer: Buffer.from(file.text) })
}
