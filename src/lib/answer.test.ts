import { expect, it } from 'vitest'
import { checkAnswer } from './answer'

it('checks a written form', () => {
  expect(checkAnswer('portions', ['portions'], 'nous')).toBe('right')
  expect(checkAnswer('  Nous Portions. ', ['portions'], 'nous')).toBe('right')
  expect(checkAnswer('portons', ['portions'], 'nous')).toBe('wrong')
  expect(checkAnswer('ai mange', ['ai mangé'], "j'")).toBe('accents')
  expect(checkAnswer('j’ai mangé', ['ai mangé'], "j'")).toBe('right')
  expect(checkAnswer('suis allée', ['suis allé(e)', 'suis allé', 'suis allée'], 'je')).toBe('right')
  expect(checkAnswer('leve - toi', ['lève-toi'], '(tu)')).toBe('accents')
  expect(checkAnswer('she has gotten', ['gotten', 'got'], 'she has')).toBe('right')
})
