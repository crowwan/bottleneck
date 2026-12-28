// 화면의 틀: 뜬 조각 · 카드의 구역 · 판의 이름. 보이지 않고 읽히기만 한다
import { wordsOf } from '../language'

const ko = {
  pieces: { doc: '문서', summary: '요약', palette: '놓기', controls: '조작' },
  sheets: { graph: '그래프', traffic: '트래픽' },
  card: '고른 것',
  content: '내용',
  now: '지금',
  graph: '그래프',
  settings: '설정',
}

const en = {
  pieces: { doc: 'Document', summary: 'Summary', palette: 'Palette', controls: 'Controls' },
  sheets: { graph: 'Graph', traffic: 'Traffic' },
  card: 'Selection',
  content: 'Content',
  now: 'Current values',
  graph: 'Graph',
  settings: 'Settings',
} satisfies typeof ko

export const frameWords = wordsOf({ ko, en })
