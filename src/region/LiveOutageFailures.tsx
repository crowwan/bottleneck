import { useSyncExternalStore } from 'react'
import type { GraphHistory } from '../graph/history'
import { PanelNote } from '../panel/fields'
import { outageFailuresText } from './regionText'

// 이 장애로 실패한 요청의 수(SPEC-020 AC-16). 기록의 박자(1초)로 바뀌고, 아직 실패가 없으면 줄이 없다
export function LiveOutageFailures({ history, region }: { history: GraphHistory; region: string }) {
  const text = useSyncExternalStore(history.subscribe, () => outageFailuresText(history.readOutageFailures(region)))
  return text && <PanelNote>{text}</PanelNote>
}
