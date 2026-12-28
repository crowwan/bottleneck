// 알림 한 줄. 떠 있는 동안 언어가 바뀌면 같이 바뀌게, 알림의 저장소에는 글자가 아니라 이것을 읽는 함수를 넘긴다
import { wordsOf } from '../language'

const ko = {
  close: '알림 닫기',
  opened: (name: string) => `${name} 열림`,
  openedAndKept: (name: string) => `${name} 열림 · 방금 것은 메뉴에 남았습니다`,
  unreadable: '저장된 것을 읽지 못해 예시를 열었습니다',
  saveFailed: '이 브라우저에 저장하지 못했습니다 — 파일로 내보내 두세요',
}

const en = {
  close: 'Close notification',
  opened: (name) => `Opened ${name}`,
  openedAndKept: (name) => `Opened ${name} · The previous document is still in the menu`,
  unreadable: 'Could not read the saved document, so an example was opened',
  saveFailed: 'Could not save in this browser — export to a file to keep your work',
} satisfies typeof ko

export const noticeWords = wordsOf({ ko, en })
