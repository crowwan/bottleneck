// 판 5 가 쓴 글자(savedV5)와 앞 판의 결과(v5Runs)가 있는 예시 여섯. 일곱째 "메모리가 먼저 차는 워커"는 요청량이 있어야 하는 예시라 판 6 부터 있다(SPEC-012 #272)
import { exampleBeforeFrames } from './examplesBeforeFrames'

export const V5_EXAMPLES = (['apiDb', 'cachedApi', 'asyncQueue', 'autoscaleApi', 'idleWorker', 'sharedNodes'] as const).map((id) => ({ ...exampleBeforeFrames(id), id }))
