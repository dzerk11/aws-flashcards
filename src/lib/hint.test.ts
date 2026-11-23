import { describe, expect, it } from 'vitest'
import { gapped } from './hint'

describe('gapped', () => {
  it("leaves placeholders and verb-form slots visible", () => {
    expect(gapped('To stop somebody doing something before they can.', 'prevent [somebody] from doing [something]')).toBe(
      'To stop somebody doing something before they can.',
    )
    expect(gapped('I stopped doing it to stop the noise.', 'stop to do vs stop doing [something]')).toBe('I ____ doing it to ____ the noise.')
  })

  it('blanks the word and its forms', () => {
    expect(gapped('She came up with a plan.', 'come up with [something]')).toBe('She ____ up with a plan.')
    expect(gapped('We relied on him.', 'rely on [somebody/something]')).toBe('We ____ on him.')
    expect(gapped('The flat has a small balcony.', 'balcony')).toBe('The flat has a small ____.')
    expect(gapped("I'm fed up with it.", 'fed up (inf)')).toBe("I'm ____ up with it.")
  })
})

