import { expect, test, type Page } from '@playwright/test'
import { exampleById } from '../src/sim/examples'
import { blockNamed, boxOf, cardOf, opened } from './docPage'
import { overflowsIn } from './overflow'

// SPEC-024 배포를 걸기(#414) 가운데 실제 배치가 있어야 확인되는 것: 카드의 묶음 "배포"의 글자가 창의 폭과 언어와 글꼴의 폭이 달라도 다 보인다.
// 칸과 단추가 하는 일은 src/AppRollout.test.tsx · src/panel/SelectedPanel.test.tsx, 고른 뒤의 글자 세기는 e2e/type-count.spec.ts

const WORDS = {
  ko: { group: '배포', now: '지금 배포', running: '배포 중', pause: '멈춤', stuck: 'maxSurge 와 maxUnavailable 이 둘 다 0 일 수는 없습니다', card: '고른 것' },
  en: { group: 'Rollout', now: 'Roll out now', running: 'Rolling out', pause: 'Pause', stuck: 'maxSurge and maxUnavailable cannot both be 0', card: 'Selection' },
} as const

async function openCard(page: Page, language: keyof typeof WORDS, width: number): Promise<void> {
  await page.setViewportSize({ width, height: 720 })
  await page.goto(`/?lang=${language}`)
  await opened(page)
  await page.getByRole('button', { name: WORDS[language].pause, exact: true }).click()
  const api = exampleById('asyncQueue', language).architecture.elements.find(({ id }) => id === 'api') // 처음 여는 예시
  await blockNamed(page, api?.name ?? '').press('Enter')
}

for (const language of ['ko', 'en'] as const) {
  // 좁은 화면(760 미만)에는 카드가 없다
  for (const width of [1280, 1024, 760]) {
    test(`SPEC-024 AC-1 AC-3 AC-4 창 폭 ${width}(${language}) 에서 묶음의 칸 · 알림 · 단추가 넓은 글꼴에서도 넘치지 않고, 배포 중으로 바뀌어도 그 아래가 밀리지 않는다`, async ({ page }) => {
      const words = WORDS[language]
      await openCard(page, language, width)
      const card = page.getByRole('region', { name: words.card })
      await card.getByRole('button', { name: words.group, exact: true }).click()
      await card.getByText(words.group, { exact: true }).last().click() // 스위치를 켜면 시작 칸이 생긴다
      await expect(card.getByRole('switch', { name: words.group })).toBeChecked()
      for (const field of ['maxSurge', 'maxUnavailable']) {
        await card.getByRole('textbox', { name: field }).fill('0')
        await card.getByRole('textbox', { name: field }).press('Enter')
      }
      await expect(card.getByText(words.stuck)).toBeVisible()

      // CI 의 글꼴은 로컬보다 넓다
      for (const spacing of ['normal', '0.01em', '0.06em']) {
        await page.evaluate((value) => document.documentElement.style.setProperty('letter-spacing', value), spacing)
        expect(await overflowsIn(page), `글자 사이 ${spacing}`).toEqual([])
      }

      const button = card.getByRole('button', { name: words.now })
      const group = card.getByRole('group', { name: words.group, exact: true })
      await button.focus() // 칸을 떠나 알림이 사라진 뒤에 잰다
      await expect(card.getByText(words.stuck)).toHaveCount(0)
      const before = await boxOf(group)
      await button.click()
      await expect(card.getByRole('button', { name: words.running })).toHaveAttribute('aria-disabled', 'true')
      await expect(card.getByRole('button', { name: words.running })).toBeFocused() // 꺼져도 누른 자리를 잃지 않는다
      expect((await boxOf(group)).height).toBe(before.height)
      expect(await overflowsIn(page)).toEqual([])
    })
  }
}

test('SPEC-024 AC-3 키보드로 "지금 배포"를 누르면 단추 곁에 실제의 명령이 떠 있고, 이어 가면 클러스터에 새 파드가 뜬다', async ({ page }) => {
  await openCard(page, 'ko', 1280)
  await cardOf(page).getByRole('button', { name: '클러스터', exact: true }).click()
  const cluster = cardOf(page).getByRole('img', { name: /^EKS 클러스터\. / })
  await expect(cluster).toHaveAccessibleName(/API 서버 파드 Ready 16\.?$/)
  await cardOf(page).getByRole('button', { name: '배포', exact: true }).click()
  await cardOf(page).getByRole('textbox', { name: 'maxUnavailable' }).focus()
  await page.keyboard.press('Tab')
  await expect(cardOf(page).getByRole('button', { name: '지금 배포' })).toBeFocused()
  await expect(page.getByRole('tooltip')).toHaveText('kubectl rollout restart')
  await page.keyboard.press('Enter')
  // 멈춘 채다: 다음 한 걸음의 모습(새 파드 넷이 기다린다)
  await expect(cluster).toHaveAccessibleName(/16.*4/)
})
