// jsdom 에서 React Flow 를 그리기 위한 준비. jsdom 은 배치를 하지 않아 크기가 늘 0 이고 ResizeObserver 가 없다.
// React Flow 는 요소의 크기를 잰 뒤에야 요소를 보이고 연결 선을 그리므로, 재는 쪽을 흉내 낸다.
// 밀기·확대·전체 보기처럼 실제 배치가 필요한 것은 Playwright(e2e/)로 확인한다

// 관찰을 시작하면 바로 한 번 알린다. 크기는 아래 offsetWidth·offsetHeight 가 준다
class ImmediateResizeObserver implements ResizeObserver {
  private readonly callback: ResizeObserverCallback

  constructor(callback: ResizeObserverCallback) {
    this.callback = callback
  }

  observe(target: Element): void {
    const box = new DOMRectReadOnly(0, 0, 1, 1)
    this.callback(
      [{ target, contentRect: box, borderBoxSize: [], contentBoxSize: [], devicePixelContentBoxSize: [] }],
      this,
    )
  }

  unobserve(): void {}

  disconnect(): void {}
}

// 계산 모듈 테스트처럼 DOM 없이(node 환경) 도는 파일에서는 건너뛴다
if (typeof HTMLElement !== 'undefined') {
  // jsdom 에는 없다. 배치가 없어 어느 점에도 아무것도 없다
  document.elementFromPoint = () => null
  document.elementsFromPoint = () => []

  globalThis.ResizeObserver = ImmediateResizeObserver

  // 요소의 크기: style 에 적힌 값이 있으면 그 값, 없으면 1(0 이면 React Flow 가 아직 안 잰 것으로 본다)
  Object.defineProperties(HTMLElement.prototype, {
    offsetWidth: {
      configurable: true,
      get(this: HTMLElement) {
        return Number.parseFloat(this.style.width) || 1
      },
    },
    offsetHeight: {
      configurable: true,
      get(this: HTMLElement) {
        return Number.parseFloat(this.style.height) || 1
      },
    },
    // 안의 크기: 창 전체(넓은 화면의 캔버스). 0 이면 안쪽 영역(SPEC-014)이 없어진다
    clientWidth: { configurable: true, get: () => window.innerWidth },
    clientHeight: { configurable: true, get: () => window.innerHeight },
  })
}
