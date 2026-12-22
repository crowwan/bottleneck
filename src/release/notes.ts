// "새로운 기능"의 글 (SPEC-007 "글"). React·브라우저를 모른다
// 릴리스할 때 맨 위에 그 버전의 글 묶음을 더한다. CHANGELOG 를 옮기지 않고 무엇을 할 수 있게 됐는지로 새로 쓴다.
// 영어로 옮길 때 이 파일만 옮기면 되게 글은 여기에만 둔다
import { versionLabel } from './version'

/** 창의 제목이자 버전 단추 이름의 앞말 */
export const WHATS_NEW = '새로운 기능'

/** 새 버전 알림의 글("0.2")과 단추 */
export function newVersionText(version: string): string {
  return `${versionLabel(version)} 에 새 기능이 있습니다`
}
export const VIEW = '보기'

export type ReleaseNote = {
  /** 앞 두 자리("0.2") */
  version: string
  name: string
  /** 릴리스한 날(YYYY-MM-DD) */
  date: string
  /** 한 줄 소개 */
  lead: string
  /** 하나 이상 일곱 이하. 이름은 화면에 있는 말 그대로 */
  features: readonly { title: string; text: string }[]
  /** 덧붙이는 말. 쓰던 것이 달라져 알아야 할 때만 */
  also: string | null
}

/** 새 버전부터 */
export const RELEASE_NOTES: readonly ReleaseNote[] = [
  {
    version: '0.1',
    name: '첫 버전',
    date: '2026-12-22',
    lead: '인프라 요소를 놓고 이어서, 트래픽을 올리면 어디가 먼저 무너지는지 봅니다.',
    features: [
      {
        title: '놓고 잇기',
        text: '사용자, 로드 밸런서, 서버, 큐, 캐시, DB, 외부 API 를 캔버스에 놓고 선으로 잇습니다.',
      },
      {
        title: '트래픽 흘려 보기',
        text: '초당 요청 수를 올리면 요청이 점으로 흐릅니다. 먼저 무너진 곳과 그 때문에 따라 무너진 곳이 다르게 보입니다.',
      },
      {
        title: '설정 바꿔 보기',
        text: '서버 개수, 처리 시간, 타임아웃, 재시도 같은 값을 바꾸면 결과가 바로 달라집니다.',
      },
      {
        title: '빠르게 돌리기',
        text: '1배, 4배, 16배로 돌리고, 멈추거나 처음부터 다시 볼 수 있습니다.',
      },
      {
        title: '저장과 예시',
        text: '만든 것은 브라우저에 저절로 저장됩니다. 파일로 내보내고 불러올 수 있고, 예시 셋으로 바로 시작할 수 있습니다.',
      },
      {
        title: '되돌리기',
        text: '고친 것을 한 단계씩 되돌리고 다시 할 수 있습니다.',
      },
    ],
    also: null,
  },
]
