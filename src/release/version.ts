// 앱의 버전 값과 화면용 글자 (SPEC-007). React·브라우저를 모른다

// vite.config.ts 의 define 이 package.json 의 version 으로 바꿔 넣는다. 다른 파일은 이 이름 대신 APP_VERSION 을 쓴다
declare const __APP_VERSION__: string

/** 앱의 버전 그대로("0.1.0") */
export const APP_VERSION = __APP_VERSION__

/** 견주는 값: 앞 두 자리("0.1.0" → "0.1"). 고치기만 한 릴리스는 같은 버전으로 본다 */
export function releaseVersionOf(version: string): string {
  return version.split('.').slice(0, 2).join('.')
}

/** 보이는 글자("0.1.0" · "0.1" → "v0.1") */
export function versionLabel(version: string): string {
  return `v${releaseVersionOf(version)}`
}
