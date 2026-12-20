// 점을 그리는 쪽을 화면에 붙이는 훅. 캔버스가 계산 고리 하나에 하나 만든다
import { useEffect, useMemo } from 'react'
import type { FrameSource, SimLoop } from '../loop/simLoop'
import { browserFrames } from '../loop/useSimLoop'
import { createDotDriver, type DotDriver, type MotionPreference } from './dotDriver'
import { readDotTokens } from './dotTokens'

// 브라우저의 동작 줄이기 설정
function reducedMotionQuery(): MotionPreference {
  const query = matchMedia('(prefers-reduced-motion: reduce)')
  return {
    reduced: () => query.matches,
    subscribe(listener) {
      query.addEventListener('change', listener)
      return () => query.removeEventListener('change', listener)
    },
  }
}

// 프레임과 동작 줄이기. 테스트가 넣는다. 없으면 브라우저 것
export type DotSources = { frames?: FrameSource; motion?: MotionPreference }

export function useDotDriver(loop: SimLoop, { frames = browserFrames, motion }: DotSources = {}): DotDriver {
  // 계산 고리 하나에 하나. 토큰은 만들 때 한 번 읽는다
  const driver = useMemo(() => {
    const root = getComputedStyle(document.documentElement)
    const tokens = readDotTokens((name) => root.getPropertyValue(name))
    return createDotDriver({ loop, frames, motion: motion ?? reducedMotionQuery(), ...tokens })
  }, [loop, frames, motion])

  useEffect(() => {
    driver.start()
    return () => driver.stop()
  }, [driver])

  return driver
}
