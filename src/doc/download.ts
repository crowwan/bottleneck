// 글자를 파일로 내려받는다(브라우저의 것). Blob 을 임시 a[download] 로 누르고 주소를 놓는다.
// 부품은 이 함수를 받는 자리(prop 기본값)로 써서, 컴포넌트 테스트가 받은 글자·파일 이름을 적는 자리로 바꿔 끼운다

export type Download = (text: string, fileName: string) => void

// 누른 바로 뒤에 주소를 놓으면 내려받기가 시작되기 전에 끊기는 브라우저(옛 Safari)가 있어 잠시 뒤에 놓는다
const REVOKE_DELAY_MS = 40_000

export function downloadText(text: string, fileName: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.hidden = true
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS)
}
