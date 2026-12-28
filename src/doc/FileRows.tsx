import type { ChangeEvent, Ref } from 'react'
import { getLanguage } from '../language/language'
import { docWords } from '../language/words/doc'
import type { NoticeStore } from '../notice/noticeStore'
import { serializeArchitecture } from '../sim/format'
import { documentFromFile, type FileResult, type WorkDocument } from '../workspace/document'
import { exportFileName } from '../workspace/fileName'
import type { WorkspaceStore } from '../workspace/workspaceStore'
import { FileRow, MenuGroup } from './DocMenu'
import { downloadText, type Download } from './download'
import { fileFailureText, type FileFailure } from './fileFailureText'

type FileRowsProps = {
  // 내보낼 지금 문서를 누를 때 읽는다(메뉴가 열린 뒤 바뀐 이름·아키텍처도)
  workspace: WorkspaceStore
  // 파일 고르는 창을 띄운다(받는 쪽이 메뉴 밖의 FileInput 을 누른다)
  onChoose(): void
  // 줄을 골랐다: 받는 쪽이 메뉴를 닫고 포커스를 이름 단추로
  onDone(): void
  download?: Download
}

// 이름 메뉴의 "파일" 묶음(SPEC-004 "파일로 내보내기"·"파일 불러오기"). 좁은 화면에도 둘 다 있다(스펙은 빈 캔버스만 뺀다).
// 내보내도 문서는 그대로다(고친 것 표시도 그대로). 내보내기는 알림을 띄우지 않는다(브라우저가 내려받기를 보인다)
export function FileRows({ workspace, onChoose, onDone, download = downloadText }: FileRowsProps) {
  function exportCurrent(): void {
    const { name, architecture } = workspace.get().workspace.current
    download(serializeArchitecture(architecture, name), exportFileName(name))
    onDone()
  }

  function choose(): void {
    // 고르는 창은 누른 동작 안에서 띄워야 한다(브라우저가 사용자 동작 없이 띄우지 않는다)
    onChoose()
    onDone()
  }

  const words = docWords()
  return (
    <MenuGroup title={words.file}>
      <FileRow title={words.exportFile} description={words.exportDescription} onSelect={exportCurrent} />
      <FileRow title={words.importFile} onSelect={choose} />
    </MenuGroup>
  )
}

type FileInputProps = {
  ref?: Ref<HTMLInputElement>
  // 검사를 통과한 파일의 문서(받는 쪽이 "다른 것 열기"로 연다)
  onOpen(document: WorkDocument): void
  // 열지 못하면 닫기가 있는 남는 알림
  notices: NoticeStore
}

// "파일 불러오기"가 누르는 숨긴 파일 입력. 줄을 누르면 메뉴가 닫히므로 메뉴 밖(늘 그려지는 곳)에 둔다 — 메뉴 안에 두면
// 고르는 동안 입력이 사라져 고른 파일을 받지 못한다. 고르는 창을 그냥 닫으면 change 가 없거나 파일이 없어 아무 일도 없다.
// 고른 뒤 값을 바로 비워 같은 파일을 다시 골라도 change 가 난다(비워 둔 입력은 창을 그냥 닫아도 change 가 나지 않는다).
// 읽는 동안 이 입력이 다시 세워져도(다른 것을 열어 위 줄이 새로 그려짐) 상태를 쓰지 않아 깨지지 않는다
export function FileInput({ ref, onOpen, notices }: FileInputProps) {
  async function onChange(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const input = event.currentTarget
    const file = input.files?.[0]
    input.value = ''
    if (file === undefined) return
    const result = await readFile(file)
    if (result.ok) onOpen(result.document)
    else notices.showUntilClosed(() => fileFailureText(result.failure))
  }

  return (
    <input
      ref={ref}
      type="file"
      accept=".json,application/json"
      aria-label={docWords().fileInput}
      hidden
      onChange={(event) => void onChange(event)}
    />
  )
}

type ReadFileResult = FileResult | { readonly ok: false; readonly failure: FileFailure }

// 파일의 글자를 읽어 문서로(이름은 파일의 name, 없으면 파일 이름). 읽기 자체가 실패해도 던지지 않는다
async function readFile(file: File): Promise<ReadFileResult> {
  try {
    return documentFromFile(await file.text(), file.name, getLanguage())
  } catch {
    return { ok: false, failure: { code: 'unreadable' } }
  }
}
