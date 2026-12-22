import type { Ref } from 'react'
import './Release.css'

type VersionButtonProps = {
  text: string // 보이는 글자("v0.2")
  name: string // 단추의 이름("새로운 기능, v0.2"). 보이는 글자를 담는다
  onOpen(): void
  ref?: Ref<HTMLButtonElement>
}

// 위 줄의 앱 이름 뒤에 놓는 버전 단추(SPEC-007 "버전 단추"). 평소에는 보조 글자만 보이고, 올리거나 포커스가 가면 단추인 것이 드러난다
export function VersionButton({ text, name, onOpen, ref }: VersionButtonProps) {
  return (
    <button ref={ref} type="button" className="version-button" aria-label={name} onClick={onOpen}>
      {text}
    </button>
  )
}
