// 알아보기(SPEC-011)의 화면의 말. 글 자체는 src/learn/entries.ts 에 있다
import { wordsOf } from '../language'

const ko = {
  title: '알아보기', // 창과 카드의 묶음의 제목, 여는 단추
  list: '항목',
  groups: { elements: '요소', connections: '연결', kubernetes: '쿠버네티스', networking: '네트워크' },
  // 글의 네 칸
  fields: { role: '역할', when: '언제 쓰나', care: '주의할 점', here: '이 앱에서는' },
  related: '이어진 항목',
  doc: '공식 문서',
  newTab: (label: string) => `${label}, 새 탭`,
  more: '더 보기',
  moreOf: (entry: string) => `${entry} 더 보기`,
  learnOf: (entry: string) => `${entry} 알아보기`,
}

const en = {
  title: 'Learn',
  list: 'Articles',
  groups: { elements: 'Elements', connections: 'Connections', kubernetes: 'Kubernetes', networking: 'Networking' },
  fields: { role: 'What it does', when: 'When to use it', care: 'Watch out for', here: 'In this app' },
  related: 'Related',
  doc: 'Docs',
  newTab: (label) => `${label}, new tab`,
  more: 'More',
  moreOf: (entry) => `More about ${entry}`,
  learnOf: (entry) => `Learn about ${entry}`,
} satisfies typeof ko

export const learnWords = wordsOf({ ko, en })
