// 문서의 글자(SPEC-021)
import { wordsOf } from '../language'

const ko = {
  title: 'bottleneck', // 탭의 제목. 앱의 이름이라 두 언어가 같다
}

const en = {
  title: 'bottleneck',
} satisfies typeof ko

export const appWords = wordsOf({ ko, en })
