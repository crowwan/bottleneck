// jsdom 의 <dialog> 에는 showModal()·close() 가 없다. 여닫힘과 close 이벤트만 흉내 낸다.
// 뒤 막기·Tab 가두기·Esc·포커스는 흉내 내지 않는다(e2e/whats-new.spec.ts 가 실제 브라우저로 본다)
if (typeof HTMLDialogElement !== 'undefined' && !('showModal' in HTMLDialogElement.prototype)) {
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.setAttribute('open', '')
    },
    close(this: HTMLDialogElement) {
      if (!this.hasAttribute('open')) return
      this.removeAttribute('open')
      this.dispatchEvent(new Event('close'))
    },
  })
}

// jsdom 에는 배치가 없어 scrollIntoView 도 없다. 아무 일도 하지 않는다(알아보기의 목록은 e2e/learn.spec.ts 가 본다)
if (typeof Element !== 'undefined' && !('scrollIntoView' in Element.prototype)) {
  Object.assign(Element.prototype, { scrollIntoView: () => undefined })
}
