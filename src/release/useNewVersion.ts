// 새 버전 알림과 본 버전(SPEC-007 "새 버전 알림")을 화면에 잇는 훅. 알릴 것인가의 판단은 seen.ts, 알림을 그리는 것은 src/notice.
// - 처음 그릴 때 한 번 읽는다: 작업 공간이 처음 저장하면 "저장된 문서가 있는가"의 답이 달라진다(저장은 그린 뒤에 일어난다)
// - 본 버전이 지금 버전이 되는 때: 알림의 "보기"·×, 창을 열 때. 다른 알림에 밀려 사라진 것은 적지 않아 다음에 다시 뜬다
import { useCallback, useEffect, useRef, useState } from 'react'
import { subscribeLanguage } from '../language/language'
import { releaseWords } from '../language/words/release'
import type { NoticeStore } from '../notice/noticeStore'
import { hasSavedDocument, type KeyValueStorage } from '../workspace/storage'
import { isOlder, readSeenVersion, seenOnOpen, writeSeenVersion } from './seen'
import { releaseVersionOf, versionLabel } from './version'

type NewVersionOptions = {
  storage: KeyValueStorage | null
  version: string // 앱의 버전("0.2.0")
  notices: NoticeStore
  // 먼저 알릴 것(저장된 것을 읽지 못했다)이 있어 이번에는 알리지 않고 적지도 않는다
  held: boolean
  // 창을 띄운다. 늘 같은 함수를 넘긴다(바뀌면 알림을 다시 띄운다)
  onOpen(): void
}

export type NewVersion = {
  // 창을 연 순간의 본 버전("새로"를 가린다). 연 뒤에 지금 버전을 적어도 그대로다
  readonly seenAtOpen: string | null
  // 새로운 기능을 연다: 연 순간의 본 버전을 남기고, 창을 띄우고, 지금 버전을 본 것으로 적는다
  open(): void
}

export function useNewVersion({ storage, version, notices, held, onOpen }: NewVersionOptions): NewVersion {
  const current = releaseVersionOf(version)
  const [start] = useState(() => {
    const read = readSeenVersion(storage)
    const { notify, write } = seenOnOpen({ seen: read, current, hasSavedDocument: hasSavedDocument(storage) })
    // 처음 온 사람은 지금 버전을 본 것으로 치므로 "새로"가 붙지 않는다
    return { notify, write, seen: write ?? read }
  })
  // 이 화면이 아는 본 버전. 쓰지 못하는 브라우저에서도 창을 다시 열면 "새로"가 없게 저장소와 따로 갖는다
  const seen = useRef(start.seen)
  const [seenAtOpen, setSeenAtOpen] = useState(start.seen)

  const markSeen = useCallback(() => {
    // 더 새 버전을 본 브라우저에서 옛 배포를 열었으면 되돌려 적지 않는다
    if (seen.current !== null && !isOlder(seen.current, current)) return
    seen.current = current
    writeSeenVersion(storage, current)
  }, [storage, current])

  const open = useCallback(() => {
    setSeenAtOpen(seen.current)
    onOpen()
    markSeen()
  }, [onOpen, markSeen])

  // 알림은 캔버스가 그려진 뒤에 띄운다(useWorkspace 의 알림과 같은 까닭)
  useEffect(() => {
    if (held || start.seen === null || (start.write === null && !start.notify)) return
    // 알릴 때는 이미 적힌 값도 다시 써 본다. 쓸 수 없으면 닫아도 열 때마다 다시 뜨므로 알리지 않는다(AC-21)
    const written = writeSeenVersion(storage, start.seen)
    if (!start.notify || !written.ok) return
    const show = () => {
      notices.showWithAction(releaseWords().newVersion(versionLabel(current)), { label: releaseWords().view, run: open }, markSeen)
      return notices.get()
    }
    let shown = show()
    // 떠 있는 동안 언어가 바뀌면 그 언어로 바꿔 띄운다(SPEC-021). 닫았거나 다른 알림에 밀렸으면 그대로 둔다
    return subscribeLanguage(() => {
      if (notices.get() === shown) shown = show()
    })
  }, [held, start, storage, notices, current, open, markSeen])

  return { seenAtOpen, open }
}
