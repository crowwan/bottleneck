import type { ReactNode } from 'react'
import type { FieldText } from '../controls/useDraft'
import { KindIcon } from '../element/KindIcon'
import { panelWords } from '../language/words/panel'
import { Card } from '../layout/Card'
import type { Kind } from '../sim/architecture'
import { useWordTip } from '../tip/useWordTip'
import { WordTip } from '../tip/WordTip'
import { FieldInput } from './fields'
import './Panel.css'

type SettingsPanelProps = {
  head: ReactNode // ElementHead, ConnectionHead 또는 제목 한 줄
  onDelete?(): void // 없으면 "지우기" 단추가 없다
  now?: ReactNode // "지금" 구역. 읽을 것이 없으면(Route 53 · 연결 · 여럿) 넘기지 않는다
  graph?: ReactNode // "그래프" 구역의 요소 그래프. 그릴 것이 없으면(발생원 · Route 53 · 연결 · 여럿 · 클러스터) 넘기지 않는다
  children?: ReactNode // "설정" 구역의 줄들(fields.tsx). 고칠 것이 없으면(발생원 · 꺼내기) 넘기지 않는다
  events?: ReactNode // 묶음 "Events"(LiveEventsGroup). Deployment · 노드 · 클러스터의 카드에만 있다(SPEC-023)
  learn?: ReactNode // 묶음 "알아보기"(LearnGroup)
}

// 고른 것을 카드의 구역에 담는다(SPEC-014 "카드"): 머리(오른쪽 끝에 "지우기") → 지금 → 그래프 → 설정 → Events → 알아보기. 없는 구역은 건너뛴다
export function SettingsPanel({ head, onDelete, now, graph, children, events, learn }: SettingsPanelProps) {
  return (
    <Card
      head={
        <div className="panel-top">
          {head}
          {onDelete && (
            <button type="button" className="panel-delete" onClick={onDelete}>
              {panelWords().remove}
            </button>
          )}
        </div>
      }
      now={now}
      graph={graph}
      settings={children && <div className="panel-rows">{children}</div>}
      events={events}
      learn={learn}
    />
  )
}

type ElementHeadProps = {
  kind: Kind
  kindLabel: string
  kindHint?: string
  name: FieldText
  badge?: ReactNode // 상태 배지. 괜찮으면 아무것도 그리지 않는다
  readOnly?: boolean
}

// 요소의 머리: 종류 그림, 이름 칸(Enter·떠날 때 반영), 그 아래에 종류와 상태 배지. 종류에 설명이 있으면(Deployment) 올리거나 포커스가 가면 뜬다. readOnly 면 칸이 보이기만 하고 고칠 수 없다
export function ElementHead({ kind, kindLabel, kindHint, name, badge, readOnly }: ElementHeadProps) {
  return (
    <>
      <span className="panel-kind-icon">
        <KindIcon kind={kind} />
      </span>
      <div className="panel-head">
        <FieldInput {...name} className="panel-name" ariaLabel={panelWords().name} readOnly={readOnly} />
        <div className="panel-state">
          {kindHint === undefined ? <span className="panel-kind">{kindLabel}</span> : <HintedKind word={kindLabel} hint={kindHint} />}
          {badge}
        </div>
      </div>
    </>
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
      <h2 className="panel-title" aria-label={panelWords().fromTo(from, to)}>
        {from} → {to}
      </h2>
      <span className="panel-kind">{modeLabel}</span>
    </div>
  )
}
