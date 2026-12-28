import type { MouseEvent } from 'react'
import { otherLanguage, type Language } from './language'
import { useLanguage } from './useLanguage'
import './LanguageButton.css'

// 바꿀 언어마다의 이름과 그림. 이름은 바꿀 언어의 말이라 지금 언어의 사전에 두지 않는다.
// 글자는 놓기 조각의 다른 단추("?")처럼 선으로 그린다(좌표 24×24): "EN", "한"
const TARGETS: Readonly<Record<Language, { readonly name: string; readonly path: string }>> = {
  en: { name: 'Switch to English', path: 'M9.5 6H3.5v12h6M3.5 12h5M13.5 18V6l7 12V6' },
  ko: { name: '한국어로 바꾸기', path: 'M6 2.5h4M3 5.5h10M10.75 10a2.75 2.75 0 1 1-5.5 0 2.75 2.75 0 0 1 5.5 0M17 2.5v12M17 8h3.5M6 16v5h12' },
}

type LanguageButtonProps = {
  className: string // 놓인 곳의 단추 모양(놓기 조각의 tool-button, 캔버스의 canvas-button)
  onSwitch(): void
}

// 언어 단추(SPEC-021 "언어를 바꾸는 곳"): 바꿀 언어가 보이고 그 언어의 말로 읽힌다. 누른 뒤에도 같은 단추라 포커스가 남는다
export function LanguageButton({ className, onSwitch }: LanguageButtonProps) {
  const target = otherLanguage(useLanguage())
  const { name, path } = TARGETS[target]
  // Safari 는 누른 단추에 포커스를 주지 않는다
  function onClick(event: MouseEvent<HTMLButtonElement>): void {
    event.currentTarget.focus()
    onSwitch()
  }
  return (
    <button type="button" className={className} lang={target} aria-label={name} title={name} onClick={onClick}>
      <svg className="language-glyph" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d={path} />
      </svg>
    </button>
  )
}
