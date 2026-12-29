// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { Architecture } from './architecture'
import { BLANK_NAMES, EXAMPLES, exampleById, examplesIn } from './examples'
import { isProductId, productNameOf, PRODUCTS } from './products'
import { readResult } from './step'
import { ONE_SECOND, run } from './testing'

const HANGUL = /[\u3130-\u318f\uac00-\ud7a3]/
const withoutNames = ({ elements, ...rest }: Architecture) => ({ ...rest, elements: elements.map((element) => ({ ...element, name: '' })) })

describe('SPEC-021 영어로 보기 — 앱이 붙이는 이름', () => {
  it('AC-10 영어 예시의 이름은 정한 것이고, 이름 · 설명 · 요소의 이름에 한글이 없다', () => {
    expect(examplesIn('en').map(({ name }) => name)).toEqual([
      'API server + DB',
      'API with a cache',
      'Async jobs behind a queue',
      'Autoscaling API',
      'Worker that scales from zero',
      'API and worker sharing nodes',
      'Worker that runs out of memory first',
      'Service across two regions',
      'Service that loses a region',
      'Service during a rollout',
    ])
    const texts = examplesIn('en').flatMap(({ name, description, architecture }) => [name, description, ...architecture.elements.map((element) => element.name)])
    expect(texts.filter((text) => HANGUL.test(text))).toEqual([])
    expect(exampleById('asyncQueue', 'en').architecture.elements.map(({ name }) => name)).toEqual(['Users', 'ALB', 'API server', 'Cache', 'DB', 'Queue', 'Job worker', 'External AI API'])
  })

  it('한국어 예시는 앞과 같은 것이고, 언어를 넘기지 않으면 한국어다', () => {
    expect(examplesIn('ko')).toBe(EXAMPLES)
    expect(exampleById('asyncQueue')).toBe(exampleById('asyncQueue', 'ko'))
    expect([BLANK_NAMES.ko, BLANK_NAMES.en]).toEqual(['이름 없는 아키텍처', 'Untitled architecture'])
  })

  it.each(EXAMPLES.map(({ id }) => id))('두 언어의 예시 %s 는 이름만 다르고 계산의 결과가 같다', (id) => {
    const [ko, en] = [exampleById(id).architecture, exampleById(id, 'en').architecture]
    expect(withoutNames(en)).toEqual(withoutNames(ko))
    expect(readResult(run(en, 90 * ONE_SECOND))).toEqual(readResult(run(ko, 90 * ONE_SECOND)))
  })

  it('AC-10 제품의 영어 이름에 한글이 없고, 한국어 이름은 제품 표의 것이다', () => {
    const products = Object.keys(PRODUCTS).filter(isProductId)
    expect(products.map((id) => productNameOf(id, 'en')).filter((name) => HANGUL.test(name))).toEqual([])
    expect(products.map((id) => productNameOf(id, 'ko'))).toEqual(products.map((id) => PRODUCTS[id].name))
  })
})
