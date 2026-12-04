import { describe, expect, it } from 'vitest'
import { encodeWav, resample, toBase64 } from './recorder'

describe('recorder', () => {
  it('resamples 48 kHz to 16 kHz by averaging', () => {
    const out = resample(new Float32Array([0, 0.3, 0.6, 1, 1, 1]), 48000)
    expect(out.length).toBe(2)
    expect(out[0]).toBeCloseTo(0.3)
    expect(out[1]).toBeCloseTo(1)
    const same = new Float32Array([0.1, 0.2])
    expect(resample(same, 16000)).toBe(same)
  })

  it('encodes the 16 kHz mono 16-bit WAV the API checks', () => {
    const wav = encodeWav(new Float32Array([0, 1, -1, 2]))
    const v = new DataView(wav)
    const text = (at: number) => String.fromCharCode(...new Uint8Array(wav, at, 4))
    expect([text(0), text(8), text(12), text(36)]).toEqual(['RIFF', 'WAVE', 'fmt ', 'data'])
    expect(v.getUint16(20, true)).toBe(1)
    expect(v.getUint16(22, true)).toBe(1)
    expect(v.getUint32(24, true)).toBe(16000)
    expect(v.getUint16(34, true)).toBe(16)
    expect(v.getUint32(40, true)).toBe(8)
    expect([v.getInt16(44, true), v.getInt16(46, true), v.getInt16(48, true), v.getInt16(50, true)]).toEqual([0, 32767, -32768, 32767])
  })

  it('base64-encodes large buffers', () => {
    const buf = new Uint8Array(100_000).map((_, i) => i % 256)
    expect(atob(toBase64(buf.buffer)).length).toBe(100_000)
  })
})
