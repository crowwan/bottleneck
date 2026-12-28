import { expect, type Page } from '@playwright/test'
import { RELEASE_NOTES } from '../src/release/notes'
import type { Example } from '../src/sim/examples'
import { documentFromExample } from '../src/workspace/document'
import { saveWorkspace } from '../src/workspace/storage'
import { canvasOf } from './docPage'

// 영어 화면을 보는 E2E 가 같이 쓰는 도우미(SPEC-021)

// 트래픽을 다섯 배로 올린 예시: 기본값에서는 버티는 예시도 무너진다
export function louder({ architecture, ...example }: Example): Example {
  const elements = architecture.elements.map((element) => (element.kind === 'source' ? { ...element, settings: { ...element.settings, requestsPerSecond: element.settings.requestsPerSecond * 5 } } : element))
  return { ...example, architecture: { ...architecture, elements } }
}

// 예시를 저장된 문서로 두고 영어로 연다. 이름 메뉴의 글자에 기대지 않는다. 시계는 손으로 넘긴다
export async function openEnglishExample(page: Page, example: Example): Promise<void> {
  const items: [string, string][] = []
  saveWorkspace({ getItem: () => null, setItem: (key, text) => items.push([key, text]), removeItem: () => undefined }, { current: documentFromExample(example), kept: null })
  items.push(['bottleneck.seenVersion', RELEASE_NOTES[0].version]) // 새 버전 알림은 뜨지 않게
  await page.addInitScript((saved) => saved.forEach(([key, text]) => localStorage.setItem(key, text)), items)
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.clock.install({ time: '2026-01-01T00:00:00' })
  await page.goto('/?lang=en')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(canvasOf(page).getByRole('group')).toHaveCount(example.architecture.elements.length)
  await page.clock.pauseAt('2026-01-01T00:10:00')
  await page.evaluate(() => Promise.all(Array.from(document.fonts, (font) => font.load())).then(() => undefined)) // 글꼴 조각마다의 폭이 재는 사이에 바뀌지 않게
}
