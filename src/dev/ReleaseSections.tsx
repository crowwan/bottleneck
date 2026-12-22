import type { ReactNode } from 'react'
import type { ReleaseNote } from '../release/notes'
import { ReleaseNoteView } from '../release/ReleaseNoteView'
import { TitledDialog } from '../release/TitledDialog'
import { VersionButton } from '../release/VersionButton'
import { Section } from './Section'

// 새로운 기능 보기(SPEC-007)의 부품 견본: 버전 단추, 글 묶음, 제목 있는 창. 글은 스펙의 초안을 옮긴 견본이다(앱의 글은 src/release/notes)
const NEW_NOTE: ReleaseNote = {
  version: '0.2',
  name: '자동 확장 보기',
  date: '2027-01-10',
  lead: '트래픽이 갑자기 몰릴 때 서버가 얼마나 늦게 따라오는지 눈으로 볼 수 있습니다.',
  features: [
    { title: '트래픽 모양 고르기', text: '트래픽을 일정하게, 서서히, 갑자기, 계단으로 올려 볼 수 있습니다. 시험 길이는 5분이나 10분 가운데 고릅니다.' },
    { title: '시간 그래프', text: '들어오는 양과 처리할 수 있는 양, 응답 시간이 시간에 따라 그려집니다. 못 따라간 동안은 빨갛게 칠해집니다.' },
    { title: '클러스터 펼쳐 보기', text: 'EKS 를 고르면 노드와 그 안의 파드가 보입니다. 노드에 자리가 없어 파드가 기다리는 것까지 보입니다.' },
  ],
  also: 'v0.2 에서 내보낸 파일은 v0.1 에서 열리지 않습니다. v0.1 에서 만든 것은 그대로 열립니다.',
}
const OLD_NOTE: ReleaseNote = {
  version: '0.1',
  name: '첫 버전',
  date: '2026-12-22',
  lead: '인프라 요소를 놓고 이어서, 트래픽을 올리면 어디가 먼저 무너지는지 봅니다.',
  features: [
    { title: '놓고 잇기', text: '사용자, 로드 밸런서, 서버, 큐, 캐시, DB, 외부 API 를 캔버스에 놓고 선으로 잇습니다.' },
    { title: '되돌리기', text: '고친 것을 한 단계씩 되돌리고 다시 할 수 있습니다.' },
  ],
  also: null,
}

export function ReleaseSections() {
  return (
    <>
      <Section title="버전 단추">
        <p className="catalog-caption">위 줄의 앱 이름 뒤. 평소에는 보조 글자만, 올리면 면이 생긴다. 누르는 곳은 위아래 44. Tab 으로 포커스 링</p>
        <header className="app-top catalog-top">
          <h1>bottleneck</h1>
          <VersionButton text="v0.2" name="새로운 기능, v0.2" onOpen={() => undefined} />
        </header>
      </Section>

      <Section title="글 묶음">
        <p className="catalog-caption">"새로" 표시와 덧붙이는 말 있음 / 둘 다 없음</p>
        <div className="catalog-notes">
          <ReleaseNoteView note={NEW_NOTE} fresh />
          <ReleaseNoteView note={OLD_NOTE} fresh={false} />
        </div>
      </Section>

      <Section title="제목 있는 창">
        <p className="catalog-caption">글 묶음 하나</p>
        <DialogSample>
          <ReleaseNoteView note={OLD_NOTE} fresh={false} />
        </DialogSample>
        <p className="catalog-caption">글 묶음 둘</p>
        <DialogSample>
          <BothNotes />
        </DialogSample>
        <p className="catalog-caption">낮은 화면: 몸만 스크롤하고 머리는 그대로</p>
        <DialogSample low>
          <BothNotes />
        </DialogSample>
        <p className="catalog-caption">좁은 화면(폭 390 안팎): 양옆 16 을 남긴 폭</p>
        <div className="catalog-narrow">
          <DialogSample low>
            <BothNotes />
          </DialogSample>
        </div>
      </Section>
    </>
  )
}

function BothNotes() {
  return (
    <>
      <ReleaseNoteView note={NEW_NOTE} fresh />
      <ReleaseNoteView note={OLD_NOTE} fresh={false} />
    </>
  )
}

// 창을 화면 가운데에 띄우지 않고 뒤 가림 색의 틀 안에 펼쳐 둔다. low 면 틀의 높이가 정해져 있어 창이 넘친다
function DialogSample({ low = false, children }: { low?: boolean; children: ReactNode }) {
  return (
    <div className="catalog-dialog" data-low={low}>
      <TitledDialog open title="새로운 기능" onClose={() => undefined}>
        {children}
      </TitledDialog>
    </div>
  )
}
