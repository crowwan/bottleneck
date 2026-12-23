import type { ReactNode } from 'react'
import type { FieldText } from '../controls/useDraft'
import { useWordTip } from '../tip/useWordTip'
import { WordTip } from '../tip/WordTip'
import { FieldInput } from './fields'
import './Panel.css'

// 고른 것이 없을 때는 아무것도 받지 않는다
type EmptyPanelProps = { head?: undefined; onDelete?: undefined; children?: undefined }
type FilledPanelProps = {
  head: ReactNode // ElementHead, ConnectionHead 또는 제목 한 줄
  onDelete?(): void // 없으면 "지우기" 단추가 없다
  children?: ReactNode // 줄들(fields.tsx)
}

// 설정 패널의 틀(SPEC-003 "화면 틀"): 오른쪽 --panel-w 폭, 늘 열려 있다. 머리, 줄 목록, 맨 아래 "지우기".
// 고른 것이 없으면 안내 한 줄. 내용이 길면 패널만 세로로 스크롤한다
export function SettingsPanel(props: EmptyPanelProps | FilledPanelProps) {
  return (
    <aside className="settings-panel" aria-label="설정">
      {props.head === undefined ? (
        <p className="panel-note">요소나 연결 선을 고르면 설정이 여기에 나옵니다</p>
      ) : (
        <>
          {props.head}
          <div className="panel-rows">{props.children}</div>
          {props.onDelete && (
            <button type="button" className="panel-delete" onClick={props.onDelete}>
              지우기
            </button>
          )}
        </>
      )}
    </aside>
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
