import type { ReactNode } from 'react'
import type { Kind } from '../sim/architecture'
import './KindIcon.css'

// 시안 2판(docs/sian/look-v2.html)의 <symbol id="i-*"> 를 옮긴 선 그림. 좌표는 120×100
const DRAWINGS: Record<Kind, ReactNode> = {
  // i-user: 사람
  source: (
    <>
      <circle cx="60" cy="34" r="16" />
      <path d="M28 88c0-20 14-32 32-32s32 12 32 32" />
    </>
  ),
  // i-lb: 한 곳에서 셋으로 갈라짐
  loadBalancer: (
    <>
      <circle cx="24" cy="50" r="10" />
      <path d="M34 50h18M52 50L84 22M52 50h32M52 50l32 28" />
      <circle cx="92" cy="20" r="7" />
      <circle cx="92" cy="50" r="7" />
      <circle cx="92" cy="80" r="7" />
    </>
  ),
  // i-server: 서버 세 칸
  compute: (
    <>
      <rect x="20" y="12" width="80" height="22" rx="4" />
      <rect x="20" y="39" width="80" height="22" rx="4" />
      <rect x="20" y="66" width="80" height="22" rx="4" />
      <circle className="kind-icon-solid" cx="32" cy="23" r="3" />
      <circle className="kind-icon-solid" cx="32" cy="50" r="3" />
      <circle className="kind-icon-solid" cx="32" cy="77" r="3" />
      <line x1="46" y1="23" x2="88" y2="23" />
      <line x1="46" y1="50" x2="88" y2="50" />
      <line x1="46" y1="77" x2="88" y2="77" />
    </>
  ),
  // i-queue: 줄 선 상자 셋과 나가는 화살표
  queue: (
    <>
      <rect x="8" y="35" width="24" height="30" rx="3" />
      <rect x="38" y="35" width="24" height="30" rx="3" />
      <rect x="68" y="35" width="24" height="30" rx="3" />
      <path d="M98 50h14M106 43l7 7-7 7" />
    </>
  ),
  // i-cache: 상자 안의 번개
  cache: (
    <>
      <rect x="24" y="16" width="72" height="68" rx="8" />
      <path d="M66 26L44 54h14l-4 20 22-30H62z" />
    </>
  ),
  // i-db: 원통
  db: (
    <>
      <ellipse cx="60" cy="24" rx="34" ry="11" />
      <path d="M26 24v52c0 6 15 11 34 11s34-5 34-11V24" />
      <path d="M26 50c0 6 15 11 34 11s34-5 34-11" />
    </>
  ),
  // i-ext: 구름
  externalApi: <path d="M36 78a19 19 0 0 1-3-38 24 24 0 0 1 46-7 21 21 0 0 1 7 45z" />,
  // 이정표: 기둥 하나에 양쪽을 가리키는 판 둘. 이름만 알려 주고 지나가는 것은 이곳을 거치지 않는다(SPEC-019). 시안에는 없던 종류라 여기서 그렸다
  dns: (
    <>
      <path d="M60 12v6M60 42v8M60 74v14M46 88h28" />
      <path d="M38 18h46l14 12-14 12H38z" />
      <path d="M82 50H36L22 62l14 12h46z" />
    </>
  ),
}

// 종류 그림. 장식이라 보조 기술에서 숨긴다(이름은 블록이 가진다). 색은 currentColor 를 따른다
export function KindIcon({ kind }: { kind: Kind }) {
  return (
    <svg className="kind-icon" viewBox="0 0 120 100" aria-hidden="true" focusable="false">
      {DRAWINGS[kind]}
    </svg>
  )
}
