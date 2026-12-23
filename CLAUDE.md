# bottleneck

인프라 요소를 놓고 잇고, 가상 트래픽과 설정을 바꾸면 요청 흐름과 먼저 무너지는 곳이 실시간으로 보이는 웹 플레이그라운드.

출발점: `docs/ideas/infra-playground.md` (결정 14개, 시안 1판 계산 방식). 용어: `GLOSSARY.md`.

## 개발 규칙

개인 프로젝트 공용 규칙(`~/Works/personal/_playbook/PLAYBOOK.md`)을 따른다.

- 기획: `docs/prd.md`, `docs/specs/SPEC-*.md` — 스펙이 동작의 기준. 구현 중 동작이 바뀌면 스펙부터 고친다.
- 작업: GitHub Issues + Projects. 이슈는 approved 스펙에서만 만든다 (`/spec-issues`).
- 브랜치 `<종류>/<이슈번호>-<이름>`, 커밋 `feat: 한글 메시지 (#12)`, PR 로만 머지 (squash).
- 테스트: 스펙 ID 를 테스트 묶음 이름에, AC 내용을 테스트 이름에 한글로. 저장된 문서만 넣은 테스트 저장소는 "v0.1 을 쓰던 사람"이 되어 새 버전 알림이 뜬다 — 알림을 보지 않는 테스트는 본 버전(`SEEN_VERSION_KEY`)도 넣는다
- 릴리스: `/release v0.x`. 릴리스 PR 에서 `src/release/notes.ts` 맨 위에 그 버전의 글 묶음을 더한다(v0.2.0 의 #222 가 본)

## 현재 상태

- 마일스톤: v0.1 은 릴리스함(v0.1.0, 2026-12-22, 릴리스 이슈 #104), v0.2 "자동 확장 보기"도 릴리스함(v0.2.0, 2026-12-23, 릴리스 이슈 #220, PR #222 — SPEC-005~009). 미룬 수동 QA 는 #107(v0.1 의 항목)·#219(v0.2 에서 더해진 항목)
- 지금 마일스톤: v0.3 "EKS 처럼 보기"(`docs/ideas/eks-like-view.md`) — 클러스터 하나에 워크로드 여럿(SPEC-010, 아래 "진행 중인 스펙") → 요청량·인스턴스 종류·가용 영역 + 비용 보기. 단계마다 시안 → 스펙 → 이슈
- 큰 목표(2026-12-22): **AWS 의 쿠버네티스 환경(EKS)을 거의 같게 UI 로 본다** — `docs/ideas/eks-like-view.md`, 방향을 고르는 페이지 `docs/sian/eks-v1.html`(https://claude.ai/artifact/GpUTL8B4KWKu4mzBu8joUd, `picks/eks-v1`: 무엇을 같게 · 클러스터를 그리는 법 · 먼저 할 것 · 화면의 말)(지금과 실제의 차이 표, 갈 길 다섯: 클러스터 하나에 워크로드 여럿 → 요청량·인스턴스 종류·가용 영역 → 파드 상태·이벤트 → 사건 → 매니페스트). v0.2 는 그대로 끝내고 v0.3 으로 간다. 방향은 넷 다 추천안으로 정함(2026-12-22): 가상으로 같게(실제 클러스터를 읽지 않는다) · 클러스터는 캔버스 위의 큰 틀 · 먼저 "클러스터 하나에 워크로드 여럿" · 화면의 말은 쿠버네티스의 말 그대로. v0.3 ① 시안 `docs/sian/workloads-v1.html`(`picks/workloads-v1` 에서 고르는 중: 틀을 만드는 법 · 파드를 가르는 법 · Service 를 그리는 법)
- 나중에 할 생각(2026-12-22, 스펙 전): 영어로도 보기 `docs/ideas/i18n.md`(v0.2 뒤). 그때까지 새 글자는 글자를 만드는 순수 함수에 모아 둔다. 비용 보기 `docs/ideas/cost.md`(AWS 공개 요금으로 시간당·한 달 값을 어림, 조사 `docs/ideas/aws-prices.md`, 시안 `docs/sian/cost-v1.html` https://claude.ai/artifact/Y2CCZyVSm5UzoU7efyGDzw  에서 넷 다 추천안: 위 줄에 한 값 + 누르면 내역 · 지금 켜져 있는 것의 시간당·한 달 · 제품마다 대표 하나 · v0.3 — "EKS 처럼 보기"의 요청량·인스턴스 종류 단계와 묶는다)
- 진행 중인 스펙: SPEC-010 클러스터 하나에 워크로드 여럿 (`docs/specs/SPEC-010-shared-cluster.md`, in-progress, 상위 이슈 #225, 하위 #226~#234). v0.3 의 첫 단계. 시안 `docs/sian/workloads-v1.html`(https://claude.ai/artifact/5oPAQyye2DSnXhgt79BVrq)에서 셋 다 추천안: 틀은 저절로(클러스터 하나) · 고른 워크로드만 진하게 · Service 는 연결 선의 이름표. EKS 컴퓨트가 클러스터 하나의 Deployment 가 되고 노드는 클러스터의 것이 된다(저장 형식 판 5). 차례: #226 계산과 저장(바탕) → #227 도는 중 설정 · #228 클러스터 칸 · #230 틀과 고르기 · #232 Service 이름표(서로 겹치지 않음) → #229 말 · #231 클러스터 패널 · #233 예시 → #234 마무리
  - #226(PR #236): 클러스터 하나의 계산과 저장 형식 판 5. 문서에 `Architecture.cluster`(기본값 `DEFAULT_CLUSTER`), Deployment 인지는 `isDeployment` 하나로 묻는다. 파드는 만든 차례의 한 목록(`src/sim/cluster.ts`), `nextAutoscale` 이 걸음의 처음에 클러스터를 한 번 맞춘다(Deployment 마다 파드 수 확인 → 놓기 → 노드 늘리기 → 노드 줄이기). 노드 목록은 `SimResult.cluster`, 요소에는 `unplaced`·`canGrow`. 명령 `setNodes`. v0.2 와 같은지는 `src/test/v02Runs.ts` 와 견준다(다시 만들지 않는다), v0.2.0 이 쓴 판 4 글자는 `src/test/savedV4.ts`. 예시 "쉬다가 깨어나는 워커"는 노드 최소 3·최대 20
  - #227(PR #237): 도는 중에 replicas·파드 확장 켜고 끄기·들어온 Deployment 는 그것만 처음 상태로(`admitPods`), 노드당 파드 수만 클러스터 전체. 멈춘 채 놓은 EKS 의 칸은 고리의 `getNextCluster()`(다음 한 걸음의 모습). 노드 번호는 개수를 바꿔도 1 로 돌아가지 않는다
  - #228(PR #238): 클러스터 칸에서 고른 Deployment 의 파드만 진하게(다른 것은 `--color-pod-other`), 무너진 Deployment 의 파드만 문제 색. `clusterDataOf` 의 picked 가 null 이면 모두 진하다. 칸의 글자는 `src/cluster/clusterText.ts`(순수), 올리면 뜨는 정보는 `PodTip`, 요약 문장은 "EKS 클러스터. 노드 N. <이름> 파드 …". 노드 상자의 폭은 파드 칸과 `--cluster-box-w` 가 정한다(글꼴 폭에 기대지 않게 — CI 에서 넘쳤던 것). 머리 글자의 빈칸은 NBSP 라 테스트는 `\s` 로 받는다. E2E 는 `e2e/shared-cluster.spec.ts`
  - #230(PR #241): 캔버스의 클러스터 틀과 클러스터 고르기. `Selection` 에 `{ type: 'cluster' }`(받는 곳은 switch — 갈래가 빠지면 타입 오류), 틀은 `EdgeLabelRenderer` 에(Tab 이 블록들보다 먼저), 네모는 `src/canvas/frameRect.ts` 의 `clusterFrameOf`, 머리의 값·글자는 `src/display/clusterHead.ts`, 키 표의 `onCluster`, 전체 보기·처음 자리는 틀까지(`boundsWithFrame`·`fitViewport`). 클러스터를 고른 패널은 `src/panel/ClusterPanel`(#231 까지 안내 한 줄). E2E 는 `e2e/cluster-frame.spec.ts`
  - #232(PR #240): Service 이름표. Deployment 로 들어오는 호출의 끝에 "Service N/M"(글자 `src/display/service.ts`, 자리 `src/canvas/servicePlace.ts`, 그림 `ServiceLabel`), 그 연결에 올리면 한 줄(`src/element/ConnectionTip` — 연결의 올리면 뜨는 정보는 Service 가 있는 연결에만 있다). E2E 는 `e2e/service.spec.ts`
  - 남은 것: #229 말 · #231 클러스터 패널·칸·그래프("노드 최대" 판정이 `clusterHead.ts` 와 `clusterView.ts` 두 곳 — 합친다) · #233 예시 → #234 마무리(Service 이름표가 틀의 선에 걸치는 자리)
  - E2E 를 여럿이 동시에 돌리면 위 줄의 자리를 재는 테스트가 가끔 떨어진다(#242, 글꼴이 늦게 실리는 것으로 짐작). 그 파일만 다시 돌려 본다
  - 따로(머지됨, PR #235): #224 이어 놓은 새 요소(숫자 키 · ＋ · 놓기 줄)가 화면 밖이면 화면이 따라간다(SPEC-009 AC-40)
- 끝난 스펙: SPEC-007 새로운 기능 보기 (`docs/specs/SPEC-007-whats-new.md`, done 2026-12-22, 상위 이슈 #162, 하위 #163~#167, 수동 QA AC-29~31 이 남음). 시안 `docs/sian/release-v1.html`(https://claude.ai/artifact/KL5dKxA2fM1Y8ujutCtgQH)에서 셋 다 추천안: 위 줄의 버전 글자 · 새 버전 알림 한 줄 · 기능 이름 + 설명. 글은 개발 용어가 아니라 들어간 기능이 무엇인지로 쓴다
  - 순서: #163 부품(design.md·카탈로그) · #164 글 묶음과 버전 값 · #165 본 버전의 판단과 알림의 단추 → #166 버전 단추와 창 → #167 새 버전 알림과 마무리
  - #164: 글 묶음과 버전 값. 글은 `src/release/notes.ts` 의 `RELEASE_NOTES`(새 버전부터, 지금 v0.1 하나)에만 둔다. 앱 버전은 vite `define` 이 `package.json` 에서 넣고 읽는 곳은 `src/release/version.ts` 하나(`APP_VERSION`, 견주는 값 `releaseVersionOf` "0.1", 보이는 글자 `versionLabel` "v0.1"). 버전을 올리고 글을 쓰지 않으면 `notes.test.ts` 가 실패한다
  - #163: 부품(모양만, 카탈로그). 버전 단추 `VersionButton`, 제목과 몸을 받는 창의 틀 `TitledDialog`(`<dialog>`, 앱에서는 `open` 을 주지 않고 ref 의 `showModal()` 로 연다. 머리와 몸이 창을 채워 `event.target` 이 dialog 자신이면 바깥을 누른 것. 몸도 포커스를 받는다. SPEC-009 의 단축키 목록도 쓴다), 글 묶음 `ReleaseNoteView`(`note`·`fresh`), `NoticeLine` 의 단추(`action`). 토큰 `--color-scrim`(28%)·`--dialog-w`·`--dialog-edge`. 앱에 붙이는 것은 #166(버전 단추·창)·#167(알림)
  - #165: 본 버전의 판단과 알림의 단추(앱에 붙이기는 #167). `src/release/seen.ts` 의 `seenOnOpen`(본 버전·지금 버전·저장된 문서가 있는가 → notify·write)은 저장을 시작하기 전에 한 번 묻는다. 처음 온 사람·알 수 없는 값은 지금 버전을 적고, v0.1 을 쓰던 사람은 "0.1" 을 적고 알린다. `noticeStore.showWithAction` 은 닫기나 다음 알림까지 남고, 단추는 알림 사라짐 → action.run → onClosedByPerson 차례, 다른 알림에 밀리면 아무것도 부르지 않는다
  - #166: 버전 단추와 창. 위 줄의 앱 이름 뒤 버전 단추(넓은·좁은·문제 목록 화면) → "새로운 기능" 창. App 이 떠 있는 창을 값 하나(`dialog`)로 갖고, 떠 있는 동안 document 키 처리기를 달지 않는다(계산은 돈다). 본 버전은 아직 null(#167). 가끔 실패하던 `e2e/edit.spec.ts` 의 폭 759 테스트는 두 자리를 한 번에 읽게 고침(#194)
  - #167(PR #206): 새 버전 알림과 본 버전. `src/release/useNewVersion.ts` 가 열 때의 판단(`seen.ts`)·알림·본 버전 적기를 App 에 잇고, 창에는 연 순간의 옛 값(`seenAtOpen`)을 넘긴다. 본 버전은 브라우저 저장소 `bottleneck.seenVersion` 이고 처음 방문에도 적는다("저장소가 비어 있다"는 `bottleneck.current` 가 없는지로 본다). 저장된 것을 읽지 못했다는 알림이 먼저(`held`), 쓸 수 없는 브라우저에는 알리지 않는다. `useWorkspace` 는 `{ workspace, unreadable }`, App 은 `version` prop(테스트용). 던지지 않는 쓰기는 `storage.ts` 의 `writeSafely` 하나. 창의 몸은 `group "내용"`, E2E 에서 알림의 "보기"는 `exact: true`. 자동 AC 는 다 찼고 수동 QA AC-29~31 이 남음. 버전을 올릴 때 `src/release/notes.ts` 맨 위에 글 묶음을 더한다(쓰지 않으면 테스트가 실패)
- 끝난 스펙: SPEC-008 확장 방식 설정 (`docs/specs/SPEC-008-scale-methods.md`, done 2026-12-22, 상위 이슈 #172, 하위 #173~#180·#200, 수동 QA AC-35(실제 브라우저)·36·37·38 이 남음 — `docs/qa-checklist.md`). v0.2 의 셋째 단계. 시안 `docs/sian/scale-v1.html`(https://claude.ai/artifact/BBU8QpNMuxoNYqxsXfSZLu)에서 넷 다 추천안: 방식을 고르면 값이 채워진다 · 접는 묶음 · 앞 시험의 선 · 0개까지. 기본값 조사 `docs/ideas/autoscale-defaults.md`
  - 순서: #173 부품 · #174 값·방식 바꾸기 명령·저장 형식 판 4 → #175 파드 계산 → #176 노드 계산, #177 설정 패널, #178 앞 시험과 견주어 보기 → #179 "쉬는 중" 배지와 예시 "쉬다가 깨어나는 워커" → #180 마무리
  - #173: 확장 방식 부품(모양만): 접는 묶음(`FieldGroup` 의 `fold`) · "쉬는 중" 배지(괜찮음 + badge) · 앞 시험의 선(`GraphData.previous`) · 띠 머리의 못 따라간 동안의 길이(`GraphStrip` 의 `behindTime`). 카탈로그에만 있고 앱에는 #177 · #178 · #179 에서 붙인다
  - #174: 확장 방식의 값(값·검사·명령·저장 형식, 계산은 #175·#176). `AutoscaleSettings` 에 method(utilization|queue)·perPod·wakeInterval·step(one|double)·scaleDownWait, `NodeSettings` 에 method(karpenter|clusterAutoscaler)·callInterval·emptyWait — 방식에 없는 값도 늘 있고 검사한다. 방식의 기본값과 출처는 `src/sim/methods.ts` 하나(제품 표·명령·판 옮기기가 읽음). 명령 `setScaleMethod`(target pods|nodes, 표의 값만 채움, 같은 방식이면 그대로), 새 문제 `podMinZero`(사용률 기준의 파드 최소 0). 저장 형식 판 4: 판 1 → 2 → 3 → 4(`MIGRATIONS`), 앞 판의 파드 최소 0 은 1 로 올려 연다. SPEC-006 이 쓴 글자는 `src/test/savedV3.ts` — 다시 쓰지 않는다
  - #175: 파드 쪽 계산. `autoscale.ts` 의 `checkPods` 가 원하는 수(`desiredPods`: 사용률 기준·큐 기준) → 한 번에 늘리기(`stepLimitOf`) → 줄이기 창(`AutoscaleState.desires`, 시작할 때의 파드 수도 든다) 차례. 0개면 확인 주기 대신 `wakeInterval` 로 확인해 하나를 만든다. 쌓인 건수는 `step.ts` 의 `backlogOf`(앞 걸음의 큐 + 대기열, 받을 파드가 없어 버려지면 적어도 1건). 예시 넷째는 값 그대로 2:45 에 따라잡는다(105초, 노드 2:15·2:30, 파드 9·노드 3, 5분 안에는 줄지 않음), 숫자는 SPEC-008 "예시" 표. 늘어나는 차례를 하나씩 보는 테스트는 `step: 'one'`(줄이는 것까지면 `scaleDownWait: 0`)
  - #176(PR #204): 노드 쪽 계산. 부르기까지(`callInterval`)는 처음 상태부터 이어 세고(`AutoscaleState.lastCall`) 간격이 된 걸음에 모자란 노드를 한 번에 부른다. 빈 노드는 `emptyWait` 뒤(0 이면 다음 걸음)에 사라진다(`EMPTY_NODE_SECONDS` 는 없앰). 자동 확장을 끈 EKS 도 파드 수 확인만 빼고 같은 길(설정이 그대로면 처음 상태 그대로). `canGrow` 는 노드를 부르기를 기다리는 동안도 참. 예시 "자동 확장하는 API"는 5분 안이 그대로(2:45, 105초)이고 Cluster Autoscaler 는 5분 안에 못 따라잡음(10분 시험에서 5:50, 230초)
  - #177(PR #203): 설정 패널의 접는 묶음 "파드 확장"·"노드 확장"과 방식 고르기. 줄·요약은 `src/panel/elementLines.ts`(고르는 줄 `type: 'select'` 는 명령을 만든다, 요약은 `podSummary`·`nodeSummary`), 펼침은 App 의 `useGroupFolds`(제목마다, 저장·되돌리기 없음, 다른 것을 열어도 이어짐). `FieldGroup` 은 늘 접는 묶음. 고르는 칸은 레이블 옆에 들지 않으면 다음 줄. 받지 않은 방식은 칸 아래 알림(`SelectLineField`). E2E 에서 확장 줄을 만지려면 묶음 단추를 먼저 누르고, "방식" 칸은 둘이라 묶음 안에서 찾는다
  - #178(PR #202): 앞 시험과 견주어 보기. 10초 이상 돌고 처음부터 다시 시작하면 그때까지의 기록이 앞 시험(하나만, 저장 안 함, `history.ts` 의 `readPrevious`). 고른 요소의 앞 시험 처리 한도(큐면 쌓인 것)가 점선, 눈금은 앞 시험의 보이는 값까지. 띠 머리의 길이 둘은 그래프의 면과 같은 구간의 합(`graphView.ts` 의 `stripHeadOf`), 큐·한도 없는 요소는 글자 없음. 띠는 `LiveStrip` 이 기록을 읽어 초마다 띠만 다시 그린다(그래프 띠에 더할 것은 App 이 아니라 여기에). 요소 30개·16배에서 프레임 16.7ms
  - #200(PR #209): 큐 기준의 원하는 수에 처리 중인 건수를 더함 — `올림((쌓인 건수 + 처리 중인 건수) ÷ 맡을 건수)`. 처리 중인 건수는 `step.ts` 의 `inFlightOf`(앞 걸음의 초당 처리한 양 × 한 건에 걸리는 시간, 뒤 요소를 기다리는 시간도). 일을 받는 동안에는 큐가 비어도 0개로 줄지 않는다(초당 100·파드 셋은 5:00 에 2 가 되어 머묾). 맡을 건수가 파드당 동시 처리보다 크면 줄었다 느는 되풀이가 남는다(스펙의 경계 상황)
  - #179(PR #212): "쉬는 중" 배지(`blocks.ts` 의 `stateOf`: 괜찮음 + EKS 의 파드 세 상태 모두 0)와 예시 다섯째 "쉬다가 깨어나는 워커"(`idleWorker`: 초당 300 "몰아서", 워커 큐 기준 0~8, RDS 크게. 1:30 깨움 · 2:15 에 21,000건 · 3:28 다 비움 · 이어 가면 8:15 에 0개). 부하 테스트 모양이 다섯("몰아서" `burst`: 20~60% 만 꼭대기, 앞뒤와 끝 값 0, 판 4 그대로). 판 2·3 의 옛 글자 테스트는 `OLD_EXAMPLES`(예시 넷). 이 예시의 워커를 고르면 띠 머리가 "못 따라간 동안 없음"인 것은 #180 에서 정한다
  - #180(PR #216): 마무리. 전체 흐름(AC-33)은 `e2e/load-flow.spec.ts` — 5분 시험에서 Cluster Autoscaler 180초 대 Karpenter 105초, 앞 시험의 선·길이·새로 고침도 여기서 같이 본다(`previous-run.spec.ts` 는 띠 머리의 자리만). 들어오는 연결이 모두 큐에서 오는 요소는 띠 머리에 못 따라간 동안의 글자가 없다(`stripHeadOf`). "부르기까지"는 확인 주기를 나누어떨어지게 하는 값(15초에 1·3·5·15초)이면 바꿔도 결과가 같다. 프레임은 끈·켠 EKS 모두 16.7ms(요소 30개 파일의 EKS 넷으로 잼)
- 끝난 스펙: SPEC-009 빠르게 고치기 (`docs/specs/SPEC-009-quick-edit.md`, done 2026-12-22, 상위 이슈 #181, 하위 #182~#189, 수동 QA AC-33(실제 브라우저)·34·35·36 이 남음 — `docs/qa-checklist.md`). `docs/ideas/quick-edit.md`. 끌기는 지금처럼 화면 밀기, Shift + 끌기가 고르기. 시안 `docs/sian/quick-v1.html`(https://claude.ai/artifact/VmVeXG9mKipi4gwmcjpCLm)에서 셋 다 추천안: 숫자 1~7 로 이어 놓기 · 여럿은 옮기기·지우기 + 복제(⌘D) · ? 목록 창. 보는 키(멈춤 Space · 처음부터 R · 빠르기 ] [ · 전체 보기 F · 그래프 G)
  - 순서: #182 부품(SPEC-007 #163 뒤) · #183 여럿짜리 명령 · #184 단축키 표와 보는 키(SPEC-007 #166 뒤) → #185 숫자 키로 이어 놓기, #186 여럿 고르기 → #187 여럿을 골랐을 때, #188 단축키 목록 창 → #189 마무리
  - #182: 빠르게 고치기 부품(모양만). `Palette` 의 `showDigits?`(종류 단추에 1~7, 장식)·`onShowShortcuts?`(줄 때만 맨 끝에 "단축키" 단추), 여럿을 고른 패널 `src/panel/ElementsPanel`(kinds·onDuplicate·onDelete, 글자는 `elementsText`), 단축키 목록 `src/controls/ShortcutList`(groups → rows → label·keys, keys 의 안쪽은 같이 누르는 키, `TitledDialog` 의 몸), 고르는 네모는 `Canvas.css`(React Flow 의 무리 상자는 숨김). 카탈로그 `src/dev/QuickSections.tsx`. 앱에는 #185~#188 에서 붙인다
  - #183: 여럿짜리 명령(`src/edit/commands.ts`). `moveElements`(ids + dx·dy, 첫 id 의 요소를 20px 격자에 맞추고 나머지는 같은 차이만큼 — 끄는 블록을 맨 앞에)·`removeElements`(닿은 연결도)·`duplicate`(요소와 그 사이의 연결을 설정째, (40, 40)씩 겹치지 않을 때까지, 이름은 번호를 이음, 생긴 요소는 `created.duplicatedIds`). 하나짜리 moveElement·removeElement 는 없앰. 목록이 비었거나 없는 id 가 섞이면 unknownElement
  - #184(PR #205): 단축키 표와 보는 키(Space·R·]·[·F·G). 어떤 키를 언제 받는지는 `src/controls/shortcuts.ts` 의 표가 정하고(`shortcutOf`: 자판의 자리 `code` 로 가림, 칸의 것인가·무엇이 떠 있어도 받는가·되풀이), App 의 `runShortcut` 이 실행한다(떠 있는 것은 `overlay` 로 넘긴다. 했을 때만 `true` 를 돌려줘 브라우저 기본 동작을 막는다). 단축키 목록은 `shortcutGroups` 로 같은 표를 그린다. 블록을 키보드로 고르는 키는 Enter 하나(Space 는 멈춤), React Flow 의 Space + 끌기는 끔. ⌘/Ctrl 은 App 의 prop `mac`(#188)
  - #186(PR #211): 여럿 고르기. 고른 것은 `{ type: 'elements', ids } | { type: 'connection', id }`(`src/canvas/selection.ts`), 하나일 때만 쓰는 곳은 `onlyElementId` 로 묻는다. 네모는 React Flow 가 그리고(`selectionKeyCode="Shift"`) 걸친 요소는 `SelectBox` 가 네모에서 구한다(React Flow 의 select 바뀜은 받지 않는다. 누르기는 onNodeClick·onEdgeClick·onPaneClick). 그리는 동안은 블록의 표시만, 고른 것은 놓을 때. 블록의 `nokey` 클래스가 블록 위의 Shift + 끌기를 네모로 만들지 않는다. 여럿이면 toFlow 가 connectable 을 꺼 ＋·붙는 자리가 없다
  - #188(PR #210): 단축키 목록 창. App 의 `dialog` 가 'whatsNew' | 'shortcuts' | null. "?" 키와 놓기 줄의 ? 단추가 `toggleShortcuts` 로 여닫고, 줄은 `shortcutGroups` 에서 온다. 닫힌 뒤의 포커스는 브라우저의 dialog 가 돌려주므로 닫는 길은 모두 `close()` 를 지난다(상태만 바꿔 치우면 포커스를 잃는다). ⌘·Ctrl 은 App 의 prop `mac`. 문제 목록 화면은 "?" 를 받지 않는다. 놓기 줄은 1280×720 에 약 4px 남는다(e2e/graph.spec.ts 가 지킨다)
  - #185(PR #213): 숫자 키로 이어 놓기. App 의 `placeByDigit`: 요소 하나를 골랐으면 `EditActions.addConnected`(＋ 와 같은 길), 고른 것이 없으면 `centerSpot` 에 놓기, 연결·여럿이면 받지 않음. 이을 수 없으면 `placeAfterReasonText`(`src/canvas/problemText.ts`)를 알림 한 줄로. 새 요소는 포커스도 받는다(`CanvasPlacement.focusElement`). 손동작 중(포인터를 누름)에는 숫자를 받지 않는다(표의 `whileHeld: false`). 놓기 줄의 `showDigits` 를 켬(1280×720 에 남는 높이 약 4px 그대로)
  - #187(PR #214): 여럿을 골랐을 때. 끌기는 `onNodesChange` 의 바뀜을 모아 `moveTo(ids…)` 한 번(끄는 블록이 맨 앞 = 격자의 기준, `withLead`), 화살표는 포커스가 있는 고른 블록에서 고른 것 모두(`SelectedIdsContext`), 지우기·복제는 App 의 `deleteSelected`·`duplicateSelected`. ⌘D 뒤 포커스는 복제한 첫 블록(`CanvasPlacement.focusElement`)
  - #189(PR #217): 마무리. 키보드만의 흐름은 `e2e/quick-flow.spec.ts`. 복제한 것이 화면 밖이면 `CanvasPlacement.reveal`(`viewport.ts` 의 `revealViewport`)이 따라간다. 블록 밖의 화살표는 표의 `nudge`(`moves.ts` 의 `nudgeOf` 를 블록과 같이 씀, 받는 조건은 `typingTarget.ts` 의 `takesArrows`), 묶음은 포커스·고른 것이 바뀔 때 닫힌다(App 의 `onFocus={settle}`, 고른 것을 바꾸는 `EditActions` 는 열린 묶음을 먼저 닫는다). 앱이 넘긴 포커스(숫자 키·복제·＋ 판)는 `tipController.quietly` 로 정보를 띄우지 않는다. 프레임은 30개를 끌어도 16.7ms. CI 시간 제한 20분
  - #224: 새 요소 따라가기. 숫자 키·＋(`EditActions.addConnected`)·놓기 줄 누르기(App 의 `placeAtCenter`)도 복제처럼 App 의 `revealCreated` 로 화면이 따라간다(AC-40). 끌어다 놓기(`placeElement`)와 되돌리기·다시 하기는 움직이지 않는다. E2E 에서 다 보이는지는 `docPage.ts` 의 `expectInView`(이름표까지)
- 끝난 스펙: SPEC-006 클러스터 펼쳐 보기 (`docs/specs/SPEC-006-cluster-view.md`, done 2026-12-22, 상위 이슈 #134, 하위 #135~#143). v0.2 의 둘째 단계. 수동 QA(AC-42·43 실제 브라우저의 프레임, AC-44 실제 폰, AC-45 VoiceOver, AC-46 Safari/Firefox)는 `docs/qa-checklist.md`. 시안(`docs/sian/cluster-v1.html`, https://claude.ai/artifact/8Q9zESyQBJtJpBzoT2TYHc, 고른 것은 그 페이지의 `picks/cluster-v1`)에서 넷 다 추천안으로 고름: 그래프 옆·노드당 파드 수 하나·빨강 그대로 배지만 "늘리는 중"·노드도 저절로
  - 순서: #135 부품(design.md·카탈로그) · #136 노드 설정(값·검사·저장 형식 판 3) → #137 파드·노드 계산 · #140 설정 패널의 노드 묶음 → #138 예시 넷째 · #139 "늘리는 중" 배지·올리면 뜨는 정보 · #141 클러스터 칸 붙이기 → #142 그래프 이름표·노드가 뜬 시각 → #143 마무리
  - #135: 클러스터 부품(모양만, 카탈로그) — 클러스터 칸 `src/cluster`(`<Cluster data={ClusterData} />`, 그릴 값은 `clusterData.ts`: 이름·도는 중 수·뜬 노드 수·걸린 까닭 `cappedBy`·노드 목록(`slots` 는 노드당 파드 수만큼, 놓인 파드가 앞)·자리 없는 수·무너짐·요약 문장. "파드 N · 노드 N"·"파드 최대"·"자리 없음 N" 글자는 칸이 붙인다), 그래프의 노드가 뜬 시각(`GraphData.nodeUps`, 글자가 null 이면 선만. `graphView.ts` 는 아직 빈 목록), 띠의 몸통(`GraphStrip` 에 그래프 뒤로 칸을 넣으면 오른쪽, `stacked` 면 아래. 오른쪽 폭 280px), 배지 "늘리는 중"(`StatusBadge` 는 글자를 받는다), 패널 묶음 제목 `FieldGroup`(`src/panel/fields.tsx`). 파드 칸 10px·한 줄에 넷(노드당 파드 수가 8 을 넘으면 여덟), 아주 많으면 칸 안 스크롤. 앱에 붙이는 것은 #139~#142
  - #136: 노드 설정(값·검사·저장 형식). `ComputeSettings.nodes`(`NodeSettings` — podsPerNode·min·max·startupTime, Lambda 는 null), 기본값은 제품 표(`defaultNodesOf`), 범위는 `validate.ts`(`nodes.*`), 새 문제 `nodeMinAboveMax`. 저장 형식 판 3: 판 1 → 2 → 3 을 차례로 옮기고, 앞 판의 파드(개수·파드 최대 가운데 큰 쪽)가 다 안 들어가면 노드 최대를 올린다(100 까지). 있고 없음은 읽기가 거르고 검사는 범위만. SPEC-005 가 쓴 글자는 `src/test/savedV2.ts` — 다시 쓰지 않는다. 테스트의 `LARGE`(파드 100)는 노드 최대 25. 계산은 #137
  - #137: 파드·노드 계산. EKS 는 늘린 파드가 노드에 놓여야 뜨기 시작하고 빈자리가 없으면 노드를 기다린다. 상태와 다섯 차례(만들기·없애기·놓기·노드 늘리기·줄이기)는 `src/sim/cluster.ts` 의 순수 함수, 부르는 차례는 `autoscale.ts`. 결과의 `ElementResult.cluster`(`ClusterResult`: unplaced·podsPerNode·nodes[{number, up, pods}]·canGrow — EKS 만, 모습이 같으면 앞 걸음과 같은 객체), `count` 는 도는 중·`starting` 은 뜨는 중인 파드 수. 빈 노드는 30초(`EMPTY_NODE_SECONDS`) 뒤 사라진다. 한 번도 놓이지 않은 파드는 목록이 아니라 수로 센다(개수에 위 끝이 없다). 예시 넷째는 3:00 에 따라잡지만 DB 가 3:00~3:06 에 무너져 #138 이 값을 맞춘다
  - #140: 설정 패널의 노드 묶음. `linesOf` 가 EKS 컴퓨트의 줄 끝에 묶음 항목(`{ type: 'group', title: '노드', lines }`)을 넣고(자동 확장을 꺼도, `nodes` 가 null 이면 없음) `ElementPanel` 이 `FieldGroup` 으로 그린다. 자동 확장 줄의 이름은 파드 최소·파드 최대·파드가 뜨는 시간. 받지 않는 값의 문장은 `src/panel/units.ts` 의 `rejectText` 한 곳. 높이 720 에서 EKS 패널은 자동 확장을 꺼도 84px, 켜면 344px 넘쳐 패널만 스크롤
  - #138: 예시 넷째의 DB 를 RDS 크게로(노드가 뜬 직후 밀린 것을 받는 3:00~3:06 에 RDS 보통이 무너져서). 1:00 에 뛰어 3:00 에 따라잡고 노드는 2:30·3:30·4:30 에 뜬다(가장 많을 때 파드 12·노드 4), 끝 값으로 이어 가면 파드 4·노드 1. 숫자는 `examples-run.test.ts` 와 SPEC-006 "예시 자동 확장하는 API" 표. 전에 저장한 것은 RDS 보통 그대로 열린다(`src/test/examplesInV2.ts`)
  - #139: "늘리는 중" 배지와 올리면 뜨는 정보의 파드·노드 줄. 배지는 `src/display/blocks.ts` 의 `stateOf` 가 무너짐·원인인 요소의 `cluster.canGrow` 로 붙이고(따라 무너짐이 먼저, 상태는 `down` 그대로), 파드·노드 줄은 `src/display/tips.ts` 의 `podRows`("지금 개수" 줄은 없앰). 올리면 뜨는 정보의 값 목록은 줄마다 폭을 따로 나눈다(`.element-tip-row`, 긴 파드 줄이 다른 줄의 이름을 좁히지 않게)
  - #141: 클러스터 칸을 그래프 띠에. App 이 어느 컴퓨트인지 정한다(넓은 화면은 고른 EKS `pickedClusterOf`, 좁은 화면은 자동 확장을 켠 첫 EKS `firstClusterOf`), 폭 1024 미만은 그래프 아래(`stacked`). 그릴 값은 `src/cluster/clusterView.ts`(순수, `createClusterReader` — 모습·걸린 까닭·무너짐·이름이 그대로면 앞 객체), 고리를 읽는 것은 `LiveCluster`. 걸린 까닭은 결과를 낸 때의 설정으로(`loop.getSteppedArchitecture()`), 둘 다면 노드 최대. 자리 없음 칸은 32개까지("+N"). 칸이 있으면 그래프는 `narrow`(폭 1024 에서 412px). 잰 값은 스펙 기술 메모
  - #142: 그래프의 파드·자리 없음 이름표와 노드가 뜬 시각. 이름표는 EKS 면 "파드 N+M", 자리 없음은 늘 셋째 줄(수에 위 끝이 없다), Lambda 는 "개수 N". 뜬 시각은 결과가 준다(`ClusterResult.nodes[].upAt`, 초, 처음 상태의 노드는 0) — 기록은 점을 넣을 때 앞 점 뒤부터 이번 점까지 뜬 것을 요소마다의 목록에 더한다(`history.readNodeUps`). 노드 글자는 선의 왼쪽(축의 왼쪽 끝이면 오른쪽), 겹치는지는 가장 짧은 그래프 412px 의 비율로(`geometry.ts` 의 `nodeUpPlace`). 잰 값은 스펙 기술 메모 "이름표의 자리"
  - #143: 마무리. 전체 흐름(`e2e/load-flow.spec.ts` — 노드가 뜨는 시간을 줄이면 못 따라간 동안이 120초 → 90초), 요소 30개·16배에서 칸이 있어도 프레임 16.7ms(스펙 기술 메모 "프레임"). 고리는 요소를 지운 아키텍처를 받으면 걸음을 기다리지 않고 상태·결과에서 바로 뺀다(`step.ts` 의 `withoutRemoved`, 알리지 않음) — 멈춘 채 지웠다 되돌려도 처음 상태. 좁은 화면은 캔버스 크기가 바뀌면 처음 자리를 다시 놓는다(`Canvas` 의 `InitialView refit`, 지금 자리가 마지막으로 놓은 자리와 같을 때만). 넓은 화면은 고르기만 해도 띠의 높이가 바뀔 수 있어 처음 한 번뿐
- 끝난 스펙: SPEC-005 부하 테스트 모양과 시간 그래프 (`docs/specs/SPEC-005-load-test.md`, done 2026-12-22, 상위 이슈 #109, 하위 #110~#118). 수동 QA(AC-31·45 실제 브라우저의 프레임, AC-46 실제 폰, AC-47 VoiceOver, AC-48 Safari/Firefox, AC-25 폰 터치)는 `docs/qa-checklist.md`. 시안(`docs/sian/load-v1.html`, https://claude.ai/artifact/5afr4STGxS25Be2k8Ysfwj)에서 조작 줄에서 고르기·캔버스 아래 띠·트래픽·응답 시간 + 고른 요소·멈추고 그래프를 남기기로 고름
  - 순서: #110 부품(design.md·카탈로그) · #111 모양과 시험 길이(값·계산·검사·저장 형식 판 2) → #112 끝에서 멈추는 고리 · #113 그래프 기록 저장소 · #114 예시 넷째 → #115 조작 줄 · #116 그래프 띠 → #117 고른 요소·포인터 값 → #118 마무리
  - #110: 부하 테스트 부품(모양만, `src/graph`) — 그래프 띠·시간 그래프·모양 고르는 칸, 레이블 없는 고르는 칸 `SelectBox`. 그릴 값은 `GraphData`(graphData.ts, 새 점이 들어오거나 올 모양이 바뀔 때만 새 객체로), 폭은 재지 않고 CSS 가 늘린다(지금 선은 `translateX(비율%)`). `Graph` 는 `GraphStrip` 안에 둔다(옆으로 넘치는 층을 띠가 자른다). 앱에 붙이는 것은 #115~#117, 배치를 지키는 E2E 는 #116 에서
  - #111: 모양과 시험 길이(값·계산·검사). `SourceSettings.shape`·`Architecture.duration`(목록 `SHAPES`·`DURATIONS`), 모양 값은 `src/sim/shape.ts` 하나(`shapeRatioAt`·`sourceRateAt`, 걸음의 시각은 걸음의 끝이라 결과의 시각과 같다), 처음 결과(시각 0)의 발생원은 시각 0 의 양, 결과에 뜨는 중인 개수 `starting`, 명령 `setDuration`(모양은 `setSettings`), 검사 `unknownShape`·`unknownDuration`(`Problem.target` 에 `architecture`, id 는 null), 위 줄 요약의 무게는 그 시각의 양. 저장 형식 판 2(판 1 은 일정·5분으로 옮겨 읽음, v0.1.0 이 쓴 글자는 `src/test/savedV1.ts` 와 `docs/qa/thirty-elements.json` — 다시 쓰지 않는다)
  - #112: 모양이 끝나면 멈추는 고리 — 이어진 발생원 가운데 "일정"이 아닌 것이 있으면 시험 길이의 걸음에서 정확히 멈춘다(16배에서도, 남는 시간은 버림). 끝남은 `loop.isFinished()`(바뀌면 subscribe 로 알림), 끝난 뒤 `setRunning(true)` 는 끝 값으로 이어 가기(시각이 길이에 닿았으면 다시 멈추지 않음), 끝난 뒤 `reset()` 은 바로 돈다. 길이가 바뀌거나 길이를 지난 뒤 모양이 바뀐 아키텍처를 받으면 고리가 처음부터(멈춤·빠르기 그대로). 고리가 스스로 멈추거나 돌면 `onRunningChange` 로 App 의 멈춤 상태에 알린다. 단추 이름·알림은 #115
  - #113: 그래프 기록 저장소 `src/graph/history.ts`(React 를 모름, 고리를 구독만). 계산의 시각 1초마다 한 점을 시험 길이만큼(첫 점 0:01), `readPoints`·`readElement`(시각 구간, 양 끝 포함), 바뀌었는지는 `getRevision`. 응답 시간·오류율·트래픽 합은 위 줄 요약과 같은 `connectedLoadOf`(summarize.ts, 보내는 요청이 없으면 null). 고친 아키텍처는 고리와 함께 `history.setArchitecture` 에도 넘긴다(멈춘 동안 지웠다 되돌린 요소). 앱에 붙이는 것은 #116
  - #114: 예시 넷째 "자동 확장하는 API"(`autoscaleApi`, `src/sim/examples.ts`) — 사용자(갑자기, 꼭대기 초당 600) → ALB → API 서버(EKS 파드 3, 자동 확장 켬) → DB(RDS 보통 — #138 에서 RDS 크게로). 1:00 에 뛰어 2:15 에 따라잡고(가장 많을 때 11개) 끝 값으로 이어 가면 4개까지 준다(노드를 기다리게 된 #137·#138 뒤로는 3:00·12개, SPEC-006 의 줄을 본다). 숫자는 `examples-run.test.ts` 와 스펙 "예시 넷째" 표에 고정. 처음 방문에 열리는 것은 그대로 "큐로 나눈 비동기 작업"
  - #115: 조작 줄에서 모양·길이 고르기. 발생원마다 숫자 칸 뒤 "〈이름〉 모양"(setSettings), 멈춤 앞 "시험 길이"(setDuration), 둘 다 panelActions.edit 로 한 단계, 좁은 화면에서도. 목록·그림의 점·끝난 알림 문장은 `src/controls/loadTest.ts`. 끝나서 멈추면(loop.isFinished) 단추가 "끝 값으로 이어 가기"(폭은 가장 긴 이름에 고정)이고 알림 한 줄. 끝나서 멈춘 채 다른 것을 열면 연 문서는 돈다(App 이 loopRef 로 고리에 묻는다, 사람이 멈춘 것이면 멈춘 채). 폭 390 은 세 줄 157px(슬라이더가 `--traffic-slider-min-w` 까지 줄고 시간 묶음은 display: contents), 1280 은 발생원 하나 한 줄·둘 두 줄
  - #116: 그래프 띠를 앱에 붙임(트래픽·올 모양·응답 시간). 접힘은 App 의 상태(처음만 화면 폭을 따름, 저장 안 함). 기록은 LiveView 가 고리 바로 뒤에 만들고 고친 아키텍처를 고리·기록 둘 다에 넘긴다. 그릴 값은 순수 함수 `src/graph/graphView.ts`(기록·올 모양이 그대로면 같은 객체), React 로 그린다(요소 30개 16배에서 펼침·접힘 프레임 같음). 이어진 발생원은 `connectedSourcesOf`(architecture.ts) 하나로. 놓기 줄이 낮으면 종류 목록만 스크롤하고 되돌리기·다시 하기는 늘 보인다. 높이 720 에서 놓기 줄로 여럿 놓는 E2E 는 띠를 접고 시작한다
  - #117: 고른 요소의 선(들어오는 양·처리 한도·못 따라간 동안, 큐는 쌓인 것)·이름표·범례와 포인터 값. App 이 고른 요소를 `pickedElementOf`(발생원·연결은 null)로 구해 `LiveGraph` 와 `legendOf` 에 넘긴다. `createGraphReader` 는 고른 id 도 비교해 바꾸면 `history.readElement` 로 처음부터 다시 만든다. 포인터는 `Graph` 의 `onPointer`(축의 비율, 벗어나면 null) → `LiveGraph` 가 자리를 갖고 `pointerMarkerOf` 로 값을 만든다(정수 초, 지나지 않은 시각은 올 모양만). 응답 시간은 `response.lines`(값이 없는 때에서 끊긴 선들). 못 따라간 동안은 들어오는 양 > 처리 한도뿐이라 블록의 무너짐보다 먼저 끝난다
  - #118: 마무리. 그래프 띠를 화면 폭 전체에서 캔버스 바로 아래(캔버스와 같은 폭)로 옮김 — `App.css` 의 가운데 열 `.app-stage`(캔버스 + 띠), 놓기 줄·설정 패널은 위 줄과 조작 줄 사이의 높이를 그대로 쓴다. 띠가 짧아져 이름표가 왼쪽으로 넘어가는 자리의 경계를 화면 폭 1024(`wideScreen.ts` 의 `roomy`)로 따로 둠. 전체 흐름 `e2e/load-flow.spec.ts`(확인 주기를 줄이면 못 따라간 동안이 75초 → 45초), 요소 30개·16배에서 고른 채·포인터를 올린 채도 프레임 16.7ms(스펙 기술 메모 "프레임"). 멈춤 단추의 폭과 끝났다는 알림은 그대로(까닭은 스펙)
- 끝난 스펙: SPEC-001 흐름 계산 (`docs/specs/SPEC-001-flow-model.md`, done 2026-12-20, 상위 이슈 #14, 하위 #15~#21). 계산은 `src/sim`, 화면이 아는 것은 `createState`·`step`·`readResult` 셋
  - #15: 값의 타입·연결 방식·제품 표·저장 형식(`src/sim`)
  - #16: 검사(`validateArchitecture`, 문제 코드 여덟 개 — 스펙의 짝·자기 자신·두 번째 연결·순환·범위 + 겹치는 id·없는 요소·자동 확장 최소>최대)와 기준 예시(`BASELINE_ARCHITECTURE`)
  - #17: 한 걸음의 틀(`createState`·`step`·`readResult`)과 요소 하나의 규칙(처리 한도, 대기열, 거절·타임아웃, 캐시·로드 밸런서 나누기)
  - #18: 연결 — 호출에 걸리는 시간 = min(뒤 요소의 앞 걸음 응답 시간, 타임아웃)(되먹임), 넣기·꺼내기(큐는 이번 걸음 안에서 맞춤, 꺼내는 요소는 호출 먼저·남는 한도만큼, 뒤에서 실패할 몫은 큐에 남음), 재시도 배수와 끝내 실패하는 비율, 실패 비율을 발생원까지 전달. 결과에 요소마다 실패 비율, `queues`(쌓인 것·늘어나는 속도·대기 시간), `sources`(응답 시간·오류율). 기준 예시 500·1,000·1,500 에서 스펙 값으로 모이고 출렁이지 않는다
  - #19: 자동 확장(확인 주기마다 앞 걸음의 사용률로 하나 늘리기·줄이기, 늘린 것은 뜨는 시간 뒤부터 처리 한도에. 지금 개수는 상태 `SimState.autoscale` 에만 두고 설정값은 고치지 않는다)과 도는 중 설정 바꾸기(상태는 요소·연결 id 로 이어지고, 새 요소는 처음 상태, 빠진 요소의 상태는 사라진다)
  - #20: 문제 신호(`src/sim/status.ts`). 결과에 요소마다 `status`·`downAt`·`downRole`, 전체 `firstDown`. "밀림"·"따라 무너짐" 배지 글자는 화면이 붙인다
  - #21: 기준 예시의 숫자(AC-30~34)를 `baseline-run.test.ts` 로 고정. 계산을 고치면 이 테스트가 먼저 알려 준다
- 끝난 스펙: SPEC-002 흐름 보기 (`docs/specs/SPEC-002-flow-view.md`, done 2026-12-20, 상위 이슈 #23, 하위 #24~#29 — #24 캔버스 → #25 계산 고리 → #26 위 줄·조작 줄, #27 흐르는 점, #28 올리면 뜨는 정보 → #29 마무리). 수동 QA(AC-27·28, 실제 폰·VoiceOver·브라우저별 슬라이더)는 `docs/qa-checklist.md`
  - #24: 화면 틀 세 줄(위 줄·캔버스·아래 조작 줄 자리), 캔버스(React Flow)에 기준 예시의 요소 블록·연결 선, 밀기·확대(0.25~2배)·전체 보기, 옮기기·잇기·고르기·지우기 끔, 검사를 통과 못 하면 문제 목록. 블록 값은 아직 멈춘 값(`frozenBlock`) — #25 가 계산 결과로 바꿔 끼운다
  - #25: 계산 고리(`src/loop`, 프레임마다 0.05초 걸음을 실제 시간 × 빠르기만큼, 한 프레임 12 걸음 상한·밀린 시간 버림, 탭이 가려지면 멈추고 따라잡지 않음)와 블록 값(`src/display/blocks.ts` — 계산 결과 → 게이지·숫자·상태 배지, `src/display/format.ts` — 숫자 표기). 요소마다 자기 블록 값만 구독해(`src/canvas/blockStore.ts`) 바뀐 블록만 다시 그린다. 아래 줄 오른쪽에 지난 시간. 빠르기·멈춤·처음부터·아키텍처 바꾸기는 고리에 자리만 있고 단추는 #26
  - #26: 위 줄 요약(`src/summary` — 응답 시간·오류율은 보내는 양으로 무게를 둔 평균, 먼저 무너진 곳만 알림 영역 `role="status"`)과 아래 조작 줄(`src/controls` — 발생원마다 트래픽 슬라이더·숫자 칸, 멈춤/이어 가기, 처음부터, 빠르기 1·4·16배). 트래픽을 바꾸면 발생원 값만 바꾼 새 아키텍처를 고리에 넘긴다(대기열·시각은 이어짐). 멈춘 동안 바꾼 트래픽은 이어 가기 뒤 블록에 보인다. 문제 목록 화면에는 요약·조작 줄이 없다
  - #27: 흐르는 점(`src/dots`). 연결 위에 한꺼번에 √양÷6 개(하나 이상, 연결마다 12개까지), 호출은 채운 점·넣기/꺼내기는 빈 고리, 무너진 요소로 가는 점은 빨갛고 크다(`--dot-r-hot`). 늘 `--dot-travel` 동안 지나고(빠르기와 상관없음) 화살촉 앞 `--dot-stop` 에서 사라진다. 고리가 걸음을 알린 뒤 0.1초 안의 프레임만 움직여 멈춤·탭 가림에서 서고 따라잡지 않는다. 동작 줄이기면 그리지 않는다. 그리는 방법은 SVG(ADR 002, 요소 30개·점 319개 측정)
  - #28: 올리면 뜨는 정보(`src/tip`, `src/display/tips.ts`). 포인터 오른쪽 아래(`--tip-gap`), 키보드 포커스면 블록 옆, 터치는 누르기. 화면 끝(`--tip-edge`)을 넘는 축만 뒤집는다. 하나만 뜨고 Esc 로 닫히며(그 요소에 머무는 동안 다시 안 뜸) 떠 있는 동안 블록이 `aria-describedby` 로 가리킨다. 종류마다 스펙 "값 목록"의 줄, 따라 무너졌으면 마지막 줄 "원인". React Flow 확대 밖 화면 좌표에 그리고, 포인터가 움직이면 `transform` 만 바꾼다. 블록은 `pointer-events: auto`(React Flow 가 끈 것을 되살림, 밀기·확대는 그대로)
  - #29: 좁은 화면과 마무리. 처음 자리는 전체를 맞추되, 그러면 블록의 큰 숫자가 11px 아래가 되는 좁은 화면(폭 390)은 0.88배에서 발생원부터(`src/canvas/viewport.ts`, React Flow 의 `fitView` 대신 요소를 잰 뒤 한 번 놓는다). 슬라이더 눈금 1·화살표만 10, 슬라이더를 직접 그려 포커스 링은 손잡이에만, 캔버스가 움직이면 포인터로 뜬 정보도 닫힘, 오류율 표기를 `src/display/format.ts` 로. 16배 숫자·뜬 정보 자리·`nodes` 다시 만들기는 재 보고 그대로 둠(스펙 기술 메모)
- 끝난 스펙: SPEC-003 놓고 잇기 (`docs/specs/SPEC-003-edit.md`, done 2026-12-21, 상위 이슈 #54, 하위 #55~#64·#73). 수동 QA(AC-32 끄는 동안의 프레임, AC-33 지우고 다시 놓아 잇기 1분, 태블릿 터치·VoiceOver·Safari/Firefox 슬라이더)는 `docs/qa-checklist.md`. 화면 틀은 시안(`docs/sian/edit-v1.html`, https://claude.ai/artifact/Srqyjzaf6wVypnHigCLiX1)에서 옆 패널·놓으면서 잇는 ＋·되돌리기로 고름
  - 순서: #55 부품(design.md·카탈로그) · #56 고치는 명령과 되돌리기 기록(`src/edit`, 순수 함수) → #57 화면 틀과 고르기·옮기기 → #58 놓기 줄에서 놓기, #59 끌어 잇기 → #60 ＋, #61 설정 패널(요소) → #62 설정 패널(연결)·지우기 → #63 되돌리기 단축키·단추 → #64 마무리. #73(놓기 다듬기: 겹치지 않게 놓기, 이어지지 않은 발생원은 요약에서 빼기)은 #58 캡처에서 나와 더함
  - #55: 놓고 잇기 부품(모양만, 카탈로그): 놓기 줄·종류 단추·끄는 동안의 요소·＋의 종류 판(`src/palette`), 설정 패널의 틀과 줄(`src/panel`, 칸의 초안·알림 문장은 받는 쪽이 정한다), 요소 블록 `selected`·`dimmed`, 연결 선 `selected`·잇는 중의 선, 붙는 자리·＋·이을 수 없는 이유(`src/element`), 빈 캔버스. 트래픽 슬라이더 모양을 `src/controls/Slider` 로 꺼내 같이 쓴다
  - #56: 고치는 명령과 되돌리기 기록(`src/edit`, 순수 함수). 명령 열 개(`EditCommand`)는 `(아키텍처, 명령, nextId) → 새 값 | 이유 코드`, 이을 수 있는지·범위는 `validateArchitecture` 를 그대로 써서 바꾼 요소·연결의 첫 문제를 이유로. 편집 상태 `Editor` = 되돌리기 기록(아키텍처 값 목록, 50 단계, 묶음 editInBatch/endBatch, 같은 값이면 단계 없음) + 줄지 않는 id 세는 값(요소 e<n>·연결 c<n>). 트래픽도 `setSettings`(발생원). 범위는 `validate.ts` 의 값 이름 표(`rangeOf`)
  - #57: 화면 틀(위 줄 / [놓기 줄 · 캔버스 · 설정 패널] / 조작 줄, 그래프 띠는 #118 부터 캔버스 아래, 폭 760 미만은 캔버스만 — `src/layout/wideScreen.ts`). App 이 편집 상태 저장소(`src/edit/editorStore.ts`)를 갖고, 고친 아키텍처를 화면에 알리기 전에 고리에 먼저 넘긴다(새 요소의 블록이 걸음 전에도 처음 값). 트래픽도 명령(`setSettings`)으로. 고르기(블록·연결 선 하나, 빈 곳·Esc 로 풂, 블록에서 Enter·Space, 좁아지면 풂)는 App 의 상태, 옮기기는 React Flow 의 자리 바뀜 → `moveTo`(끄는 동안 묶음, 놓으면 한 단계)와 고른 블록의 화살표 키 → `moveBy`(블록을 떠나면 한 단계)(`src/edit/moves.ts`). 끄는 동안 올리면 뜨는 정보는 뜨지 않는다. `nodes`·`edges` 는 자리·연결·고른 상태가 바뀔 때만 새로(`src/canvas/useFlow.ts`·`sameLayout`). 되돌리기 단추는 #63
  - #58: 놓기 줄에서 놓기. 누르기·Enter 는 캔버스에 보이는 곳의 가운데, 끌어다 놓기는 놓은 자리(블록 가운데가 포인터, 왼쪽 위는 명령이 20px 격자에)에 `addElement` → 새 요소를 고른다. 끌기는 포인터 이벤트(누른 단추가 포인터를 잡음, 6px 넘게 움직여야 끌기, 캔버스 밖·Esc 면 없음, 끌기 뒤 click 은 삼킴). 끄는 동안의 요소는 화면 좌표의 층(`DragLayer`)에서 `transform` 으로, 놓일 이름은 `newElementName`. 캔버스는 놓을 자리를 ref(`CanvasPlacement`: centerSpot·dropSpot·dragStart·dragEnd)로 내준다
  - #59: 붙는 자리에서 끌어 잇기. 넓은 화면에서 블록에 올리거나 고르면 네 면에 붙는 자리(React Flow Handle 에 `connect-point` 모양, 위·아래는 연결 선이 닿는 곳과 같이 가운데에서 왼쪽), 블록 전체를 덮는 받는 곳(`connect-target`)에 놓으면 `EditActions.connect` → `connect` 명령, 새 연결을 고른다. 이을 수 없는 블록·이유는 `src/edit` 의 `connectBlockers`(끌기 시작에 한 번), 끄는 동안 흐림·포인터 옆 이유(`ConnectingOverlay`, 문장은 `problemText.ts` 의 `connectReasonText`)·잇는 중의 선(`ConnectingFlowLine`). 놓는 곳은 블록 위뿐(`connectionRadius` 0), Esc·빈 곳은 그만두기(Esc 는 고른 것을 풀지 않음)
  - #61: 설정 패널(요소). 요소를 고르면 이름(고칠 수 있음)·종류·제품과 종류마다의 줄(`src/panel/elementLines.ts`), 고침은 명령(rename·changeProduct·setSettings, `src/panel/panelActions.ts` — 슬라이더는 beginBatch·놓을 때/떠날 때 endBatch). 화면 단위(ms·%) ↔ 값은 `src/panel/units.ts` 한 곳. 칸의 초안 규칙은 `src/controls/useDraft.ts` 하나(트래픽 숫자 칸도): Enter 에 받지 않으면 알림, 떠나면 앞 값, 칸의 Esc 는 칸에서 끝남. 개수를 세는 값은 정수만(SPEC-001 범위). 패널은 요소 id, 줄은 제품을 key 로. 높이 720 에서 자동 확장 켠 컴퓨트는 패널만 37px 스크롤
  - #60: 놓으면서 잇는 ＋. 고른 블록 오른쪽 아래(링 모서리)에 ＋(`src/canvas/PlusMenu` — ＋·종류 판·펼침·Esc·밖 누르기), 종류는 `EditActions.connectableKinds`(고른 블록 하나만, 고를 때 한 번), 고르면 `EditActions.addConnected` → `addConnected` 명령(한 단계) → 새 요소를 고른다. DB·외부 API·잇는 중에는 없음. ＋·판 안의 포인터·포커스·키는 블록의 것(뜬 정보·고르기·옮기기)이 아니다(`ElementNode` 의 `inPlusMenu`). 판의 Esc 는 판만 닫고 포커스를 ＋ 로, 판 안은 화살표(`KindPicker`)·Enter, 키보드로 고르면 새 블록에 포커스(`focusRequest.ts`). 새 요소가 화면 밖이면 따라간다(#224)
  - #62: 설정 패널(연결)과 지우기. 연결을 고르면 방식마다의 줄(`src/panel/connectionLines.ts` — 호출 비율·타임아웃·재시도, 넣기 비율+설명, 꺼내기 설명), 로드 밸런서에서 나가는 호출은 지금 몫(`rules.ts` 의 `outgoingRatios`). 숫자 줄은 `NumberLineField` 하나를 요소·연결 패널이 같이 쓴다. 지우기는 패널의 "지우기"·Delete·Backspace(App 의 document 키 처리기, 칸이면 `src/controls/typingTarget.ts` 가 막음, React Flow 지우기는 끈 채 명령으로). 지운 뒤 고른 것을 풀고 포커스는 캔버스(`tabIndex` -1, 링 없음)로. 지운 id 로 블록이 한 번 더 그려지는 것은 #63 이 구조로 풀었다(`flushSync` 순서는 걷어 냄)
  - #63: 되돌리기·다시 하기. 놓기 줄의 단추 둘(`canUndo`·`canRedo`)과 App 의 document 키 처리기의 ⌘Z·⇧⌘Z·Ctrl+Z·Ctrl+Shift+Z·Ctrl+Y(`src/controls/historyKeys.ts` — 키 판정 `historyKeyOf`, 포인터를 누른 손동작 중인지 `watchPointerHeld`). 글자 칸·숫자 칸이면 칸의 것(`typingTarget.ts` 의 `isTextField`, 고르는 칸은 앱이 받음), 손동작 중·되돌릴 것이 없으면 받지 않음(`preventDefault` 는 처리할 때만), 좁은 화면은 없음. 묶음은 그 손동작의 것: `edit`(한 단계)·`undo`·`redo` 는 열린 묶음을 먼저 닫고, 끄는 동안은 `editInBatch`(`moves.ts`·`panelActions.slide`). 트래픽도 패널과 같은 길(숫자 칸 `edit`, 슬라이더 `slide`·`settle`, 끌어 넣은 값은 10 단위 `traffic.ts` 의 `draggedTraffic`). 고른 것이 아키텍처에서 없어지면 App 이 그릴 때 푼다(되살아난 것은 고르지 않음). 사라진 요소의 모양은 `blockStore.get` 이 `null` → `ElementNode` 가 아무것도 그리지 않음(지우기·되돌리기 모두, 길마다 순서를 맞추지 않는다). 슬라이더를 밖에서 놓아도 chromium 은 pointerup 을 슬라이더에 보내 묶음이 닫힌다(`e2e/undo.spec.ts`)
  - #64: 마무리 확인. 전체 흐름(`e2e/flow.spec.ts` — 설정으로 큐에 쌓고, 멈춘 채 큐를 지우고 새로 놓아 물려받지 않는지, 지운 뒤 남은 블록의 보이는 글자, 붙는 자리·＋ 로 다시 잇고 설정을 바꾸는 동안 지난 시간이 오르고 새 요소로 점·게이지)과 키보드(`e2e/keyboard.spec.ts` — 놓기→고르기→옮기기→＋ 잇기→설정→지우기→되돌리기, 놓기 줄·요소/연결 패널·＋ 의 이름과 포커스 링을 찍은 그림의 링 색으로). 고친 것: 이을 수 없는 이유(`ConnectingOverlay`, `placeTip` 을 캔버스 크기로)와 ＋ 의 종류 판(`src/canvas/pickerFlip.ts`, 펼칠 때 한 번 재서 `data-flip-x`·`data-flip-y`)이 캔버스 끝에서 넘치는 축만 뒤집힘, 지운 요소에 떠 있던 뜬 정보가 되살아날 때 다시 뜨지 않게(`TipLayer` 가 대상의 값이 없으면 놓음 — #62·#63 캡처의 "옛 숫자"는 반투명하게 나타나던 이 뜬 정보로 보임), 좁은 화면의 빈 캔버스 문장, 길이 토큰 읽기를 `src/styles/lengthOf.ts` 하나로. 요소 30개에서 끄는 동안 프레임 16.7ms(메인 스레드 4.3~5.2ms, 스펙 기술 메모). 새 요소가 화면 밖에 놓이는 정도는 스펙 열린 질문에(#224 에서 따라가는 것으로 정함)
  - #73: 놓기·＋ 의 비키기는 겹침 기준(`src/edit/footprint.ts` 의 `overlaps` — 블록 116×96 + 이름표 24 + 둘레 틈 20, 왼쪽 위끼리 가로 156·세로 160 미만이면 겹침, 옮기기는 막지 않음). 블록 크기 값은 `tokens.test.ts` 가 `--block-w`·`--block-h` 와 묶는다. 위 줄 요약은 나가는 연결이 없는 발생원을 평균에서 뺀다
- 끝난 스펙: SPEC-004 저장과 예시 (`docs/specs/SPEC-004-save-examples.md`, done 2026-12-21, 상위 이슈 #83, 하위 #84~#92). v0.1 의 마지막 스펙. 수동 QA(AC-36 브라우저별 내려받기·다시 불러오기, AC-40 사생활 보호 창, AC-42 요소 30개에서 메뉴·저장 중의 프레임, Safari/Firefox 의 pagehide·말줄임, VoiceOver 로 알림·메뉴 줄, 폰 터치·파일 고르기)는 `docs/qa-checklist.md`(요소 30개 파일은 `docs/qa/thirty-elements.json`). 시안(`docs/sian/save-v1.html`, https://claude.ai/artifact/5d7ynCMFL9GQoDxuFRg3Np)에서 이름 메뉴·처음 방문에는 예시가 바로·브라우저에 하나를 저절로·다른 것을 열면 방금 것 하나를 남기기로 고름
  - 순서: #84 부품(design.md·카탈로그) · #85 저장 형식의 이름과 예시 셋(`src/sim`) → #86 문서·다른 것 열기 규칙·브라우저 저장소(순수 모듈) · #87 알림 한 줄 → #88 저절로 저장과 다시 열기 → #89 이름 메뉴와 예시 열기 → #90 방금 것 · #91 파일로 내보내기·불러오기 → #92 마무리
  - #84: 저장과 예시 부품(모양만, 카탈로그): 이름 단추·이름 메뉴(이름 칸은 설정 패널 FieldInput, 저장 상태 saved|failing, 줄 부품 MenuGroup·ExampleRow·KeptRow·FileRow — 받는 쪽이 조립, 줄은 button·지금 열린 줄 aria-current)·예시 작은 그림(`src/doc`, 자리 계산 thumbnail.ts), 알림 한 줄(`src/notice`, 알림 영역은 늘 있고 닫기는 영역 밖, 전체 보기 단추 줄 위). 토큰 --color-notice·--color-on-notice·--doc-menu-w·--doc-thumb-w. 메뉴의 자리(화면 끝에서 비키기)는 #89
  - #85: 저장 형식에 이름 name(판 1 그대로, 없거나 빈칸이면 null), 읽기 실패 코드 notJson·wrongShape·newerVersion·otherVersion(글자는 화면이). 예시 셋 `src/sim/examples.ts`(apiDb 200·cachedApi 500·asyncQueue 500, 숫자는 examples-run.test.ts 로 고정)와 빈 캔버스 BLANK_NAME·BLANK_ARCHITECTURE
  - #86: 문서·작업 공간·저장소·미루는 저장기(`src/workspace`, 순수 TypeScript — src/sim·src/edit 와 같은 린트). 문서 { name, architecture, modified }, 전이 changeCurrent·openDocument·restoreKept(결과에 방금 것 칸에 넣었는가), 저장소 키 bottleneck.current·bottleneck.kept 값 { modified, file }(file 은 저장 형식 글자), loadWorkspace·saveWorkspace 는 던지지 않음, createDeferredSaver(0.5초, schedule·flush, 타이머는 넣어 받음)
  - #87: 알림 한 줄(`src/notice/noticeStore.ts` — 하나만, `show` 4초·`showUntilClosed` 닫기나 다음 알림까지, 같은 글자가 이어지면 그대로 두고 4초만 다시. 타이머는 넣어 받고 테스트는 `src/test/frames.ts` 의 `manualTimer`). App 이 저장소를 LiveView 바깥에서 갖고(`notices` 받는 자리) LiveView 에 넘긴다. 층은 캔버스 안(`Canvas` 의 children)에만, 문제 목록 화면에는 없다
  - #88: 저절로 저장과 다시 열기. 화면의 문서 쪽은 작업 공간 저장소(`src/workspace/workspaceStore.ts` — 작업 공간·저장 상태 saved|failing, changeArchitecture·flush·saveNow) 하나에 모으고, App 이 `src/doc/useWorkspace.ts` 로 처음 한 번 만든다(저장소 읽기, 읽지 못한 값은 알림 + 바로 덮어쓰기, visibilitychange·pagehide 에 바로 저장, 저장 실패 알림은 실패가 시작될 때만). LiveView 는 편집 상태 저장소를 구독해 지금 아키텍처를 넘긴다. 위 줄 이름은 지금 문서의 이름(글자, 단추는 #89). 뒤 이슈(#89 이름·예시, #90 방금 것, #91 파일)는 이 저장소에 open·rename·restore 를 더하고, 다른 것을 열 때 App 의 `opened`(연 문서)를 바꾸며 LiveView 에 key 를 준다. 타이머 타입은 `src/timer.ts` 하나. 테스트는 App 에 메모리 저장소(`src/test/storage.ts`)를 넣어 실제 localStorage 에 쓰지 않는다. 끄는 동안의 저장은 놓은 뒤 한 번(잰 것은 스펙 열린 질문)
  - #89: 이름 메뉴와 예시 열기. 위 줄의 이름 단추와 메뉴는 `src/doc/NameMenu.tsx`(펼침·첫 줄 포커스·Esc 는 메뉴만 닫고 단추로·밖 누르기·닫힐 때 쓰던 이름 반영·열린 동안 Delete/Backspace 는 메뉴의 것, 자리는 `menuPlace.ts`), 예시 묶음은 `src/doc/ExampleRows.tsx`(좁은 화면은 빈 캔버스 없음). 작업 공간 저장소에 `open`(→ 방금 것 칸에 넣었는가)·`rename`. App 이 연 문서·연 횟수·멈춤·빠르기·메뉴 열림을 갖고, 열 때 `LiveView` 에 연 횟수 key 를 줘 다시 세운다(계산 0·고른 것·기록·슬라이더 끝·뜬 정보). 지금 열린 줄은 상태를 두지 않고 `isOpenUntouched`(고친 것이 아니고 저장 형식 글자가 같다, 새로 고친 뒤에도). 이름 칸은 `nameFromField`(앞뒤 빈칸 다듬기, 비면 앞 이름). 줄을 고른 뒤 포커스는 이름 단추. 넓은 화면의 위 줄은 한 줄(`data-wide`, 이름 단추 칸이 먼저 줄어듦), 화면 틀의 열은 `minmax(0, 1fr)`. 알림은 "〈이름〉 열림"만(뒷말은 #90). 탭 순서의 처음이 이름 단추가 됐다
  - #90: 방금 것 남기기와 되살리기. 작업 공간 저장소에 `restore`(→ 방금 것 칸에 넣었는가, 없으면 null). 이름 메뉴의 방금 것 줄은 `src/doc/KeptRows.tsx`(방금 것이 있을 때만 메뉴의 첫 줄이라 메뉴를 열면 포커스가 감, 좁은 화면에도, 긴 이름은 한 줄 말줄임). App 의 여는 길은 `openWith(change)` 하나(메뉴 닫기·포커스는 이름 단추·`opened`·연 횟수·알림), `openDocument(next)`·`restoreKept()` 가 부른다. 알림은 방금 것 칸에 넣었으면 "〈이름〉 열림 · 방금 것은 메뉴에 남았습니다"(되살려 자리를 바꿀 때도). E2E 는 `e2e/kept.spec.ts`
  - #91: 파일로 내보내기와 불러오기. 메뉴의 "파일" 묶음은 `src/doc/FileRows.tsx`(FileRows — 내보내기는 누를 때의 지금 문서를 저장 형식으로, 내려받기는 download prop 기본값 downloadText). 숨긴 파일 입력 FileInput 은 메뉴 밖(위 줄)에 두고 줄이 click, 고른 직후 값을 비움, 되면 App 의 openDocument. 파일 이름 exportFileName(`src/workspace/fileName.ts`), 열지 못한 알림 문장 fileFailureText(otherVersion·읽기 실패는 "bottleneck 파일이 아닙니다"). 열지 못한 알림을 닫으면 포커스는 이름 단추(NoticeLayer onClosed). 내보내기는 알림 없음. 메뉴 닫기는 App 의 closeMenu 하나. E2E 는 `e2e/file.spec.ts`
  - #92: 마무리 확인. 전체 흐름(`e2e/save-flow.spec.ts` — 처음 방문 → 놓기 → 새로 고침 → "API 서버 + DB" → 방금 것 되살리기 → 내보내기 → 빈 캔버스 → 불러오기, 다시 내보내면 같은 글자). SPEC-004 E2E 의 도우미(캔버스·이름 단추·메뉴 줄·알림·내보내기·불러오기)는 `e2e/docPage.ts` 하나로. 저장 형식은 요소·연결 안 필드를 이름 순서로 써서(`serializeArchitecture`, 읽기는 순서를 보지 않음) 같은 값이면 같은 글자 — `isOpenUntouched` 가 한 번 쓴 글자로 견준다. 열지 못한 파일 알림의 검사 문장은 알림 말투·id 없이(`fileFailureText` 의 문제 코드별 짧은 문장, "아키텍처에 문제가 있습니다(연결이 순환을 이룹니다)". 문제 목록 화면의 `problemText` 는 그대로). 요소 30개에서 끄는 동안·메뉴를 여닫는 동안 프레임 16.7ms, 저장은 놓은 뒤 한 번·`setItem` 0.1ms 아래(스펙 기술 메모). 수동 QA 용 요소 30개 파일 `docs/qa/thirty-elements.json`(`architectures.test.ts` 가 `thirtyElements` 와 같은지 본다)
- 배포: Vercel, https://bottleneck-red.vercel.app (2026-12-21). GitHub 과 이어져 main 에 머지하면 다시 올라간다. PR 브랜치의 미리 보기는 끔(`vercel.json` 의 `git.deploymentEnabled` — main 만 true. 2026-12-22, 하루 배포 100번 제한에 걸리고 PR 마다 메일이 와서). 화면 확인은 PR 의 캡처로 한다. 스크린샷을 두는 `assets` 브랜치는 그 브랜치의 `vercel.json`(`git.deploymentEnabled: false`)으로 빌드하지 않는다
- 겉모습: 정함(2026-12-18). 시안 2판의 라 — 흰 블록 안에 종류 그림과 지표, 블록 아래 작은 이름표, 색은 문제에만, 자세한 값은 요소에 올리면 포인터 옆에. 기준은 `docs/design.md`, 시안은 https://claude.ai/artifact/WCvmWFWE6XaXZL59ewNiYv (`docs/sian/look-v2.html`)
- Projects 보드: 12 (https://github.com/users/crowwan/projects/12)
- 앱 뼈대(빈 화면, 린트, Vitest·Playwright, CI)는 #1 에서 세웠다
- 디자인 바탕(#8): 토큰(`src/styles/tokens.css`), 종류 그림 일곱 개, 요소 블록, 상태 배지, 올리면 뜨는 정보(모양만), 디자인 카탈로그 `/dev/catalog`, 대비 테스트. 요소 블록과 연결 선은 #24 부터 앱 화면(캔버스)에 쓰인다

## 스택

- Vite + React + TypeScript, 서버 없음. 캔버스는 React Flow(`@xyflow/react` 13), 계산은 `src/sim` 의 순수 TypeScript (`docs/decisions/001-stack.md`)
  - 아키텍처 데이터가 기준이고 React Flow 는 그리는 쪽이다. `src/canvas/toFlow.ts` 가 아키텍처와 고른 것을 React Flow 의 요소·연결로 바꾸고, React Flow 에는 통제 모드로 넘긴다. 넓은 화면에서는 React Flow 의 바뀜(`onNodesChange` 의 자리·고르기, `onEdgesChange` 의 고르기)을 고치는 처리기(`src/canvas/EditContext.ts` 의 `EditActions`)로 넘기고, App 이 명령(`src/edit`)과 고른 것으로 바꾼다. React Flow 안의 상태(자리·고른 것)를 기준으로 삼지 않고, 받은 바뀜을 React Flow 에 되돌려 적용(applyNodeChanges)하지도 않는다. 좁은 화면은 처리기 없이 보기만
  - 계산은 `src/loop/simLoop.ts`(React 를 모르는 작은 저장소)가 돌린다. 프레임(requestAnimationFrame)과 탭 가림은 넣어 주는 값이라 테스트는 `src/test/frames.ts` 의 손으로 넘기는 프레임을 쓴다(실제 시간·가짜 타이머에 기대지 않는다). 결과는 걸음이 있었던 프레임마다 한 번 알리고, 요소 모양은 `useSyncExternalStore` 로 자기 블록만 받는다. React Flow 의 `nodes` 에는 블록 값을 싣지 않는다(아키텍처가 바뀔 때만 새로)
  - 흐르는 점은 React Flow 연결 선 안의 SVG 무리(`<g aria-hidden>`)에 그리고, React 밖의 작은 고리(`src/dots/dotDriver.ts`)가 프레임마다 원을 더하고 빼고 자리를 적는다. 모양은 무리의 `data-shape`·`data-hot` 과 CSS 토큰. 점의 규칙(수·모양·자리·시계)은 `src/dots/dots.ts` 의 순수 함수 (`docs/decisions/002-flow-dots.md`)
  - React Flow 의 CSS 는 배치만 하는 `@xyflow/react/dist/base.css`(`@layer xyflow`) 하나를 쓰고, 모양은 우리 CSS 가 토큰으로 준다. React Flow 글자표시(attribution)는 그대로 둔다(MIT, 개인 프로젝트)
- Node 24, npm. 개발 서버 7840, 미리 보기 7841, 둘 다 `strictPort` 라 포트가 차 있으면 다른 포트로 넘어가지 않고 실패한다 (3000 은 쓰지 않는다). 워크트리를 여럿 띄울 때만 `BOTTLENECK_DEV_PORT`·`BOTTLENECK_PREVIEW_PORT` 로 바꾼다
- 린트(`eslint.config.js`)가 코드 규칙을 잡는다
  - `any` 금지(`no-explicit-any`), 타입 단언 금지(`consistent-type-assertions` never, `no-non-null-assertion`). `as const` 는 허용
  - `src/sim/`·`src/edit/`·`src/workspace/`·`src/graph/history*.ts`·`src/graph/graphView*.ts`·`src/cluster/clusterView*.ts`·`src/release/notes*.ts`·`src/release/version*.ts`·`src/release/seen*.ts` 안에서는 `react`·`react-dom`·`@xyflow/*` 불러오기(`no-restricted-imports`)와 `window`·`document` 같은 브라우저 전역(`no-restricted-globals`)이 실패한다. 계산 모듈 테스트는 `// @vitest-environment node` 로 DOM 없이 돌린다
- 모양: 순수 CSS + 디자인 토큰(`src/styles/tokens.css`). 부품 CSS·`base.css` 는 토큰만 쓴다(`tokens.test.ts` 가 색·길이 값을 찾으면 실패). 글꼴 Pretendard 는 npm 패키지(`pretendard`)로 빌드에 넣는다
- 테스트: Vitest + Testing Library(`src/**/*.test.{ts,tsx}`), Playwright chromium(`e2e/`, 빌드한 뒤 미리 보기 7841 에서)
  - jsdom 에는 배치가 없어 `src/test/reactFlow.ts` 가 ResizeObserver 와 요소 크기를 흉내 내 React Flow 가 요소·연결을 그리게 한다. 밀기·확대·전체 보기·끌기·선 모양처럼 실제 배치가 필요한 것은 `e2e/canvas.spec.ts`, 화면 틀의 폭·옮기기·고르기·잇기는 `e2e/edit.spec.ts`, 놓기 줄은 `e2e/palette.spec.ts`, 설정 패널·지우기는 `e2e/panel.spec.ts`, 클러스터 칸은 `e2e/cluster.spec.ts`, 부하 테스트를 끝까지 두 번 돌려 견주는 흐름은 `e2e/load-flow.spec.ts`, ＋ 는 `e2e/plus.spec.ts`, 되돌리기(끌기 한 번·손동작 중의 ⌘Z·슬라이더를 밖에서 놓기)는 `e2e/undo.spec.ts`, 놓고 잇기를 한 번에 지나가는 흐름은 `e2e/flow.spec.ts`, 키보드만으로 쓰기·포커스 링은 `e2e/keyboard.spec.ts`, 저절로 저장·새로 고침·저장 실패·읽지 못한 값의 알림은 `e2e/autosave.spec.ts`(실제 localStorage, 테스트마다 빈 저장소), 이름 메뉴(자리·말줄임·위 줄 한 줄·키보드)와 예시 열기는 `e2e/doc-menu.spec.ts`, 방금 것은 `e2e/kept.spec.ts`, 파일 내보내기·불러오기(download·filechooser)는 `e2e/file.spec.ts`, 저장과 예시를 한 번에 지나가는 흐름은 `e2e/save-flow.spec.ts`(SPEC-004 E2E 의 도우미는 `e2e/docPage.ts`), 조작 줄의 모양·길이(배치·키보드·새로 고침)는 `e2e/load-test.spec.ts`, 그래프 띠의 배치(폭·접힘·지금 선·축 밀림·폭 390·포인터 선과 고른 요소의 이름표·터치, 예시 넷이 처음 화면에 드는지)는 `e2e/graph.spec.ts`, 부하 테스트를 한 번에 지나가는 흐름은 `e2e/load-flow.spec.ts`, 클러스터 칸의 배치(오른쪽·아래·폭 390)는 `e2e/cluster.spec.ts`, 포커스 링을 그림으로 보는 도우미는 `e2e/focusRing.ts`. 끝난 뒤의 단추·알림·다른 것 열기는 `src/AppLoad.test.tsx`, 고른 요소에 따른 그래프의 선·범례와 포인터 값은 `src/AppGraph.test.tsx`, 어느 컴퓨트의 클러스터 칸이 붙는지는 `src/AppCluster.test.tsx`

## 실행

```bash
npm install
npx playwright install --only-shell chromium   # 처음 한 번, E2E 용 브라우저

npm run dev        # 개발 서버 http://localhost:7840 (디자인 카탈로그 http://localhost:7840/dev/catalog)
npm run lint       # ESLint
npm run typecheck  # tsc -b
npm test           # Vitest (단위·컴포넌트)
npm run build      # tsc -b && vite build → dist/
npm run preview    # 빌드 결과 http://localhost:7841
npm run test:e2e   # Playwright: 빌드 → 미리 보기 7841 을 띄워 확인
```

디자인 카탈로그(`/dev/catalog`)는 개발 서버에서만 열린다. `src/main.tsx` 가 `import.meta.env.DEV` 일 때만 `src/dev/Catalog` 를 동적으로 불러와, 빌드 결과(`dist`)에는 카탈로그 코드가 없다(E2E 가 미리 보기에서 `/dev/catalog` 가 첫 화면인지 확인한다). 부품을 더하거나 상태가 늘면 카탈로그에도 넣는다.

CI(`.github/workflows/ci.yml`)는 PR 에서 린트 → 타입 검사 → 테스트 → 빌드 → E2E 를 같은 명령으로 돌린다. Actions 시간(비공개 레포 월 2,000분, 한 번 10분쯤)을 아끼려고 draft PR 과 main 푸시에는 돌지 않는다(2026-12-22): PR 은 로컬 전체 검사를 통과시킨 뒤 draft 로 열고, 리뷰가 끝나 main 을 합친 상태에서 ready 로 바꿀 때 한 번 돈다. 그래서 main 에 뒤처진 PR 은 합친 뒤에 머지한다(합친 상태의 검사가 main 의 검사다). 손으로 돌리려면 Actions 탭의 Run workflow.

## 폴더 구조

```
src/
  main.tsx        진입점 (#root 에 App 을, 개발 모드의 /dev/catalog 에서는 카탈로그를 그린다)
  App.tsx         첫 화면: 위 줄(이름 단추·요약), [놓기 줄 · 캔버스(또는 문제 목록)와 그 아래 그래프 띠(접힘은 App 의 상태) · 설정 패널], 아래 조작 줄. LiveView 가 편집 상태 저장소(고친 아키텍처는 고리에 먼저 넘긴다)·고른 것을 갖는다. App 이 멈춤·빠르기·이름 메뉴 열림·연 문서와 연 횟수(LiveView 의 key — 다른 것을 열면 다시 세운다)를 갖는다. 캔버스의 손동작을 명령으로 바꾸는 EditActions 를 만든다. 앱 단축키(Esc·Delete·Backspace·되돌리기·다시 하기)를 받는다. 문서 쪽(작업 공간 저장소, useWorkspace)·알림 저장소·연 문서를 LiveView 바깥에서 갖는다. 처음 문서·프레임·탭 가림·화면 폭·알림 저장소·브라우저 저장소·저장 타이머·페이지 닫힘을 받는 자리가 있다(처음 문서를 넘기면 저장소를 읽지 않는다. 기본은 저장된 문서 또는 "큐로 나눈 비동기 작업"·브라우저 것)
  base.css        기본 스타일 (토큰만 쓴다)
  timer.ts        넣어 받는 타이머의 타입(Timer)과 브라우저 값(BROWSER_TIMER). 알림의 4초·저장의 0.5초가 같이 쓴다. 테스트는 src/test/frames.ts 의 manualTimer
  layout/
    wideScreen.ts 화면 폭의 경계 둘(matchMedia, useScreenWidth): 넓은 화면 wide(760 이상), 그래프의 이름표가 선 옆에 넉넉히 드는 roomy(1024 이상). 경계는 CSS 변수를 미디어 쿼리에 쓸 수 없어 여기에만. 테스트는 src/test/frames.ts 의 manualScreenWidth
  styles/
    tokens.css    디자인 토큰. 색·글꼴·간격·크기 값은 여기에만 (역할은 docs/design.md)
    tokens.test.ts  대비(글자 4.5:1, 테두리·게이지·선·링 3:1), 다른 CSS 에 값이 없는지, design.md 토큰이 다 있는지
    lengthOf.ts   길이 토큰(px)을 계산된 스타일에서 읽기. 자리를 JS 가 구하는 곳(놓기·뜬 정보·잇는 중의 이유·＋ 의 종류 판)이 같이 쓴다
  loop/           계산 고리. 계산(src/sim)을 프레임마다 돌리고 결과를 알린다
    simLoop.ts    고리: 고정 걸음·남는 시간 넘기기·걸음 상한(12)·탭 가림·빠르기·멈춤·처음부터·아키텍처 바꾸기·부하 테스트의 끝(시험 길이에서 멈춤, 끝남, 길이·모양이 바뀌면 처음부터), 지금 결과를 낸 아키텍처(getSteppedArchitecture). 프레임·탭 가림은 넣어 준다
    useSimLoop.ts React 연결(브라우저 프레임·탭 가림, 고리 만들기, 결과에서 고른 값 구독 useSimValue)
    Elapsed       지난 시간(분:초, role="timer")
  display/        계산 결과 → 화면용 값. React 를 모르는 순수 함수
    blocks.ts     결과 → 요소마다 블록 값(게이지·큰 숫자·보조 숫자·상태·배지 글자). "밀림"·"밀려 있음"·"먼저 무너짐" 의 기준이 여기
    format.ts     숫자 표기(개수·사용률·시간·지난 시간·오류율). 블록 안 폭에 들어가게 짧게
    tips.ts       결과 → 요소 하나의 올리면 뜨는 정보(이름·한 줄 설정·종류별 값 목록·원인). 상태·배지는 블록 값을 붙인다(withBlockState)
    tipFormat.ts  올리면 뜨는 정보의 숫자 표기(블록보다 덜 줄임: 1만 넘어도 쉼표, 100 아래 소수 한 자리, 사용률은 %만)
  tip/            올리면 뜨는 정보의 자리와 떠 있는 상태
    placeTip.ts   자리 계산(포인터·블록 옆 + 간격, 넘치는 축만 뒤집기, 끝 여백). 순수 함수
    tipController.ts  떠 있는 것 하나(포인터·터치·포커스, Esc 기억, 다른 곳 누르기, 캔버스가 밀리거나 확대되면 무엇으로 떴든 닫기). React 를 모르는 작은 저장소
    tipStore.ts   떠 있는 요소 하나의 내용. 값이 그대로면 같은 객체
    TipContext    요소 모양에 트리거 처리기와 aria-describedby 를 건네는 문맥(useTipTrigger)
    TipLayer      화면 좌표에 ElementTip 을 그리는 층(Esc·다른 곳 누르기, transform 으로 자리만 옮김)
  summary/        위 줄 요약
    summarize.ts  결과 → 응답 시간·오류율(보내는 양으로 무게를 둔 평균, 이어지지 않은 발생원은 뺀다)·먼저 무너진 곳 이름. 순수 함수
    Summary       요약(값마다 useSimValue). 알림 영역은 먼저 무너진 곳 하나. SummaryView 는 모양만(카탈로그)
  controls/       아래 조작 줄
    traffic.ts    발생원 목록, 슬라이더 끝(처음 값 × 4), 화살표 키 한 번에 10(arrowStep), 끌어 넣은 값은 10 단위(draggedTraffic), 숫자 칸에 받는 값(0 이상의 정수)
    TrafficControl  발생원 하나의 슬라이더(눈금 1, 화살표 10, 끌기 10 단위, 길·손잡이를 직접 그려 포커스 링은 손잡이에만) + 숫자 칸(Enter·떠날 때 반영, 늘어난 끝은 줄지 않음). 숫자 칸은 onChange(한 단계), 슬라이더는 onSlide·onSettle(놓거나 떠날 때 한 단계). 모양 고르는 칸(onShapeChange, 한 단계)
    TimeControls  시험 길이, 멈춤/이어 가기/끝 값으로 이어 가기(이름이 바뀜), 처음부터, 빠르기 라디오 묶음
    loadTest.ts   부하 테스트의 고르는 목록(모양·시험 길이), 모양의 작은 그림의 점(shapeRatioAt 에서), 끝난 알림 문장. 순수 함수
    Slider        트래픽과 설정 패널이 같이 쓰는 슬라이더(길·손잡이를 직접 그려 포커스 링은 손잡이에만)
    useDraft.ts   숫자·글자 칸의 초안 규칙(Enter·떠날 때 반영, 받지 않으면 Enter 는 알림·떠나면 앞 값, Esc 버림)과 칸이 받는 값의 타입 FieldText. 트래픽 숫자 칸과 설정 패널이 같이 쓴다
    typingTarget.ts  키가 칸의 것인가: isTypingTarget(글자·숫자 칸·고르는 칸, Delete·Backspace), isTextField(글자·숫자 칸, ⌘Z), takesSpace(Space 로 눌리는 단추·칸), takesArrows(Tab 으로 가는 것이면 화살표는 그것의 것)
    shortcuts.ts     단축키 표 하나(SPEC-009): shortcutOf(지금 이 키가 무슨 일인가), shortcutGroups(단축키 목록에 보일 묶음)
    speeds.ts        고를 수 있는 빠르기와 한 칸 바꾸기(stepSpeed)
    historyKeys.ts  되돌리기·다시 하기 단축키 판정(historyKeyOf)과 포인터를 누른 손동작 중인지(watchPointerHeld, 창의 캡처 단계)
    ShortcutList    단축키 목록(묶음 → 줄 → 이름·키, 모양만. 값은 shortcuts.ts 의 shortcutGroups)
    ShortcutsDialog "단축키" 창(SPEC-009): release/TitledDialog + useModalDialog 에 ShortcutList 를 담는다
  dots/           흐르는 점
    dots.ts       점의 수(√양÷6, 상한 12)·모양(fill/ring, hot)·자리(화살촉 앞 stop 까지)·시계(걸음 알림 뒤 0.1초). 순수 함수
    dotDriver.ts  점을 그리는 고리: 연결 선마다 SVG 무리에 원을 프레임마다 고친다. 프레임·동작 줄이기는 넣어 준다
    dotTokens.ts  --dot-travel·--dot-stop 읽기(빌드가 줄여 쓴 .9s 도)
    useDotDriver  React 연결(브라우저 프레임·prefers-reduced-motion·토큰), DotContext
    ConnectionDots  연결 선 안의 점 무리(aria-hidden), 카탈로그 견본 DotSample
  element/        요소 부품. 화면용 값만 받는다. src/sim 에서는 종류 이름(KINDS, Kind)만 가져온다
    kinds.ts      종류·상태·연결 방식의 화면 이름 (종류 목록은 src/sim/architecture.ts 가 기준)
    KindIcon      종류 그림 (장식, aria-hidden)
    ElementBlock  요소 블록 (그림 + 게이지 + 숫자 둘 + 이름표 + 상태 배지)
    StatusBadge   상태 배지
    ElementTip    올리면 뜨는 정보 (모양만, role="tooltip". 자리는 src/tip 이 정한다)
    ConnectPoints 붙는 자리(네 면의 점), PlusButton ＋, ConnectReason 이을 수 없는 이유 (모양만, SPEC-003)
  canvas/         캔버스. React Flow 와 우리 부품을 잇는 곳
    toFlow.ts     아키텍처 + 보기(고칠 수 있는지·고른 것) → React Flow 요소·연결(자리, 마주 보는 면, 방식, 연결 이름, 옮기기·고르기 켬, selected). 블록 값은 싣지 않는다. sameLayout: 그리는 모양이 같은가(트래픽·설정값은 보지 않는다)
    useFlow.ts    toFlow 를 그리는 모양·고른 것·고칠 수 있는지가 바뀔 때만 다시 부르는 훅(트래픽만 바뀌면 같은 nodes·edges)
    selection.ts  고른 것(요소 여럿 또는 연결 하나)과 더하고 빼는 순수 함수, onlyElementId
    SelectBox     고르는 네모(SPEC-009): 걸친 요소 구하기, Esc 로 그만두기
    inPlusMenu.ts ＋ 와 판 안에서 일어난 일인가
    EditContext   고치는 처리기(EditActions: select·toggleElement·addElements·moveTo·moveBy(id 여럿)·settle·connect·connectableKinds·addConnected)와 그것을 요소 모양에 건네는 문맥, 고른 요소들(SelectedIdsContext). 좁은 화면은 null
    blockStore.ts 고리의 결과를 요소 id 마다 블록 값으로. 값이 그대로면 같은 객체를 돌려줘 다시 그리지 않는다. 아키텍처에 없는 id 는 null(사라진 요소의 모양이 한 번 더 그려져도 깨지지 않게)
    BlockContext  블록 저장소를 요소 모양에 건네는 문맥, useBlock(id)
    Canvas        React Flow 설정(넓은 화면은 옮기기 20px 격자·고르기·잇기 켬, 지우기 끔, 확대 끝), 바뀜 → EditActions, 끄는 동안 뜬 정보 막기, 처음 자리 놓기(좁은 화면은 크기가 바뀌면 다시), 바닥 격자, 전체 보기 단추, 요소가 없으면 빈 캔버스 안내. 놓기 줄이 놓을 자리를 묻는 ref(PlacementHandle)
    viewport.ts   확대의 끝(0.25~2), 전체 보기(여백 48, 1배까지), 처음 자리(좁으면 읽히는 배율 0.88 에서 왼쪽 끝부터), 새 요소 따라가기(revealViewport)
    ElementNode   React Flow 의 요소 모양(블록 값이 null 이면 아무것도 그리지 않음): 요소 블록(고름 표시·잇는 중 흐림) + 붙는 자리(connect-point)·받는 곳(connect-target)·선 닿는 곳(edge-anchor), 블록을 감싸는 position: relative 상자. 넓은 화면에서 Enter·Space 로 고르기, 고른 블록의 화살표 키로 옮기기, 블록을 떠나면 묶음 닫기
    ConnectionEdge  연결 선(곧은 선, 호출 실선·넣기/꺼내기 점선)과 화살촉. 카탈로그 견본도 ConnectionLine 으로 그린다. 고른 선·잇는 중의 선(ConnectingLine)
    placement.ts  놓을 자리(CanvasPlacement: 보이는 곳의 가운데·포인터 자리 → 블록 왼쪽 위, 캔버스 밖이면 null). 순수 함수와 타입, 지운 뒤 포커스(focus), 새 요소에 포커스(focusElement), 새 요소 따라가기(reveal)
    useConnecting.ts  끌어 잇기의 React Flow 처리기(onConnectStart·End·onConnect·isValidConnection)와 잇는 중 상태
    ConnectContext    잇는 중(끈 블록·이을 수 없는 블록과 이유)을 요소 모양에 건네는 문맥
    ConnectingOverlay 잇는 중 이을 수 없는 블록 위의 이유 한 줄(포인터 옆, 캔버스 끝을 넘는 축만 뒤집기 — placeTip)과 Esc 그만두기
    PlusMenu      고른 블록의 ＋ 와 종류 판(펼침·첫 종류 포커스·Esc 는 판만 닫고 ＋ 로·밖 누르기 닫기, 캔버스 끝에서 뒤집기). nodrag nopan
    pickerFlip.ts ＋ 의 종류 판이 캔버스 끝을 넘는 축(가로는 ＋ 오른쪽 끝에, 세로는 ＋ 위로). 순수 함수
    focusRequest.ts  키보드로 만든 새 요소(＋ 판·숫자 키·복제)의 블록에 포커스를 넘기는 길(React Flow 가 재기 전 숨김이라 그려질 때마다 시도)
    CanvasEmpty   빈 캔버스 안내 한 줄(좁은 화면은 놓기 줄을 말하지 않는 문장)
    problemText.ts  검사 문제 코드 → 한글 문장, 끌어 잇기의 이을 수 없는 이유 문장(connectReasonText), 숫자 키로 이어 놓을 수 없는 이유(placeAfterReasonText)
    ProblemList   검사를 통과 못 했을 때 캔버스 대신 보이는 문제 목록
  palette/        놓기 줄(Palette: 종류 일곱 + 되돌리기·다시 하기), 종류 단추(KindButton, ＋의 종류 판과 같이 씀), 종류 판(KindPicker), 끄는 동안의 요소(DragGhost). 값과 처리기만 받는다
    paletteDrag.ts  놓기 줄에서 끄는 동작의 상태(문턱 6px, 끄는 동안의 요소 자리, 끌기 뒤 click 삼키기). React 를 모르는 작은 저장소
    usePaletteDrop  누르기 → 가운데에, 끌어다 놓기 → 놓은 자리에 place 를 부르는 훅(포인터 이벤트, 창 리스너, Esc)
    DragLayer     끄는 동안의 요소를 화면 좌표에 그리는 층
  panel/          설정 패널의 틀과 머리(SettingsPanel — 지우기 처리기를 받을 때만 "지우기", ElementHead — 이름 칸, ConnectionHead)와 줄(fields.tsx: 숫자 칸·슬라이더 + 숫자 칸·고르는 칸·레이블이 보이지 않는 고르는 칸 SelectBox(조작 줄)·켬/끔·설명·지금 몫). 칸의 초안 글자·알림 문장·반영 시점은 받는 쪽이 정한다
    SelectedPanel 아키텍처와 고른 것 → 설정 패널. 요소는 ElementPanel, 연결은 ConnectionPanel, 둘 다 지우기
    ElementPanel  요소 패널: 이름 칸·제품·종류마다의 줄(숫자 칸·슬라이더·켬/끔·설명). 슬라이더 끝은 연 때 값의 4배
    elementLines.ts  요소 → 줄 목록(값 이름·레이블·단위·슬라이더, change → 종류와 설정값 통째로. "노드"는 줄들을 담은 묶음 항목), 제품 목록. 순수 함수
    ConnectionPanel  연결 패널: "앞 → 뒤"·방식, 방식마다의 줄과 지금 몫
    connectionLines.ts  연결 → 줄 목록(비율·타임아웃·재시도, 설명, 지금 몫). 순수 함수
    NumberLineField  숫자 줄 하나(숫자 칸·슬라이더, 받은 값 → 명령). 요소·연결 패널이 같이 쓴다
    SelectLineField  고르는 줄 하나(방식·한 번에 늘리기, 받지 않으면 칸 아래 알림), useGroupFolds.ts 펼친 묶음(App 이 가짐)
    units.ts      화면 단위 ↔ 아키텍처 값(ms↔초, %↔0~1), 칸 글자 검사와 받지 않는 값의 문장(범위 rangeText, 명령의 이유 rejectText)
    panelActions.ts  패널·트래픽 → 명령(edit 한 단계·slide 묶음·settle)
  cluster/        클러스터 칸(SPEC-006): 그림(Cluster — 그릴 값 clusterData.ts 만 받는다), 결과 → 그릴 값·어느 컴퓨트인지·걸린 까닭·요약 문장(clusterView.ts — 순수, React·브라우저 전역 금지), 도는 계산에 잇기(LiveCluster)
  graph/          부하 테스트의 그래프 부품(SPEC-005). 그릴 값과 처리기만 받는다
    graphData.ts  그릴 값의 타입(GraphData·GraphMarkerData·GraphPoint·GraphSpan·LegendItem·BehindTime)
    behindText.ts 못 따라간 동안의 길이 글자(순수 함수, SPEC-008)
    geometry.ts   (시각, 값) → 그림 좌표, 못 따라간 동안의 면, 이름표·눈금·노드 글자의 자리. 순수 함수
    Graph         시간 그래프(선은 data 가 바뀔 때만, 지금 선·포인터 선은 transform 만). 폭은 재지 않고 CSS 가 늘린다
    GraphStrip    그래프 띠(접는 단추·범례·그래프 자리). 옆으로 넘치는 것을 자른다
    ShapeSelect   모양 고르는 칸(작은 그림 + SelectBox)
    history.ts    그래프의 기록(초마다 한 점, 요소마다 노드가 뜬 시각, 고리 구독). React·브라우저 전역 금지(린트)
    graphView.ts  기록·아키텍처·결과 → 그릴 값(축·올 모양·눈금·고른 요소의 선·지금 선과 포인터 선의 이름표·범례). React·브라우저 전역 금지(린트)
    LiveGraph     고리·기록·고른 요소를 Graph 에 잇고 포인터의 자리를 갖는다(앱이 쓰는 것). 접히면 없다
    LiveStrip     도는 계산에 이은 그래프 띠: 범례·못 따라간 동안의 길이(기록이 바뀔 때마다)와 LiveGraph, 클러스터 칸(children, 없으면 null)
  doc/            저장과 예시 부품(SPEC-004). 값과 처리기만 받는다
    DocNameButton 위 줄의 이름 단추(이름 + ▾, aria-expanded, 감싸는 칸의 폭에서 말줄임, 누르는 곳은 위아래 44)
    NameMenu      앱의 이름 단추 + 이름 메뉴(펼침·첫 줄 포커스·Esc·밖 누르기·닫힐 때 쓰던 이름 반영·열린 동안 Delete/Backspace 막기·이름 칸 초안). 줄은 받는다. menuPlace.ts: 메뉴가 화면 오른쪽 끝을 넘을 때 옮길 거리, 순수 함수
    ExampleRows   메뉴의 "예시" 묶음(예시 셋 + 빈 캔버스, 지금 열린 줄 표시). 열린 동안만 지금 문서를 구독
    KeptRows      메뉴의 방금 것 줄(방금 것이 있을 때만, 메뉴의 첫 줄). 열린 동안만 작업 공간을 구독
    FileRows      메뉴의 "파일" 묶음(내보내기·불러오기)과 메뉴 밖의 숨긴 파일 입력 FileInput(고른 파일을 읽어 열거나 열지 못한 알림)
    download.ts   글자를 파일로 내려받기(Blob + a[download])
    fileFailureText.ts  열지 못한 파일의 알림 문장(판·모양 실패, 검사에 걸린 첫 문제의 알림용 짧은 문장)
    DocMenu       이름 메뉴(이름 칸·저장 상태 한 줄·받은 줄)와 줄 부품 MenuGroup·ExampleRow·KeptRow·FileRow
    ArchitectureThumb  예시 작은 그림(장식). thumbnail.ts: 요소 자리를 같은 배율로 줄인 네모·선, 순수 함수
    useWorkspace.ts  화면의 문서 쪽: 작업 공간 저장소를 처음 한 번 만드는 훅(처음 문서 또는 저장소 읽기, 읽지 못한 값의 알림·덮어쓰기, 탭 가림·pagehide 에 바로 저장, 저장 실패 알림). 브라우저 저장소(browserStorage, 꺼내기가 던지면 null)·페이지 닫힘(PageHide)
  release/        새로운 기능 보기(SPEC-007)
    notes.ts      버전마다의 글 묶음(ReleaseNote, RELEASE_NOTES). 글은 여기에만. React·브라우저 전역 금지(린트)
    version.ts    빌드 때 넣은 앱 버전, 앞 두 자리와 보이는 글자. React·브라우저 전역 금지(린트)
    versionOrder.ts 버전 글자("0.2")의 앞뒤를 숫자로: compareVersions(알 수 없는 모양이면 NaN)·isVersion
    seen.ts       본 버전(키 bottleneck.seenVersion) 읽고 쓰기(던지지 않음)와 알릴 것인가의 판단 seenOnOpen. React·브라우저 전역 금지(린트)
    VersionButton 위 줄의 버전 단추(모양), TitledDialog 제목과 몸을 받는 창의 틀(SPEC-009 도 같이 씀), ReleaseNoteView 글 묶음 하나 그리기
    WhatsNewDialog "새로운 기능" 창(글 묶음들 + 연 순간의 본 버전), useModalDialog.ts 창을 showModal 로 열고 ×·바깥·Esc 로 닫기
    useNewVersion.ts 새 버전 알림과 본 버전을 App 에 잇는 훅(판단은 seen.ts)
  notice/         알림 한 줄
    NoticeLine    모양(role="status" 영역은 늘 있고 글자만 바뀐다, 단추 하나(action)와 닫기는 영역 밖, 면은 포인터를 막지 않는다)
    noticeStore.ts  알림 하나의 저장소(4초·남는 알림·단추 달린 알림 showWithAction·바꿔 끼우기, 타이머는 넣어 받는다). React 를 모르는 작은 저장소
    NoticeLayer   저장소의 알림을 캔버스 안에 그리는 층
  edit/           고치는 명령과 되돌리기 기록. React·React Flow·브라우저를 모르는 순수 TypeScript (린트로 막음)
    editor.ts     입구(맨 위에 쓰는 법): 편집 상태 Editor(기록 + id 세는 값), edit(한 단계, 열린 묶음을 먼저 닫음)·editInBatch(끄는 동안)·endBatch·undo·redo·canUndo·canRedo, 50 단계
    commands.ts   명령의 타입(EditCommand)과 적용(applyCommand → 새 아키텍처·생긴 id | 이유 코드), 여럿을 같이 옮기기·지우기·복제(moveElements·removeElements·duplicate), 확장 방식 바꾸기(setScaleMethod), ＋ 판의 종류(connectableKinds), 끌어 잇기에서 이을 수 없는 요소와 이유(connectBlockers), 놓으면 붙을 이름(newElementName)
    ids.ts        새 id 받기(e<n>·c<n>, 한 번 쓴 id 는 다시 쓰지 않는다)
    footprint.ts  블록이 차지하는 자리(블록 크기 값 + 이름표 + 둘레 틈)와 겹침 판정(overlaps). 놓기·＋ 가 비킬 때 쓴다
    values.ts     설정값 하나의 검사와 받는 범위(숫자 칸 알림)
    moves.ts      옮기기 손동작: moveTo(끌기, 묶음을 열고 옮김)·moveBy(화살표 키), id 여럿(첫 id 가 격자의 기준), 화살표 한 칸(nudgeOf). 묶음은 손동작이 끝날 때 endBatch
    editorStore.ts  화면이 편집 상태를 받는 작은 저장소: update(편집 상태 → 편집 상태), 아키텍처가 바뀌면 onPresent(계산 고리)를 구독자보다 먼저 부른다
  workspace/      문서와 저장 규칙(SPEC-004). React·브라우저를 모르는 순수 TypeScript (린트로 막음). 저장소·타이머는 넣어 받는다
    document.ts   문서 { name, architecture, modified }와 만드는 함수(예시·빈 캔버스·파일), 저장 형식 글자 읽기 + 검사(readSavedText), 지금 열린 손대지 않은 그 문서인가(isOpenUntouched), 이름 칸이 받는 이름(nameFromField)
    workspace.ts  작업 공간 { current, kept }와 전이: changeCurrent(같은 값이면 그대로)·openDocument·restoreKept(방금 것 칸에 넣었는가)
    storage.ts    브라우저 저장소(KeyValueStorage) 읽고 쓰기: 키 bottleneck.current·bottleneck.kept, 값 { modified, file }. loadWorkspace(없거나 읽지 못하면 기준 예시, unreadable)·saveWorkspace(실패 값), 던지지 않음. hasSavedDocument(지금 문서의 키에 값이 있는가, 읽을 수 있는지는 묻지 않음)·getItemSafely
    deferredSaver.ts  미루는 저장기: schedule(0.5초 조용하면 저장)·flush(바로), 마지막으로 저장된 값과 같으면 쓰지 않음, 결과 onResult
    workspaceStore.ts  화면의 문서 쪽 저장소: 작업 공간·저장 상태(saved|failing), changeArchitecture·rename·open(방금 것 칸에 넣었는가)·restore(방금 것 되살리기, 없으면 null)·flush·saveNow, 실패가 시작될 때만 onSaveFailed
    fileName.ts   내보낼 파일 이름(〈이름〉.json, 못 쓰는 글자는 -, 비면 bottleneck.json)
  dev/Catalog     디자인 카탈로그 (개발 모드에서만). LoadSections(SPEC-005 견본)·ClusterSections(SPEC-006 견본)·ReleaseSections(SPEC-007 견본)·ScaleSections(SPEC-008 견본)·QuickSections(SPEC-009 견본)·DialogSample(창 견본의 틀)·graphSamples.ts(두 견본이 같이 쓰는 그래프 값)·Section(묶음)
  sim/            계산 모듈. 순수 TypeScript, React·브라우저 API 를 모른다 (ADR 001, 린트로 막음)
    architecture.ts  값의 타입(아키텍처·요소·연결, 종류마다 설정값), 종류 목록, 모양·시험 길이 목록, 연결 방식 구하기, 연결 기본값
    shape.ts         부하 테스트의 모양 값(진행 → 꼭대기에 대한 비율)과 그 시각의 양. 걸음과 화면이 같이 쓴다
    products.ts      제품 표(값마다 출처), 제품으로 요소 만들기
    methods.ts       확장 방식(파드·노드)의 기본값 표와 값마다의 출처(SPEC-008)
    format.ts        저장 형식(판 번호 4 JSON — 이름 name·시험 길이 duration·발생원의 shape·컴퓨트의 nodes·확장 방식과 그 값, 판 1·2·3 은 읽어서 옮김) 내보내기·읽기. 쓸 때 요소·연결 안 필드는 이름 순서(같은 값이면 같은 글자). 읽기는 단언 없이 모양을 확인하고 실패를 값(종류 코드)으로 돌려준다
    examples.ts      예시 다섯(EXAMPLES·exampleById)과 빈 캔버스. 처음 트래픽은 examples-run.test.ts 가 고정
    validate.ts      검사: 아키텍처 → 문제 목록(코드·요소/연결·id·값 이름). 글자는 화면이 붙인다
    baseline.ts      기준 예시(SPEC-001) — 요소 여덟 개·연결 일곱 개·자리. 뒤 이슈의 테스트와 SPEC-002 첫 화면이 쓴다
    step.ts          한 걸음: 처음 상태 만들기·한 걸음(아키텍처, 상태) → 상태·결과 꺼내기 셋과, 고리가 쓰는 지운 요소의 상태 빼기(withoutRemoved)만 밖에 낸다. 걸음 0.05초 상수, 상태는 새 값으로 돌려준다. 큐 맞추기·발생원 결과도 여기
    rules.ts         종류 규칙: 자기 일 시간, 처리 한도(없음은 null), 나가는 연결마다 몫, 대기열·거절
    topology.ts      연결 방향 순서와 들어오고 나가는 연결·방식. 아키텍처 객체마다 한 번만 구한다
    calls.ts         호출의 규칙: 호출에 걸리는 시간(타임아웃에서 자름), 재시도 배수와 끝내 실패하는 비율, 실패 비율 합치기
    autoscale.ts     자동 확장: 노드가 있는 컴퓨트(EKS)의 파드·노드를 걸음마다 맞추는 차례(설정 맞추기 → 파드 수 확인 → 놓기 → 노드 늘리기 → 노드 줄이기). 파드 수 확인은 원하는 수 → 한 번에 늘리기 → 줄이기 창(checkPods), 0개면 깨우는 주기로. 노드는 부르기까지의 간격마다 부른다. 걸음 수로 센다(배수가 아니면 올림)
    cluster.ts       파드·노드의 상태, 처음 상태, 놓기·노드 늘리기·줄이기, 화면이 읽을 ClusterResult. 부르는 차례는 autoscale.ts
    status.ts        문제 신호와 상태: 괜찮음·아슬아슬·무너짐, 기대는 요소로 원인·따라 무너짐(따라간 원인 id), 먼저 무너진 곳
    testing.ts       계산 테스트가 같이 쓰는 도우미(작은 아키텍처 만들기·돌리기)
  test/           Vitest 준비(setup.ts, jsdom 의 React Flow 준비 reactFlow.ts), 대비 계산·토큰 읽기 도우미, 손으로 넘기는 프레임·탭 가림·동작 줄이기·화면 폭(frames.ts), setup.ts 가 tokens.css 를 jsdom 에 넣는다, 테스트용 아키텍처(architectures.ts — 기준 예시의 초당 양 바꾸기, 요소 30개), 손으로 넘기는 타이머·페이지 닫힘(frames.ts 의 manualTimer·manualPageHide), 메모리 저장소·쓰기가 던지는 저장소(storage.ts), v0.1.0 이 쓴 저장 형식 판 1 글자(savedV1.ts), SPEC-005 가 쓴 저장 형식 판 2 글자(savedV2.ts), SPEC-006 이 쓴 판 3 글자(savedV3.ts), 판 2 가 쓴 예시의 그때 모습(examplesInV2.ts — 넷째만 DB 가 RDS 보통)
e2e/              Playwright 테스트(docPage.ts: SPEC-004 E2E 가 같이 쓰는 도우미)
docs/             PRD, 스펙, 결정(ADR), 디자인, QA 체크리스트(qa/: 수동 QA 에 쓰는 파일), 아이디어
dev/              작업 계획 문서
```
