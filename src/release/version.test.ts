// @vitest-environment node
// 앱의 버전 값과 화면용 글자 (SPEC-007 "버전 단추")
import { describe, expect, it } from 'vitest'
import { version as packageVersion } from '../../package.json'
import { APP_VERSION, releaseVersionOf, versionLabel } from './version'

describe('SPEC-007 새로운 기능 보기 — 버전 값', () => {
  it('AC-2 빌드 때 넣은 앱의 버전이 package.json 의 버전이다', () => {
    expect(APP_VERSION).toBe(packageVersion)
  })

  it('AC-2 견주는 값은 버전의 앞 두 자리다', () => {
    expect(releaseVersionOf('0.1.0')).toBe('0.1')
    expect(releaseVersionOf('0.10.3')).toBe('0.10')
    expect(releaseVersionOf('12.4.0')).toBe('12.4')
  })

  it('AC-2 보이는 글자는 앞 두 자리에 v 를 붙인 것이다', () => {
    expect(versionLabel('0.1.0')).toBe('v0.1')
    expect(versionLabel('0.10.3')).toBe('v0.10')
  })

  it('고치기만 한 릴리스는 같은 버전으로 보인다', () => {
    expect(versionLabel('0.2.1')).toBe(versionLabel('0.2.0'))
  })

  it('글 묶음의 버전(두 자리)도 같은 글자가 된다', () => {
    expect(versionLabel('0.2')).toBe('v0.2')
  })
})
