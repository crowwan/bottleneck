import { expect, test, type Route } from '@playwright/test'
import { blockNamed, opened } from './docPage'

// 자리를 재는 E2E 가 글꼴이 실리기 전에 재지 않는지(#242). 글꼴 응답을 잡아 두었다가 테스트가 풀어 준다.
// 기다림은 시간에 기대지 않는다: 글꼴 조각을 모두 달라고 한 것을 보고, 아직 끝나지 않았는지 본다

test('여는 도우미는 글꼴 조각이 모두 실린 뒤에 끝난다(아직 그려지지 않은 글자의 조각까지)', async ({ page }) => {
  const held: Route[] = []
  await page.route('**/*.woff2', (route) => {
    held.push(route)
  })
  await page.goto('/')
  await expect(blockNamed(page, '외부 AI API')).toBeVisible()
  const pieces = await page.evaluate(() => document.fonts.size)
  expect(pieces).toBeGreaterThan(0)
  const loaded = () => page.evaluate(() => Array.from(document.fonts).filter((font) => font.status === 'loaded').length)

  let done = false
  const opening = opened(page).then(() => {
    done = true
  })
  // 화면에 있는 글자의 조각만이 아니라 모두 달라고 한다. 응답은 잡혀 있으니 도우미는 끝날 수 없다
  await expect.poll(() => held.length).toBe(pieces)
  expect(await loaded()).toBe(0)
  expect(done).toBe(false)

  await Promise.all(held.map((route) => route.continue()))
  await opening
  expect(await loaded()).toBe(pieces)
})
