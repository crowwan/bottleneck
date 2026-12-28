import { useId, type ReactNode } from 'react'
import type { FieldText } from '../controls/useDraft'
import { docWords } from '../language/words/doc'
import { FieldInput } from '../panel/fields'
import type { Architecture } from '../sim/architecture'
import type { SaveState } from '../workspace/workspaceStore'
import { ArchitectureThumb } from './ArchitectureThumb'
import './Doc.css'

type DocMenuProps = {
  id?: string // 이름 단추의 aria-controls 가 가리킨다
  name: FieldText // 이름 칸(설정 패널의 이름 칸과 같은 칸·같은 초안 규칙. 규칙은 받는 쪽이 useDraft 로)
  saveState: SaveState
  children?: ReactNode // 방금 것 줄(KeptRow), 묶음(MenuGroup)들. 받는 쪽이 조립한다
}

// 이름 메뉴(SPEC-004): 이름 단추 아래의 떠 있는 흰 면(＋ 의 종류 판·올리면 뜨는 정보와 같은 결).
// 이름 칸, 저장 상태 한 줄, 그 아래 받은 줄들. 메뉴는 역할 menu 가 아닌 단순한 펼침이라 줄은 button 이고 Tab 으로 옮긴다(AC-13).
// 값과 처리기만 받는다(저장소·편집 상태를 모른다). 자리(단추 아래, 화면 끝에서 비키기)는 받는 쪽이 정한다
export function DocMenu({ id, name, saveState, children }: DocMenuProps) {
  const nameId = useId()
  return (
    <div id={id} className="doc-menu" role="group" aria-label={docWords().menu}>
      <div className="doc-menu-name">
        <label htmlFor={nameId} className="doc-menu-label">
          {docWords().name}
        </label>
        <FieldInput {...name} id={nameId} className="panel-name" />
      </div>
      <SaveLine state={saveState} />
      {children}
    </div>
  )
}

// 저장 상태 한 줄. 저장하지 못하면 먹 동그라미의 "!"와 문장(앱의 알림에는 빨강을 쓰지 않는다, design.md 오버라이드)
function SaveLine({ state }: { state: SaveState }) {
  if (state === 'saved') return <p className="doc-menu-save">{docWords().saved}</p>
  return (
    <p className="doc-menu-save" data-failing="true">
      <span className="panel-alert-mark" aria-hidden="true">
        !
      </span>
      {docWords().saveFailing}
    </p>
  )
}

// 줄 묶음: 위에 구분선, 작은 제목(예시·파일)이 묶음의 이름이다
export function MenuGroup({ title, children }: { title: string; children: ReactNode }) {
  const titleId = useId()
  return (
    <div className="doc-menu-group" role="group" aria-labelledby={titleId}>
      <p id={titleId} className="doc-menu-title">
        {title}
      </p>
      {children}
    </div>
  )
}

type RowProps = {
  title: string // 단추 이름
  description?: string // 한 줄 설명(단추의 설명으로 읽힌다)
  architecture?: Architecture // 있으면 왼쪽에 작은 그림
  current?: boolean // 지금 열린 줄
  kept?: boolean // 방금 것 줄(점선 테두리)
  onSelect(): void
}

// 메뉴의 줄 하나. 아래 세 줄 부품이 같이 쓴다
function MenuRow({ title, description, architecture, current, kept, onSelect }: RowProps) {
  // 이름은 제목만(설명은 설명으로 따로 읽힌다)
  const titleId = useId()
  const descriptionId = useId()
  return (
    <button
      type="button"
      className="doc-menu-row"
      data-kept={kept || undefined}
      aria-current={current ? 'true' : undefined}
      aria-labelledby={titleId}
      aria-describedby={description === undefined ? undefined : descriptionId}
      onClick={onSelect}
    >
      {architecture && <ArchitectureThumb architecture={architecture} />}
      <span className="doc-menu-row-text">
        <span id={titleId} className="doc-menu-row-title">
          {title}
        </span>
        {description !== undefined && (
          <span id={descriptionId} className="doc-menu-row-description">
            {description}
          </span>
        )}
      </span>
      {current && (
        <span className="doc-menu-row-mark" aria-hidden="true">
          ✓
        </span>
      )}
    </button>
  )
}

type ExampleRowProps = {
  name: string
  description: string
  architecture: Architecture // 빈 캔버스는 요소 없는 아키텍처(작은 그림이 빈 칸)
  current?: boolean // 지금 열린, 손대지 않은 그 예시
  onSelect(): void
}

// 예시 줄·빈 캔버스 줄: 작은 그림 + 이름 + 한 줄 설명. 지금 열린 줄은 ✓ 와 aria-current
export function ExampleRow({ name, description, architecture, current, onSelect }: ExampleRowProps) {
  return <MenuRow title={name} description={description} architecture={architecture} current={current} onSelect={onSelect} />
}

// 방금 것 줄: 점선 테두리, "방금 것 되살리기" + 방금 것의 이름과 작은 그림
export function KeptRow({ name, architecture, onSelect }: { name: string; architecture: Architecture; onSelect(): void }) {
  return <MenuRow title={docWords().restoreKept} description={name} architecture={architecture} kept onSelect={onSelect} />
}

// 파일 줄(파일로 내보내기·파일 불러오기): 글자만
export function FileRow({ title, description, onSelect }: { title: string; description?: string; onSelect(): void }) {
  return <MenuRow title={title} description={description} onSelect={onSelect} />
}
