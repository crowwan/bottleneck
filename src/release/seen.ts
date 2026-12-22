// 본 버전: 이 브라우저에서 "새로운 기능"을 마지막으로 본 버전 (SPEC-007 "새 버전 알림", "예외와 경계 상황")
// 쓰는 법: 앱을 열 때, 저장을 시작하기 전에 한 번
//   seenOnOpen({ seen: readSeenVersion(저장소), current: 지금 버전, hasSavedDocument: hasSavedDocument(저장소) })
//   → write 가 있으면 writeSeenVersion 으로 적고, notify 면 알림을 띄운다. 사람이 알림을 닫거나 창을 열면 지금 버전을 적는다
// 저장소는 넣어 받는다. 읽기·쓰기 모두 던지지 않는다
import { getItemSafely, type KeyValueStorage, type SaveResult } from '../workspace/storage'
import { compareVersions, isVersion } from './versionOrder'

export const SEEN_VERSION_KEY = 'bottleneck.seenVersion'

// 본 버전을 적기 전의 앱. 저장된 문서만 있는 브라우저는 이 버전을 본 것으로 친다
const VERSION_BEFORE_SEEN = '0.1'

// 적힌 글자 그대로(알 수 없는 모양인지는 seenOnOpen 이 가린다). 적힌 것이 없거나 읽지 못하면 null
export function readSeenVersion(storage: KeyValueStorage | null): string | null {
  return getItemSafely(storage, SEEN_VERSION_KEY)
}

export function writeSeenVersion(storage: KeyValueStorage | null, version: string): SaveResult {
  if (storage === null) return { ok: false }
  try {
    storage.setItem(SEEN_VERSION_KEY, version)
    return { ok: true }
  } catch {
    return { ok: false }
  }
}

export type SeenOnOpen = {
  // 새 버전을 알릴 것인가
  readonly notify: boolean
  // 여는 때에 적을 본 버전. null 이면 적힌 것을 그대로 둔다
  readonly write: string | null
}

type OpenedWith = {
  readonly seen: string | null
  readonly current: string
  readonly hasSavedDocument: boolean
}

export function seenOnOpen({ seen, current, hasSavedDocument }: OpenedWith): SeenOnOpen {
  // v0.1 을 쓰던 사람: 본 버전을 적은 적이 없고 저장된 문서만 있다
  if (seen === null && hasSavedDocument) {
    return { notify: isOlder(VERSION_BEFORE_SEEN, current), write: VERSION_BEFORE_SEEN }
  }
  // 처음 온 사람이거나 알 수 없는 값: 알리지 않고 지금부터 센다
  if (seen === null || !isVersion(seen)) return { notify: false, write: current }
  return { notify: isOlder(seen, current), write: null }
}

function isOlder(version: string, current: string): boolean {
  return compareVersions(version, current) < 0
}
