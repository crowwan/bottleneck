import type { ReactNode } from 'react'
import type { EntryId } from '../learn/entries'
import { ENTRY_OF_OUTAGE } from '../learn/entryOf'
import { regionWords } from '../language/words/region'
import { PanelNote, SwitchField } from '../panel/fields'
import { MethodLearnButton } from '../panel/LearnOpener'
import { NumberLineField } from '../panel/NumberLineField'
import type { PanelActions } from '../panel/panelActions'
import type { Region } from '../sim/architecture'
import { DEFAULT_OUTAGE, type Outage } from '../sim/failover'

type OutageFieldsProps = {
  region: Region
  duration: number // 시험 길이(초). 시작의 끝이다
  failures: ReactNode // "이 장애로 실패한 요청 약 N건". 도는 계산의 것이라 받는다
  actions: PanelActions
  onLearn(id: EntryId): void // 스위치 "장애" 곁의 단추: "넘어가기" 글을 연다
}

// 리전의 카드의 장애 절(SPEC-020 "장애를 걸기"): 켬 · 끔, 켜면 시작 · 끝까지 · 길이. 값이 시각에 묶여 있어 무엇을 바꾸든 처음부터 다시 돈다.
// "끝까지"가 길이보다 앞이다: 켜면 사라지는 칸이 누른 스위치를 밀지 않는다
export function OutageFields({ region: { id, outage }, duration, failures, actions, onLearn }: OutageFieldsProps) {
  const commandOf = (next: Outage | null) => ({ type: 'setOutage', region: id, outage: next }) as const
  const words = regionWords()
  return (
    <>
      <SwitchField label={words.outage} aside={<MethodLearnButton entryId={ENTRY_OF_OUTAGE} onLearn={onLearn} />} checked={outage !== undefined} onChange={(on) => actions.edit(commandOf(on ? DEFAULT_OUTAGE : null))} />
      {outage && (
        <>
          <NumberLineField line={{ field: 'outage.start', label: words.outageStart, unit: '초', slider: null, value: outage.start, max: duration }} command={(start) => commandOf({ ...outage, start })} actions={actions} />
          <SwitchField label={words.outageToEnd} checked={outage.length === null} onChange={(on) => actions.edit(commandOf({ ...outage, length: on ? null : DEFAULT_OUTAGE.length }))} />
          {outage.length !== null && (
            <NumberLineField line={{ field: 'outage.length', label: words.outageLength, unit: '초', slider: null, value: outage.length }} command={(length) => commandOf({ ...outage, length })} actions={actions} />
          )}
        </>
      )}
      <PanelNote>{words.restarts}</PanelNote>
      {outage && failures}
    </>
  )
}
