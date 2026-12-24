import type { ReactNode } from 'react'
import type { FieldText } from '../controls/useDraft'
import { Card } from '../layout/Card'
import { useWordTip } from '../tip/useWordTip'
import { WordTip } from '../tip/WordTip'
import { FieldInput } from './fields'
import './Panel.css'

type SettingsPanelProps = {
  head: ReactNode // ElementHead, ConnectionHead 또는 제목 한 줄
  onDelete?(): void // 없으면 "지우기" 단추가 없다
  children?: ReactNode // 줄들(fields.tsx)
}

// 고른 것의 설정을 카드에 담는다(SPEC-014 "카드"): 머리, 줄 목록, 맨 아래 "지우기". 내용이 길면 머리는 두고 몸만 스크롤한다.
// 줄을 구역(지금 · 그래프 · 설정 · 알아보기)으로 나누는 것은 #308 의 일이라 모두 설정 구역에 있다
export function SettingsPanel({ head, onDelete, children }: SettingsPanelProps) {
  return (
    <Card
      head={head}
      settings={
        <>
          <div className="panel-rows">{children}</div>
          {onDelete && (
            <button type="button" className="panel-delete" onClick={onDelete}>
              지우기
            </button>
          )}
        </>
      }
    />
  )
}

// 요소의 머리: 이름 칸(Enter·떠날 때 반영) 아래에 종류. 종류에 설명이 있으면(Deployment) 올리거나 포커스가 가면 뜬다. readOnly 면 칸이 보이기만 하고 고칠 수 없다
export function ElementHead({ kindLabel, kindHint, name, readOnly }: { kindLabel: string; kindHint?: string; name: FieldText; readOnly?: boolean }) {
  return (
    <div className="panel-head">
      <FieldInput {...name} className="panel-name" ariaLabel="이름" readOnly={readOnly} />
      {kindHint === undefined ? <span className="panel-kind">{kindLabel}</span> : <HintedKind word={kindLabel} hint={kindHint} />}
    </div>
  )
}

// 설명이 있는 종류의 말. 키보드로도 읽게 단추다(올림·누르기·포커스에 설명이 뜨고 그 밖에 하는 일은 없다)
function HintedKind({ word, hint }: { word: string; hint: string }) {
  const { id, anchor, pointer, focus, describedBy } = useWordTip<HTMLButtonElement>()
  return (
    <button ref={anchor} type="button" className="panel-kind" data-hint aria-describedby={describedBy} {...pointer} {...focus}>
      {word}
      {describedBy && <WordTip id={id} hint={hint} anchor={anchor} />}
    </button>
  )
}

// 연결의 머리: "앞 → 뒤" 아래에 방식. 제목은 화살표 대신 "앞에서 뒤까지"로 읽힌다(연결 선의 이름과 같은 말)
export function ConnectionHead({ from, to, modeLabel }: { from: string; to: string; modeLabel: string }) {
  return (
    <div className="panel-head">
      <h2 className="panel-title" aria-label={`${from}에서 ${to}까지`}>
        {from} → {to}
      </h2>
      <span className="panel-kind">{modeLabel}</span>
    </div>
  )
}
