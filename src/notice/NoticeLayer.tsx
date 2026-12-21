import { useSyncExternalStore } from 'react'
import { NoticeLine } from './NoticeLine'
import type { NoticeStore } from './noticeStore'

// 앱의 알림 한 줄 층: 저장소의 알림 하나를 캔버스 안(전체 보기 단추 줄 바로 위)에 그린다.
// 알림 영역은 늘 있고, 닫기(×)는 열지 못했다는 알림에만 있다
export function NoticeLayer({ notices }: { notices: NoticeStore }) {
  const notice = useSyncExternalStore(notices.subscribe, notices.get)
  return <NoticeLine text={notice?.text ?? null} onClose={notice?.closable ? notices.close : undefined} />
}
