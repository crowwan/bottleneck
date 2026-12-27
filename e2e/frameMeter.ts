import { expect, test, type CDPSession, type Page } from '@playwright/test'

// 프레임을 재는 도우미(SPEC-014 AC-38. SPEC-015 AC-28 · SPEC-017 AC-27 도 이것을 쓴다).
// 견주는 값은 프레임 하나에 메인 스레드가 쓴 CPU 시간이다. 이것이 16.7ms 안이면 60프레임을 지킬 수 있다.
// 프레임 사이의 간격으로 견주지 않는 까닭: 같이 도는 다른 테스트와 CI 의 다른 일이 CPU 를 나눠 가지면 앱이 그대로여도 늘어난다.
// CPU 시간은 메인 스레드가 실제로 돈 시간만이라 기다린 시간이 들지 않는다. 간격은 손으로 볼 때를 위해 같이 돌려준다

export const FRAME_MS = 1000 / 60

const SKIPPED_FRAMES = 60 // 버리는 앞부분: 처음 그리기와 코드 데우기
const WINDOWS = 5
const FRAMES_PER_WINDOW = 60 // 창 하나에 계산의 1초마다 하는 일(그래프의 새 점)이 고루 든다

export type FrameWork = {
  cpu: number // 창마다의 프레임당 CPU 시간(ms) 가운데 가운데 값. 창 하나가 튀어도(가비지 모으기) 흔들리지 않는다
  cpuWindows: readonly number[]
  intervalMedian: number // 프레임 사이의 간격(ms). 견주지 않고 적어만 둔다
  intervalP95: number
}

export async function measureFrames(page: Page): Promise<FrameWork> {
  const session = await page.context().newCDPSession(page)
  await session.send('Performance.enable', { timeDomain: 'threadTicks' })
  await passFrames(page, SKIPPED_FRAMES)

  const cpuWindows: number[] = []
  const intervals: number[] = []
  for (let index = 0; index < WINDOWS; index += 1) {
    const before = await taskSeconds(session)
    intervals.push(...(await passFrames(page, FRAMES_PER_WINDOW)))
    cpuWindows.push((((await taskSeconds(session)) - before) * 1000) / FRAMES_PER_WINDOW)
  }
  await session.detach()
  return { cpu: quantile(cpuWindows, 0.5), cpuWindows, intervalMedian: quantile(intervals, 0.5), intervalP95: quantile(intervals, 0.95) }
}

// 잡은 블록을 두 점 사이로 오가며 끄는 동안의 프레임. 한 번에 격자 한 칸 넘게 움직여 프레임마다 맞는 자리를 새로 찾게 한다
export async function measureDragging(page: Page, from: { x: number; y: number }, to: { x: number; y: number }): Promise<FrameWork & { moves: number }> {
  const steps = 24
  let [moves, measuring] = [0, true]
  const measured = measureFrames(page).finally(() => (measuring = false))
  while (measuring) {
    const turn = moves % (steps * 2)
    const at = (turn < steps ? turn : steps * 2 - turn) / steps
    await page.mouse.move(from.x + (to.x - from.x) * at, from.y + (to.y - from.y) * at)
    moves += 1
  }
  return { ...(await measured), moves }
}

export function expectSmooth(work: FrameWork, when: string): void {
  test.info().annotations.push({ type: `프레임 — ${when}`, description: JSON.stringify(work) })
  expect(work.cpu, `${when} ${JSON.stringify(work)}`).toBeLessThan(FRAME_MS)
}

// 프레임 count 개를 지나며 그 사이의 간격(ms)을 적는다
async function passFrames(page: Page, count: number): Promise<number[]> {
  return page.evaluate(
    (frames) =>
      new Promise<number[]>((resolve) => {
        const times: number[] = []
        const tick = (time: number): void => {
          times.push(time)
          if (times.length > frames) resolve(times.slice(1).map((at, index) => at - times[index]))
          else requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)
      }),
    count,
  )
}

async function taskSeconds(session: CDPSession): Promise<number> {
  const { metrics } = await session.send('Performance.getMetrics')
  const task = metrics.find(({ name }) => name === 'TaskDuration')
  if (task === undefined) throw new Error('메인 스레드의 일을 재지 못했다')
  return task.value
}

function quantile(values: readonly number[], share: number): number {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))]
}
