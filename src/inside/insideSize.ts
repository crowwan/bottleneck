// 안쪽 그림의 비례(SPEC-017). 판 · 상자의 크기와 틈은 모두 여기에만 있다. 길이 1 은 배율 1 에서 1px.
// 시안(docs/sian/ui-wow-v1.html 의 섞은 안)의 바닥 좌표에 시안의 배율 1.3 을 곱해 맞춘 값이다. 높이 셋은 같은 값의 토큰이 있다(tokens.test.ts 가 견준다)

export const PLATE_H = 24 // --inside-plate-h
export const PLATE_LOW_H = 6 // 뜨는 중인 노드의 낮은 판. 뜬 판에 대한 비가 --inside-plate-low
export const POD = { w: 42, d: 46, h: 34 } as const // 높이는 --inside-pod-h
export const FILL_STEP = 0.005 // 찬 높이를 끊는 칸. 가장 크게 키워도(2배) 한 칸이 0.34px 라 이어져 보인다
export const PENDING_LIFT = 96 // --inside-pending-lift. 판과 파드를 더한 높이(58)보다 한참 위

export const HATCH_STEP = 9 // ContainerCreating 의 빗금 사이
export const NEW_BAND = { w: 10, inset: 3 } as const // 새 버전의 띠의 폭과, 윤곽을 덮지 않게 양 끝에서 물린 거리(SPEC-024). 작게 맞춰 본 그림(0.4배)에서도 선이 아니라 띠로 보인다

export const PODS_PER_ROW = 4
export const POD_GAP = 10 // 같은 줄의 파드 사이
export const POD_ROW_GAP = 14 // 줄 사이. 앞줄이 뒷줄의 찬 것을 덜 가리게 더 넓다
export const PLATE_PAD = { x: 11, y: 27 } as const // 판의 끝과 파드 사이
export const PLATE_W = 2 * PLATE_PAD.x + PODS_PER_ROW * POD.w + (PODS_PER_ROW - 1) * POD_GAP
// 노드의 앞 옆면: 이름의 왼쪽 여백(막대의 오른쪽 여백도 같다), 막대 둘이 시작하는 곳("노드 100"의 끝 뒤), 막대의 굵기와 사이
export const SIDE_PAD = 11
export const BAR_FROM = 70
export const BAR_H = 5
export const BAR_GAP = 3
export const PLATE_GAP = 28 // 같은 띠의 판 사이

export const BAND_PAD = { x: 20, back: 15, front: 24 } as const // 띠의 끝과 판 사이. 앞이 넓어 옆면의 글자가 다음 띠에 붙지 않는다
export const BAND_GAP = 18 // 띠와 띠 사이
export const MIN_BAND_PLATES = 2 // 띠의 가장 짧은 길이. 넷째 노드가 떠도 띠가 늘지 않는다
export const MORE_NODES_W = 88 // "+N 노드"의 자리

export const ZONE_LABEL_GAP = 12 // 첫 파드의 자리와 이름표 사이
export const ZONE_LABEL_RISE = 6 // 둘째 줄의 파드에 닿지 않게 올리는 거리
export const ZONE_LABEL_W = 104 // 이름표("ap-northeast-2a")의 자리. 글꼴이 넓은 기기까지
export const REASON_GAP = 14 // 떠 있는 상자와 걸린 까닭 사이
export const REASON_DROP = 22 // 상자의 밑면보다 내리는 거리. 맨 앞 띠가 찼을 때 판의 옆면을 덮지 않는다
export const REASON_W = 100 // 걸린 까닭("노드보다 큰 파드")의 자리. 글꼴이 넓은 기기까지
export const BOUNDS_PAD = 8 // 그림의 네모와 가장 바깥 선 사이
export const RING_GAP = 7 // 고른 노드의 판과 그 둘레의 표시 사이. 판 사이(PLATE_GAP)의 반보다 작아 옆 판에 닿지 않는다
export const FIT_GAP = 12 // "전체 보기"에서 그림의 네모와 안쪽 영역의 끝 사이. 화면의 px
