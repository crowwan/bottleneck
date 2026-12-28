import { noticeWords } from '../language/words/notice'
import type { NoticeAction } from './noticeStore'
import './Notice.css'

type NoticeLineProps = {
  text: string | null // 알릴 글자. null 이면 아무것도 보이지 않는다(알림 영역은 남는다)
  action?: NoticeAction // 있으면 글자 뒤에 단추 하나(SPEC-007 "보기")
  onClose?(): void // 있으면 닫기(×) 단추. 열지 못했다는 알림처럼 저절로 사라지지 않는 것
}

// 알림 한 줄(SPEC-004 "알림 한 줄"): 캔버스 아래 가운데, 먹 바탕에 흰 글자(빨강을 쓰지 않는다).
// 알림 영역(role="status")은 늘 있고 글자만 바뀐다(새로 붙인 영역의 첫 글자는 보조 기술이 놓칠 수 있다).
// 단추와 닫기는 알림 영역 밖에 두어 읽는 글자에 섞이지 않는다. 포인터 조작을 막지 않는다(단추와 닫기만 받는다).
// 시간(4초)과 바꿔 끼우기는 받는 쪽이 정한다
export function NoticeLine({ text, action, onClose }: NoticeLineProps) {
  return (
    <div className="notice" data-shown={text !== null}>
      <p className="notice-text" role="status">
        {text}
      </p>
      {text !== null && action && (
        <button type="button" className="notice-action" onClick={action.run}>
          {action.label}
        </button>
      )}
      {text !== null && onClose && (
        <button type="button" className="notice-close" aria-label={noticeWords().close} title={noticeWords().close} onClick={onClose}>
          <span aria-hidden="true">×</span>
        </button>
      )}
    </div>
  )
}
