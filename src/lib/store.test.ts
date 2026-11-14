import { describe, expect, it } from 'vitest'
import { parseProgress } from './store'
import { emptyProgress, record } from './scheduler'

describe('parseProgress', () => {
  it('round-trips an exported progress file', () => {
    const p = record(emptyProgress(), 's3-001', false, Date.now(), 'srs')
    expect(parseProgress(JSON.stringify(p))).toEqual(p)
  })

  it('rejects files that are not progress exports', () => {
    expect(() => parseProgress('{"foo":1}')).toThrow('Not a SAA Cards progress file')
    expect(() => parseProgress('not json')).toThrow()
  })
})
