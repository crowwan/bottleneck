// 내보낼 파일 이름 (SPEC-004 "파일로 내보내기")
// 〈이름〉.json. 파일 이름에 못 쓰는 글자(/ \ : * ? " < > |)와 제어 문자는 - 로 바꾸고, 앞뒤 빈칸과 끝의 점은 다듬는다
// (Windows 는 끝의 점·빈칸을 받지 않는다). 그래도 비면 bottleneck.json

const FALLBACK = 'bottleneck'
const UNUSABLE = /[/\\:*?"<>|\p{Cc}]/gu
const TRAILING = /[.\s]+$/u

export function exportFileName(name: string): string {
  const base = name.replace(UNUSABLE, '-').trim().replace(TRAILING, '')
  return `${base === '' ? FALLBACK : base}.json`
}
