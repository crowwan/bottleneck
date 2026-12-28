// 이름 메뉴 · 저장 상태 · 파일(SPEC-004). 예시의 이름은 문서에 들어가는 이름이라 src/sim/examples.ts 에 있다
import { wordsOf } from '../language'

const ko = {
  menu: '이름 메뉴',
  name: '이름',
  saved: '이 브라우저에 저절로 저장됩니다',
  saveFailing: '저장하지 못하고 있습니다',
  restoreKept: '방금 것 되살리기',
  examples: '예시',
  blank: '빈 캔버스',
  blankDescription: '처음부터 놓는다',
  file: '파일',
  exportFile: '파일로 내보내기',
  exportDescription: '지금 아키텍처를 .json 으로',
  importFile: '파일 불러오기',
  fileInput: '불러올 파일',
  path: '지금 있는 곳',
}

const en = {
  menu: 'Document menu',
  name: 'Name',
  saved: 'Saved automatically in this browser',
  saveFailing: 'Changes are not being saved',
  restoreKept: 'Restore previous document',
  examples: 'Examples',
  blank: 'Blank canvas',
  blankDescription: 'Start from scratch',
  file: 'File',
  exportFile: 'Export to file',
  exportDescription: 'Current architecture as .json',
  importFile: 'Import file',
  fileInput: 'File to import',
  path: 'Current location',
} satisfies typeof ko

export const docWords = wordsOf({ ko, en })
