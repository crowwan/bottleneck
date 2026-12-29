import { Fragment, useId, type ChangeEvent, type KeyboardEvent, type ReactNode, type Ref } from 'react'
import { Slider } from '../controls/Slider'
import type { FieldText } from '../controls/useDraft'
import { formatPercent } from '../display/format'
import { panelWords } from '../language/words/panel'
import { useWordTip } from '../tip/useWordTip'
import { WordTip } from '../tip/WordTip'
import './Panel.css'

// 설정 패널의 줄(SPEC-003 "설정 패널: 요소·연결"). 값과 처리기만 받는다. 아키텍처·계산을 모르고, 치는 중의 글자(초안)와
// 범위 알림 문장도 받는 쪽이 정한다(SPEC-002 트래픽 숫자 칸처럼 Enter·떠날 때 반영, 틀리면 알림, 떠나면 앞 값으로).
// 칸이 받는 값의 모양(FieldText)은 초안 규칙과 함께 src/controls/useDraft 에 있다

type FieldInputProps = FieldText & {
  id?: string
  className: string
  ariaLabel?: string
  describedBy?: string
  inputMode?: 'decimal'
  readOnly?: boolean
}

// 글자 칸 하나. 이름 칸(머리)과 숫자 칸이 같이 쓴다.
// 칸의 Esc 는 칸의 것이다: 친 글자만 버리고 문서까지 올라가지 않는다(앱의 Esc 가 고른 것을 풀지 않게)
export function FieldInput({ text, alert, onTextChange, onCommit, onLeave, onCancel, id, className, ariaLabel, describedBy, inputMode, readOnly }: FieldInputProps) {
  function onKey(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.key === 'Enter') onCommit()
    if (event.key === 'Escape') {
      event.stopPropagation()
      onCancel?.()
    }
  }
  return (
    <input
      type="text"
      id={id}
      className={`panel-input ${className}`}
      aria-label={ariaLabel}
      aria-describedby={describedBy || undefined}
      aria-invalid={alert ? true : undefined}
      inputMode={inputMode}
      readOnly={readOnly}
      value={text}
      onChange={(event: ChangeEvent<HTMLInputElement>) => onTextChange(event.target.value)}
      onKeyDown={onKey}
      onBlur={onLeave ?? onCommit}
    />
  )
}

type NumberFieldProps = FieldText & {
  label: string
  hint?: string // 레이블에 올리거나 칸에 포커스가 가면 뜨는 설명 한 줄
  aside?: ReactNode // 레이블 바로 옆의 단추(준비까지의 알아보기)
  unit?: string // 칸 뒤의 단위 글자(ms, 초, %, 번)
}

// 숫자 칸: 레이블 왼쪽, 칸과 단위 오른쪽. 알림이 있으면 칸 아래 한 줄
export function NumberField({ label, hint, aside, unit, ...field }: NumberFieldProps) {
  const ids = useFieldIds()
  return (
    <div className="panel-field">
      <NumberRow ids={ids} label={label} hint={hint} aside={aside} unit={unit} field={field} />
      <FieldAlert id={ids.alert} alert={field.alert} />
    </div>
  )
}

type SliderFieldProps = Omit<NumberFieldProps, 'aside'> & {
  slider: {
    value: number
    max: number // 개수는 처음 값의 4배(숫자 칸에 더 큰 값을 넣으면 늘어난다), 적중률·비율은 100
    valueText: string // 읽는 값("16개", "70%")
    onChange(value: number): void // 움직이는 동안 바로
    onSettle?(): void // 끌기를 놓거나 슬라이더를 떠날 때
  }
}

// 슬라이더 + 숫자 칸: 첫 줄에 레이블과 숫자 칸, 둘째 줄에 줄 폭 전체의 슬라이더(트래픽 슬라이더와 같은 모양)
export function SliderField({ label, hint, unit, slider, ...field }: SliderFieldProps) {
  const ids = useFieldIds()
  return (
    <div className="panel-field">
      <NumberRow ids={ids} label={label} hint={hint} unit={unit} field={field} />
      <Slider className="panel-slider" label={label} {...slider} />
      <FieldAlert id={ids.alert} alert={field.alert} />
    </div>
  )
}

type SelectOptions = {
  value: string
  options: ReadonlyArray<{ value: string; label: string; disabled?: boolean }>
  onChange(value: string): void
}

type SelectFieldProps = SelectOptions & {
  label: string
  aside?: ReactNode // 레이블 바로 옆의 단추(방식의 알아보기)
  alert?: string | null // 고른 것을 받지 않았을 때 칸 아래 한 줄
  onLeave?(): void // 칸을 떠날 때(알림을 지우는 쪽)
}

// 고르는 칸(제품·방식·한 번에 늘리기): 레이블 왼쪽, 칸 오른쪽
export function SelectField({ label, aside, alert, ...select }: SelectFieldProps) {
  const ids = useFieldIds()
  return (
    <div className="panel-field">
      <div className="panel-row">
        <span className="panel-label-group">
          <label htmlFor={ids.input} className="panel-label">
            {label}
          </label>
          {aside}
        </span>
        <Select id={ids.input} describedBy={alert ? ids.alert : undefined} {...select} />
      </div>
      <FieldAlert id={ids.alert} alert={alert} />
    </div>
  )
}

export type SelectBoxProps = SelectOptions & { name: string }

// 레이블이 보이지 않는 고르는 칸(조작 줄의 모양·시험 길이). 이름은 보조 기술에만 있다
export function SelectBox({ name, ...select }: SelectBoxProps) {
  return <Select ariaLabel={name} {...select} />
}

// 표준 select. 화살표 모양만 직접 그린다
function Select({ id, ariaLabel, describedBy, value, options, onChange, onLeave }: SelectOptions & { id?: string; ariaLabel?: string; describedBy?: string; onLeave?(): void }) {
  return (
    <span className="panel-select">
      <select
        id={id}
        aria-label={ariaLabel}
        aria-describedby={describedBy}
        className="panel-input"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onLeave}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value} disabled={option.disabled}>
            {option.label}
          </option>
        ))}
      </select>
    </span>
  )
}

type SwitchFieldProps = {
  label: string
  hint?: string // 레이블에 올리거나 스위치에 포커스가 가면 뜨는 설명 한 줄
  aside?: ReactNode // 레이블 바로 옆의 단추(장애의 알아보기)
  checked: boolean
  onChange(checked: boolean): void
}

// 켬/끔(자동 확장): 표준 체크박스에 스위치 역할. 줄 전체가 레이블이라 어디를 눌러도 바뀐다.
// 길·손잡이와 "켬"·"끔" 글자로 보이고(색만으로 알리지 않는다), 보조 기술은 스위치의 상태로 읽는다
export function SwitchField({ label, hint, aside, checked, onChange }: SwitchFieldProps) {
  const id = useId()
  const { id: tipId, anchor, pointer, focus, describedBy } = useWordTip<HTMLSpanElement>()
  const name = (
    <span className="panel-label" data-hint={hint ? true : undefined} {...(hint && pointer)}>
      {label}
    </span>
  )
  const control = (
    <span ref={anchor} className="switch" {...(hint && focus)}>
      <input type="checkbox" role="switch" id={id} aria-describedby={hint ? describedBy : undefined} checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span className="switch-track" aria-hidden="true">
        <span className="switch-knob" />
      </span>
      <span className="switch-text" aria-hidden="true">
        {checked ? panelWords().on : panelWords().off}
      </span>
      {hint && describedBy && <WordTip id={tipId} hint={hint} anchor={anchor} />}
    </span>
  )
  if (!aside) {
    return (
      <label className="panel-row">
        {name}
        {control}
      </label>
    )
  }
  // 단추를 레이블 안에 두면 스위치의 이름에 단추의 이름이 섞인다. 레이블을 둘로 나눠 이름과 스위치를 저마다 누를 수 있게 한다
  return (
    <div className="panel-row">
      <span className="panel-label-group">
        <label htmlFor={id}>{name}</label>
        {aside}
      </span>
      <label htmlFor={id}>{control}</label>
    </div>
  )
}

// 접는 묶음의 펼침과 요약(SPEC-008). 펼침 상태는 갖지 않고 받는다
export type GroupFold = {
  summary: ReactNode // 접혔을 때 제목 아래 한 줄("사용률 70% · 15초마다"). 색으로 가를 말이 있을 때만 글자가 아니다(Events 의 "Warning 2")
  open: boolean
  onToggle(): void
}

type FieldGroupProps = {
  title: string
  children: ReactNode
  fold: GroupFold
  headRef?: Ref<HTMLButtonElement> // 접는 단추. 안의 것이 사라져 포커스를 돌려줄 때 쓴다
  action?: ReactNode // 제목 줄의 오른쪽 끝에 놓이는 단추. 접힌 동안에도 있다
}

// 접는 묶음: 제목이 묶음의 이름이자 접는 단추다. 접힌 동안 줄을 그리지 않는다
export function FieldGroup({ title, children, fold: { summary, open, onToggle }, headRef, action }: FieldGroupProps) {
  const id = useId()
  const ids = { title: `${id}-title`, summary: `${id}-summary`, body: `${id}-body` }
  return (
    <div className="panel-fold" role="group" aria-labelledby={ids.title}>
      <button
        ref={headRef}
        type="button"
        className="panel-fold-head"
        aria-expanded={open}
        aria-controls={open ? ids.body : undefined}
        aria-labelledby={ids.title}
        aria-describedby={open ? undefined : ids.summary}
        onClick={onToggle}
      >
        <span className="panel-fold-title">
          <span id={ids.title}>{title}</span>
          <span className="panel-fold-chevron" aria-hidden="true">
            ▾
          </span>
        </span>
        {!open && (
          <span id={ids.summary} className="panel-fold-summary">
            {summary}
          </span>
        )}
      </button>
      {action && <div className="panel-fold-action">{action}</div>}
      {open && (
        <div id={ids.body} className="panel-rows">
          {children}
        </div>
      )}
    </div>
  )
}

// 설명 한 줄: 칸의 값에서 나온 문장("노드 하나에 시간당 $0.10")
export function PanelNote({ children }: { children: string }) {
  return <p className="panel-note">{children}</p>
}

// 지금 몫 한 줄: 로드 밸런서에서 나가는 호출이 비율대로 나눠 갖는 몫(SPEC-001)
export function ShareNote({ count, share }: { count: number; share: number }) {
  return (
    <p className="panel-note">
      {panelWords().shareOf(count)} <b className="panel-share">{formatPercent(share)}</b>
    </p>
  )
}

type FieldIds = { input: string; unit: string; alert: string }

function useFieldIds(): FieldIds {
  const id = useId()
  return { input: `${id}-input`, unit: `${id}-unit`, alert: `${id}-alert` }
}

type NumberRowProps = { ids: FieldIds; label: string; hint?: string; aside?: ReactNode; unit?: string; field: FieldText }

// 레이블과 숫자 칸의 한 줄. 설명이 있으면 레이블에 올릴 때는 포인터 곁에, 칸에 포커스가 가면 줄 옆(패널 밖)에 뜬다
function NumberRow({ ids, label, hint, aside, unit, field }: NumberRowProps) {
  const { id, anchor, pointer, focus, describedBy } = useWordTip<HTMLDivElement>()
  const name = (
    <label htmlFor={ids.input} className="panel-label" data-hint={hint ? true : undefined} {...(hint && pointer)}>
      <BreakableLabel label={label} />
    </label>
  )
  return (
    <div ref={anchor} className="panel-row" {...(hint && focus)}>
      {aside ? (
        <span className="panel-label-group">
          {name}
          {aside}
        </span>
      ) : (
        name
      )}
      <NumberInput ids={ids} unit={unit} hintId={describedBy} field={field} />
      {hint && describedBy && <WordTip id={id} hint={hint} anchor={anchor} />}
    </div>
  )
}

// 점으로 이은 말("requests.memory")은 한 낱말이라 자리가 모자라면 칸을 오른쪽으로 민다. 점 뒤에서만 줄이 바뀔 수 있게 한다(글자는 그대로다)
function BreakableLabel({ label }: { label: string }) {
  return label.split(/(?<=\.)/).map((part, index) => (
    <Fragment key={part}>
      {index > 0 && <wbr />}
      {part}
    </Fragment>
  ))
}

// 숫자 칸과 단위. 단위·알림·떠 있는 설명은 칸의 설명으로 읽힌다(이름은 레이블)
function NumberInput({ ids, unit, hintId, field }: { ids: FieldIds; unit?: string; hintId?: string; field: FieldText }) {
  const describedBy = [unit ? ids.unit : '', field.alert ? ids.alert : '', hintId].filter(Boolean).join(' ')
  return (
    <span className="panel-number">
      <FieldInput {...field} id={ids.input} className="panel-input-number" inputMode="decimal" describedBy={describedBy} />
      {/* 단위가 없어도 자리는 남겨 줄마다 칸 끝이 맞는다 */}
      <span id={unit ? ids.unit : undefined} className="panel-unit">
        {unit}
      </span>
    </span>
  )
}

// 칸 아래 알림 한 줄: 빨강을 쓰지 않고 기호와 문장으로 알린다(요소의 무너짐과 헷갈리지 않게, design.md 오버라이드)
export function FieldAlert({ id, alert }: { id: string; alert?: string | null }) {
  if (!alert) return null
  return (
    <p className="panel-alert">
      <span className="panel-alert-mark" aria-hidden="true">
        !
      </span>
      <span id={id}>{alert}</span>
    </p>
  )
}
