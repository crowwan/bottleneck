// @vitest-environment node
// SPEC-024 "보기": 배포의 글자
import { describe, expect, it } from 'vitest'
import { setLanguage } from '../language/language'
import { progressText, rollingSummary, rolloutFailuresText, tookText } from './rolloutText'

const RUNNING = { state: 'running', version: 2, replicas: 8, updated: 3, startedAt: 60 } as const

describe('SPEC-024 배포의 글자', () => {
  it('AC-16 진행 중에는 새 버전과 Ready 의 수, 접으면 "배포 중 · 새 버전"이다', () => {
    expect(progressText(RUNNING, 6)).toBe('새 버전 3/8 · Ready 6/8')
    expect(rollingSummary(RUNNING)).toBe('배포 중 · 새 버전 3/8')
    setLanguage('en')
    expect(progressText(RUNNING, 6)).toBe('New version 3/8 · Ready 6/8')
    expect(rollingSummary(RUNNING)).toBe('Rolling out · New version 3/8')
  })

  it.each([[95, '배포에 1분 35초'], [59.7, '배포에 1분'], [45.0000001, '배포에 45초'], [0, '배포에 0초']])('AC-16 끝나면 걸린 시간이다: %d초', (seconds, text) => {
    expect(tookText({ state: 'finished', startedAt: 60, finishedAt: 60 + seconds }).replaceAll('\u00a0', ' ')).toBe(text)
  })

  it('AC-16 실패한 요청은 리전 장애와 같은 반올림이고, 적을 만큼 없으면 없다', () => {
    expect([0, 4, 87, 4210, 22_840].map(rolloutFailuresText)).toEqual([null, null, '배포 동안 실패한 요청 약 90건', '배포 동안 실패한 요청 약 4,200건', '배포 동안 실패한 요청 약 23,000건'])
  })
})
