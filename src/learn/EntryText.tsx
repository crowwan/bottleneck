import { textParts } from './learnText'
import './Learn.css'

// 글 한 칸의 글자: 백틱 짝 안은 코드로 그린다. 창의 글과 설정 패널의 묶음이 같이 쓴다
export function EntryText({ text }: { text: string }) {
  return textParts(text).map((part, index) =>
    part.code ? (
      <code key={index} className="learn-code">
        {part.text}
      </code>
    ) : (
      part.text
    ),
  )
}
