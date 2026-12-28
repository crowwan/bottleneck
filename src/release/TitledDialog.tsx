import { useId, type ReactNode, type Ref } from 'react'
import { releaseWords } from '../language/words/release'
import './TitledDialog.css'

type TitledDialogProps = {
  title: string // 머리의 제목이자 창의 이름
  onClose(): void // 머리의 닫기(×)
  children: ReactNode // 몸. 넘치면 몸만 세로로 스크롤한다
  panes?: boolean // 넓은 창. 몸은 스크롤하지 않고, 받은 것이 창을 채우며 제 칸 안에서 스크롤한다(알아보기, SPEC-011)
  open?: boolean // 뒤를 막지 않고 펼쳐 둔다(카탈로그 견본). 앱에서는 주지 않고 ref 의 showModal() 로 연다
  ref?: Ref<HTMLDialogElement>
}

// 가운데 뜨는 창의 틀: 머리(제목 + 닫기)와 몸. 새로운 기능(SPEC-007)·단축키 목록(SPEC-009)·알아보기(SPEC-011)가 같이 쓴다.
// 머리와 몸이 창을 빈틈없이 채우므로 dialog 자신이 눌린 것은 뒤 가림을 누른 것이다.
// 몸 안에 포커스 받을 것이 없어도 키보드로 스크롤할 수 있게 몸이 포커스를 받는다(Safari 는 저절로 주지 않는다).
// 몸의 이름은 제목이 아니라 "내용"이다(창과 이름이 같으면 화면 읽기 프로그램이 제목을 거듭 읽는다)
export function TitledDialog({ title, onClose, children, panes = false, open, ref }: TitledDialogProps) {
  const titleId = useId()
  return (
    <dialog ref={ref} className="titled-dialog" data-panes={panes} aria-labelledby={titleId} open={open}>
      <div className="titled-dialog-head">
        <h2 id={titleId}>{title}</h2>
        <button type="button" className="titled-dialog-close" aria-label={releaseWords().close} title={releaseWords().close} onClick={onClose}>
          <span aria-hidden="true">×</span>
        </button>
      </div>
      {panes ? (
        children
      ) : (
        <div className="titled-dialog-body" role="group" aria-label={releaseWords().body} tabIndex={0}>
          {children}
        </div>
      )}
    </dialog>
  )
}
