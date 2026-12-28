import type { Ref } from 'react'
import { clusterWords } from '../language/words/cluster'
import './EnterButton.css'

type EnterButtonProps = {
  onEnter(): void
  regionName?: string | null // 리전이 둘 이상이면 이름에 드는 리전(SPEC-018)
  className?: string // 놓이는 곳의 모양(클러스터 틀의 머리)
  ref?: Ref<HTMLButtonElement> // 나올 때 포커스를 돌려받는다
}

// 클러스터 안으로 들어가는 단추(SPEC-017): 클러스터 틀의 머리와 카드의 묶음 "클러스터"가 같이 쓴다. 그림만 있고 이름은 읽히거나 올리면 보인다
export function EnterButton({ onEnter, regionName = null, className = 'enter-button', ref }: EnterButtonProps) {
  const words = clusterWords()
  const label = regionName === null ? words.enter : words.enterNamed(regionName)
  return (
    <button ref={ref} type="button" className={className} aria-label={label} title={label} onClick={onEnter}>
      <EnterIcon />
    </button>
  )
}

// ⤢ (좌표 24×24). 나오는 단추("흐름으로")도 같은 그림이다
export function EnterIcon() {
  return (
    <svg className="enter-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M13 5h6v6M19 5l-7 7M11 19H5v-6M5 19l7-7" />
    </svg>
  )
}
