// 지금 배포본의 화면을 찍고, 영역마다 눈에 들어오는 것의 수를 센다
import { chromium } from 'playwright'
import { writeFileSync } from 'node:fs'
const URL = 'https://bottleneck-red.vercel.app/'
const OUT = process.argv[2]
const browser = await chromium.launch()
const stats = {}

// 화면에 보이는 것을 영역마다 센다: 글자 조각 · 숫자가 든 조각 · 누를 수 있는 것 · 글자 크기와 굵기의 가짓수 · 색의 가짓수
async function count(page, key) {
  stats[key] = await page.evaluate(() => {
    const regions = [
      ['위 줄', '.app-top'],
      ['놓기 줄', '[class*="palette"]'],
      ['캔버스', '.react-flow'],
      ['그래프 띠', '.graph-strip'],
      ['설정 패널', 'aside'],
      ['조작 줄', '.app-controls'],
    ]
    const seen = new Set()
    const visible = (el) => {
      const r = el.getBoundingClientRect(); const s = getComputedStyle(el)
      return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && s.visibility !== 'hidden' && s.opacity !== '0'
    }
    const out = []
    for (const [name, sel] of regions) {
      const root = document.querySelector(sel)
      if (!root || !visible(root)) { out.push({ name, missing: true }); continue }
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
      let texts = 0, numbers = 0; const sizes = new Set(), colors = new Set(), samples = []
      while (walker.nextNode()) {
        const node = walker.currentNode; const t = node.textContent.trim(); const el = node.parentElement
        if (!t || !el || seen.has(node) || !visible(el) || el.closest('[aria-hidden="true"]') && !el.closest('.react-flow')) continue
        seen.add(node)
        const rects = el.getClientRects(); if (!rects.length) continue
        const s = getComputedStyle(el)
        if (s.clip === 'rect(0px, 0px, 0px, 0px)' || s.clipPath === 'inset(50%)') continue
        texts++; if (/\d/.test(t)) numbers++
        sizes.add(`${s.fontSize}/${s.fontWeight}`); colors.add(s.color)
        if (samples.length < 60) samples.push(t.slice(0, 24))
      }
      const controls = [...root.querySelectorAll('button, input, select, [role="radio"], [role="slider"], a[href]')].filter(visible).length
      const r = root.getBoundingClientRect()
      out.push({ name, texts, numbers, controls, sizes: [...sizes].sort(), colors: colors.size, box: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], samples })
    }
    return out
  })
}

async function open(width, height) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, locale: 'ko-KR' })
  const page = await context.newPage()
  await page.goto(URL); await page.waitForSelector('.react-flow__node'); await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(800)
  return page
}
const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png` })
const menu = async (page, example) => { await page.locator('.app-top button[aria-expanded]').first().click(); await page.getByRole('menuitem', { name: new RegExp(example) }).or(page.getByRole('button', { name: new RegExp(example) })).first().click(); await page.waitForTimeout(600) }
const node = (page, name) => page.locator('.react-flow__node', { hasText: name }).first()

// 1. 처음 화면(1280×720): 아무것도 고르지 않음
{
  const page = await open(1280, 720)
  await page.waitForTimeout(2500)
  await shot(page, '01-first'); await count(page, '01-first')
  // 2. 요소에 포인터
  await node(page, 'API 서버').hover(); await page.waitForTimeout(700)
  await shot(page, '02-hover')
  // 3. API 서버를 고름
  await node(page, 'API 서버').click(); await page.mouse.move(640, 700); await page.waitForTimeout(900)
  await shot(page, '03-selected'); await count(page, '03-selected')
  // 4. 비용 내역
  await page.locator('.cost-menu button').click(); await page.waitForTimeout(400)
  await shot(page, '04-cost'); await page.keyboard.press('Escape')
  await page.close()
}
// 5. 가장 바쁜 화면: 노드를 나눠 쓰는 예시, 트래픽이 뛴 뒤, API 를 고름
{
  const page = await open(1280, 720)
  try {
    await menu(page, '노드를 나눠 쓰는')
    await page.getByRole('radio', { name: '16배', exact: true }).check()
    await page.waitForTimeout(6500)
    await page.getByRole('button', { name: '멈춤' }).click()
    const api = page.locator('.react-flow__node').filter({ hasText: /api/i }).first()
    await api.click(); await page.mouse.move(640, 700); await page.waitForTimeout(900)
    await shot(page, '05-busy'); await count(page, '05-busy')
    // 6. 클러스터를 고름 + 패널을 편다
    await page.getByText('EKS 클러스터').first().click(); await page.mouse.move(640, 700); await page.waitForTimeout(900)
    await shot(page, '06-cluster'); await count(page, '06-cluster')
  } catch (e) { console.log('busy 실패', String(e).slice(0, 300)) }
  await page.close()
}
// 7. 넓은 화면(1440×900)에서 고른 것
{
  const page = await open(1440, 900)
  await page.waitForTimeout(2000)
  await node(page, 'API 서버').click(); await page.mouse.move(700, 880); await page.waitForTimeout(900)
  await shot(page, '07-wide-selected'); await count(page, '07-wide-selected')
  await page.close()
}
// 8. 폰(390×844)
{
  const page = await open(390, 844)
  await page.waitForTimeout(2000)
  await shot(page, '08-phone'); await count(page, '08-phone')
  await page.close()
}
writeFileSync(`${OUT}/stats.json`, JSON.stringify(stats, null, 1))
await browser.close()
