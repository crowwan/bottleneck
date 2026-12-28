// "새로운 기능"(SPEC-007)과 제목 있는 창의 틀의 말. 버전마다의 글은 src/release/notes.ts 에 있다
import { wordsOf } from '../language'

const ko = {
  title: '새로운 기능', // 창의 제목이자 버전 단추 이름의 앞말
  newVersion: (version: string) => `${version} 에 새 기능이 있습니다`,
  view: '보기',
  fresh: '새로', // 본 버전보다 새 글 묶음의 표시
  // 제목 있는 창(TitledDialog): 단축키 · 알아보기도 쓴다
  close: '닫기',
  body: '내용',
}

const en = {
  title: "What's new",
  newVersion: (version) => `${version} has new features`,
  view: 'View',
  fresh: 'New',
  close: 'Close',
  body: 'Content',
} satisfies typeof ko

export const releaseWords = wordsOf({ ko, en })
