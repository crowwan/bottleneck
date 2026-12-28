// 캔버스: 단추 줄, 빈 캔버스의 안내, 문제 목록 화면, 연결의 읽히는 이름, React Flow 가 보조 기술에 주는 설명, 카드의 구역
import { wordsOf } from '../language'

const ko = {
  fitView: '전체 보기',
  addNext: '이어 놓기', // 고른 블록의 ＋
  empty: '오른쪽 줄에서 요소를 끌어다 놓으세요',
  emptyViewOnly: '요소가 없습니다. 넓은 화면에서 놓을 수 있습니다',
  // 조사가 이름의 받침에 따라 바뀌지 않게 "에서 … 까지"
  connection: (mode: string, from: string, to: string) => `${mode}: ${from}에서 ${to}까지`,
  problemsTitle: '기준 예시를 그릴 수 없다',
  problemsNote: (count: number) => `검사에서 문제가 ${count}개 나왔다. 기준 예시(src/sim/baseline.ts)를 고쳐야 한다.`,
  // React Flow 의 AriaLabelConfig 그대로 넘긴다. 언어마다 같은 객체라 그릴 때마다 다시 넘어가지 않는다
  viewOnlyAria: {
    'node.a11yDescription.default': '보기만 하는 캔버스다. 요소를 옮기거나 고르거나 지울 수 없다',
    'node.a11yDescription.keyboardDisabled': '보기만 하는 캔버스다. 요소를 옮기거나 고르거나 지울 수 없다',
    'edge.a11yDescription.default': '보기만 하는 캔버스다. 연결을 고르거나 지울 수 없다',
  },
  editAria: {
    'node.a11yDescription.default': 'Enter 로 요소를 고르고 Shift + Enter 로 더하고 뺀다. 고른 요소는 화살표 키로 20px 씩 옮긴다',
    'node.a11yDescription.keyboardDisabled': 'Enter 로 요소를 고르고 Shift + Enter 로 더하고 뺀다. 고른 요소는 화살표 키로 20px 씩 옮긴다',
    'edge.a11yDescription.default': '연결 선을 누르면 고른다',
  },
  cardNow: '지금',
  cardSettings: '설정',
}

const en = {
  fitView: 'Zoom to fit',
  addNext: 'Add next element',
  empty: 'Drag an element from the panel on the right',
  emptyViewOnly: 'No elements yet. Add them on a wider screen',
  connection: (mode, from, to) => `${mode}: ${from} to ${to}`,
  problemsTitle: 'The baseline example cannot be drawn',
  problemsNote: (count) => `Validation found ${count} ${count === 1 ? 'problem' : 'problems'}. Fix the baseline example (src/sim/baseline.ts).`,
  viewOnlyAria: {
    'node.a11yDescription.default': 'View-only canvas. Elements cannot be moved, selected, or deleted',
    'node.a11yDescription.keyboardDisabled': 'View-only canvas. Elements cannot be moved, selected, or deleted',
    'edge.a11yDescription.default': 'View-only canvas. Connections cannot be selected or deleted',
  },
  editAria: {
    'node.a11yDescription.default': 'Press Enter to select an element and Shift + Enter to add or remove it from the selection. Arrow keys move the selected element by 20px',
    'node.a11yDescription.keyboardDisabled': 'Press Enter to select an element and Shift + Enter to add or remove it from the selection. Arrow keys move the selected element by 20px',
    'edge.a11yDescription.default': 'Click a connection line to select it',
  },
  cardNow: 'Current values',
  cardSettings: 'Settings',
} satisfies typeof ko

export const canvasWords = wordsOf({ ko, en })
