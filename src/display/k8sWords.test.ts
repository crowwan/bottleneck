import { describe, expect, it } from 'vitest'
import { setLanguage } from '../language/language'
import { ENTRY_BY_ID } from '../learn/entries'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
import { K8S_WORDS, kindWordOf } from './k8sWords'

describe('SPEC-010 쿠버네티스의 말', () => {
  it('AC-32 "말" 표의 말이 쿠버네티스가 쓰는 글자 그대로다', () => {
    expect(Object.values(K8S_WORDS).map(({ word }) => word)).toEqual(['Deployment', 'replicas', 'minReplicas', 'maxReplicas', 'requests.cpu', 'requests.memory', 'Running', 'Running 0/1', 'Running 1/1', 'ContainerCreating', 'Terminating', 'maxSurge', 'maxUnavailable', 'Pending'])
  })

  it('AC-33 말마다 서로 다른 한 줄 설명이 있다', () => {
    const hints = Object.values(K8S_WORDS).map(({ hint }) => hint)
    expect(new Set(hints).size).toBe(hints.length)
    for (const hint of hints) expect(hint).toMatch(/^\S[^\n]+\S$/)
  })

  it('AC-32 EKS 컴퓨트만 Deployment 이고 Lambda 와 다른 종류는 종류 이름 그대로이며 설명이 없다', () => {
    const words = new Map(BASELINE_ARCHITECTURE.elements.map((element) => [element.id, kindWordOf(element)]))
    expect(words.get('api')).toBe(K8S_WORDS.deployment)
    expect(words.get('worker')).toEqual({ word: '컴퓨트' }) // Lambda
    expect(words.get('cache')).toEqual({ word: '캐시' })
  })
})

describe('SPEC-011 요소 알아보기 — 말의 한 줄', () => {
  it('AC-26 Deployment 와 Pending 의 한 줄이 그 항목의 한 줄과 같다', () => {
    expect(K8S_WORDS.deployment.hint).toBe(ENTRY_BY_ID.deployment.one)
    expect(K8S_WORDS.pending.hint).toBe(ENTRY_BY_ID.pending.one)
  })
})

describe('SPEC-021 영어로 보기 — 쿠버네티스의 말', () => {
  it('말은 두 언어가 같고, 한 줄은 읽을 때의 언어를 따른다(Deployment · Pending 은 그 항목의 한 줄)', () => {
    const words = () => Object.values(K8S_WORDS).map(({ word }) => word)
    const hints = () => Object.values(K8S_WORDS).map(({ hint }) => hint)
    const [korean, koreanHints] = [words(), hints()]

    setLanguage('en')

    expect(words()).toEqual(korean)
    expect(hints().filter((hint) => /[가-힣]/.test(hint))).toEqual([])
    expect(new Set([...koreanHints, ...hints()]).size).toBe(koreanHints.length * 2)
    expect(K8S_WORDS.deployment.hint).toBe('An object that declares how many copies of a pod to keep running')
    expect(K8S_WORDS.pending.hint).toBe(ENTRY_BY_ID.pending.one)
  })
})
