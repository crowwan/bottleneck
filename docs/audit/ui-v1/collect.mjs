// 고른 화면 둘에서 보이는 글자 조각마다 자리·크기·굵기를 모은다(겹쳐 그릴 표시용)
import { chromium } from 'playwright'
import { writeFileSync } from 'node:fs'
const URL = 'https://bottleneck-red.vercel.app/'
const OUT = process.argv[2]
const browser = await chromium.launch()
const pieces = () => {
  const regions = [['top', '.app-top'], ['palette', '.palette, [class*="palette"]'], ['canvas', '.react-flow'], ['strip', '.graph-strip'], ['panel', 'aside'], ['controls', '.app-controls']]
  const out = []
  for (const [name, sel] of regions) {
    const root = document.querySelector(sel); if (!root) continue
    const rr = root.getBoundingClientRect()
    out.push({ region: name, box: [rr.left, rr.top, rr.width, rr.height] })
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) {
      const node = walker.currentNode, t = node.textContent.trim(), el = node.parentElement
      if (!t || !el) continue
      const range = document.createRange(); range.selectNodeContents(node)
      const r = range.getBoundingClientRect(); const s = getComputedStyle(el)
      if (r.width < 1 || r.height < 1 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue
      if (s.visibility === 'hidden' || s.clipPath === 'inset(50%)' || s.clip === 'rect(0px, 0px, 0px, 0px)') continue
      // 스크롤에 잘려 안 보이는 것
      let p = el, hidden = false
      while (p && p !== document.body) { const ps = getComputedStyle(p); if (/(auto|scroll|hidden)/.test(ps.overflowY + ps.overflowX)) { const pr = p.getBoundingClientRect(); if (r.top >= pr.bottom || r.bottom <= pr.top || r.left >= pr.right || r.right <= pr.left) hidden = true } p = p.parentElement }
      if (hidden) continue
      const inControl = !!el.closest('button, select, label, [role="radio"]')
      out.push({ region: name, t: t.slice(0, 40), x: r.left, y: r.top, w: r.width, h: r.height, size: parseFloat(s.fontSize), weight: +s.fontWeight, color: s.color, control: inControl, tag: el.closest('button') ? 'button' : el.tagName.toLowerCase() })
    }
    for (const input of root.querySelectorAll('input:not([type=range]):not([type=file]):not([type=radio]), select')) {
      const r = input.getBoundingClientRect(); if (r.width < 1 || r.top > innerHeight) continue
      const s = getComputedStyle(input)
      out.push({ region: name, t: input.tagName === 'SELECT' ? input.selectedOptions[0]?.textContent.slice(0, 40) : input.value, x: r.left, y: r.top, w: r.width, h: r.height, size: parseFloat(s.fontSize), weight: +s.fontWeight, color: s.color, control: true, tag: input.tagName.toLowerCase(), value: true })
    }
  }
  return out
}
const open = async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2, locale: 'ko-KR' })
  const page = await context.newPage()
  await page.goto(URL); await page.waitForSelector('.react-flow__node'); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(800)
  return page
}
const data = {}
{
  const page = await open(); await page.waitForTimeout(2500)
  await page.getByRole('button', { name: '멈춤' }).click()
  data.first = await page.evaluate(pieces); await page.screenshot({ path: `${OUT}/a-first.png` })
  await page.locator('.react-flow__node', { hasText: 'API 서버' }).first().click(); await page.mouse.move(640, 700); await page.waitForTimeout(900)
  data.selected = await page.evaluate(pieces); await page.screenshot({ path: `${OUT}/a-selected.png` })
  await page.close()
}
{
  const page = await open()
  await page.locator('.app-top button[aria-expanded]').first().click()
  await page.getByRole('menuitem', { name: /노드를 나눠 쓰는/ }).or(page.getByRole('button', { name: /노드를 나눠 쓰는/ })).first().click(); await page.waitForTimeout(600)
  await page.getByRole('radio', { name: '16배', exact: true }).check(); await page.waitForTimeout(6500)
  await page.getByRole('button', { name: '멈춤' }).click()
  await page.locator('.react-flow__node').filter({ hasText: /api/i }).first().click(); await page.mouse.move(640, 700); await page.waitForTimeout(900)
  data.busy = await page.evaluate(pieces); await page.screenshot({ path: `${OUT}/a-busy.png` })
  await page.close()
}
writeFileSync(`${OUT}/pieces.json`, JSON.stringify(data))
await browser.close()
