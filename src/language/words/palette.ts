// 놓기 조각과 ＋ 의 종류 판
import { wordsOf } from '../language'

const ko = {
  kinds: '요소 놓기',
  undo: '되돌리기',
  redo: '다시 하기',
  learn: '알아보기',
  shortcuts: '단축키',
  nextKinds: '이어 놓을 종류',
}

const en = {
  kinds: 'Add elements',
  undo: 'Undo',
  redo: 'Redo',
  learn: 'Learn',
  shortcuts: 'Keyboard shortcuts',
  nextKinds: 'Element to add next',
} satisfies typeof ko

export const paletteWords = wordsOf({ ko, en })
