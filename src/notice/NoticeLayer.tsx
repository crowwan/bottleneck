import { useSyncExternalStore } from 'react'
import { NoticeLine } from './NoticeLine'
import type { NoticeStore } from './noticeStore'

// 앱의 알림 한 줄 층: 저장소의 알림 하나를 캔버스 안(전체 보기 단추 줄 바로 위)에 그린다.
// 알림 영역은 늘 있고, 닫기(×)는 저절로 사라지지 않는 알림(열지 못했다는 것 · 단추 달린 것)에만 있다. 닫은 뒤 onClosed 로 받는 쪽이 포커스를 옮긴다
// (닫기 단추가 사라져 키보드 포커스가 문서로 떨어지지 않게)
export function NoticeLayer({ notices, onClosed }: { notices: NoticeStore; onClosed?(): void }) {
  const notice = useSyncExternalStore(notices.subscribe, notices.get)
  function close(): void {
    notices.close()
    onClosed?.()
  }
  return <NoticeLine text={notice?.text ?? null} action={notice?.action} onClose={notice?.closable ? close : undefined} />
}
