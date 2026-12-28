import type { Ref } from 'react'
import { docWords } from '../language/words/doc'
import { withOutage } from '../region/regionText'
import './Doc.css'

type DocPathProps = {
  name: string // 지금 문서의 이름
  place: string // 지금 있는 곳
  outage?: boolean // 그 리전이 장애 중인가(SPEC-020). 끝에 "장애"가 붙고 빨갛다
  onLeave(): void // 문서 이름을 누름: 바깥으로
  ref?: Ref<HTMLButtonElement>
}

// 클러스터 안에 있는 동안 이름 단추 자리에 오는 경로(SPEC-017): "자동 확장하는 API › EKS 클러스터".
// 이름은 여기서 메뉴를 열지 않고 바깥으로 나간다(▾ 가 없다). 메뉴는 나온 뒤에 연다
export function DocPath({ name, place, outage = false, onLeave, ref }: DocPathProps) {
  return (
    <nav className="doc-path" aria-label={docWords().path}>
      <button ref={ref} type="button" className="doc-name-button" title={name} onClick={onLeave}>
        <span className="doc-name-text">{name}</span>
      </button>
      <span className="doc-path-mark" aria-hidden="true">
        ›
      </span>
      <span className="doc-path-place" data-outage={outage || undefined} aria-current="location">
        {outage ? withOutage(place) : place}
      </span>
    </nav>
  )
}
