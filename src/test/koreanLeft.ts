// 영어 화면에 남은 한글을 찾는다(SPEC-021 AC-5 · 9). E2E(브라우저 안)도 쓰므로 바깥의 것을 읽지 않는다: 넘긴 글자만 본다
// texts: 보이는 글자와 읽히는 이름. names: 검사에서 빼는 이름. 긴 것부터 빼야 "API 서버"의 "서버"만 남지 않는다
export function koreanLeft(texts: readonly string[], names: readonly string[]): string[] {
  const longFirst = [...names].sort((a, b) => b.length - a.length)
  return [...new Set(texts)].filter((text) => /[ㄱ-ㆎ가-힣]/.test(longFirst.reduce((rest, name) => rest.replaceAll(name, ''), text)))
}
