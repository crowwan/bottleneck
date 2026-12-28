import { wordsOf, type Language } from './language'

// 두 언어의 값 → 읽을 때마다 지금 언어의 것을 보는 값 하나(SPEC-021). 글처럼 통째로 갈리는 표와 목록에 쓴다: 부르는 쪽은 언어를 모른 채 전처럼 읽는다.
// 두 값의 열쇠(목록이면 길이)가 같아야 한다. 꺼낸 글자는 그 언어의 것이라, 사전처럼 글자를 만드는 함수 안에서 읽는다
// 표를 얼리면(Object.freeze) 안 된다: Proxy 는 바탕(ko)의 고칠 수 없는 값을 다른 값으로 돌려주지 못해, 영어로 읽는 순간 TypeError 가 난다
export function liveOf<Value extends object>(tables: Readonly<Record<Language, Value>>): Value {
  const now = wordsOf(tables)
  return new Proxy(tables.ko, { get: (_, key) => Reflect.get(now(), key) })
}
