// Records the microphone as 16 kHz mono 16-bit WAV, the format Azure's pronunciation scoring takes
// (api/pronounce.mjs checks it). The browser records at its own rate (usually 48 kHz); the samples are
// collected with an AudioWorklet and resampled here when you stop.

export const TARGET_RATE = 16000
/** Azure scores at most 30 seconds per recording. */
export const MAX_SECONDS = 30

/** Averages each output sample's span of input samples: a simple low-pass and resample in one. */
export function resample(input: Float32Array, fromRate: number, toRate = TARGET_RATE): Float32Array {
  if (fromRate === toRate) return input
  const ratio = fromRate / toRate
  const out = new Float32Array(Math.floor(input.length / ratio))
  for (let i = 0; i < out.length; i++) {
    const start = Math.floor(i * ratio)
    const end = Math.min(input.length, Math.max(start + 1, Math.floor((i + 1) * ratio)))
    let sum = 0
    for (let j = start; j < end; j++) sum += input[j]
    out[i] = sum / (end - start)
  }
  return out
}

/** 16-bit PCM WAV of mono samples in -1…1. */
export function encodeWav(samples: Float32Array, rate = TARGET_RATE): ArrayBuffer {
  const buf = new ArrayBuffer(44 + samples.length * 2)
  const v = new DataView(buf)
  const text = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)))
  text(0, 'RIFF')
  v.setUint32(4, 36 + samples.length * 2, true)
  text(8, 'WAVE')
  text(12, 'fmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true) // PCM
  v.setUint16(22, 1, true) // mono
  v.setUint32(24, rate, true)
  v.setUint32(28, rate * 2, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  text(36, 'data')
  v.setUint32(40, samples.length * 2, true)
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]))
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true)
  }
  return buf
}

export function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf)
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

export interface Recording {
  wav: ArrayBuffer
  seconds: number
  /** For playing your own take back. */
  url: string
}

export const recorderSupported = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof AudioContext !== 'undefined'

// Posts each block of samples to the page. Loaded from a blob URL, so it needs no extra file.
const WORKLET = `
class Tap extends AudioWorkletProcessor {
  process(inputs) {
    const ch = inputs[0] && inputs[0][0]
    if (ch) this.port.postMessage(ch.slice(0))
    return true
  }
}
registerProcessor('tap', Tap)
`

/** One recording at a time: start(), then stop() for the WAV, or cancel(). */
export class Recorder {
  private stream?: MediaStream
  private ctx?: AudioContext
  private node?: AudioWorkletNode
  private chunks: Float32Array[] = []
  private length = 0
  private timer?: ReturnType<typeof setTimeout>

  /**
   * Asks for the microphone and starts recording. `onLevel` gets a 0–1 loudness for a meter;
   * `onLimit` is called when MAX_SECONDS is reached (call stop() then).
   */
  async start(onLevel: (level: number) => void, onLimit: () => void): Promise<void> {
    this.cancel()
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    })
    this.ctx = new AudioContext()
    const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }))
    try {
      await this.ctx.audioWorklet.addModule(url)
    } finally {
      URL.revokeObjectURL(url)
    }
    const src = this.ctx.createMediaStreamSource(this.stream)
    this.node = new AudioWorkletNode(this.ctx, 'tap')
    this.node.port.onmessage = (e: MessageEvent<Float32Array>) => {
      const block = e.data
      this.chunks.push(block)
      this.length += block.length
      let sum = 0
      for (let i = 0; i < block.length; i++) sum += block[i] * block[i]
      onLevel(Math.min(1, Math.sqrt(sum / block.length) * 4))
    }
    src.connect(this.node)
    this.timer = setTimeout(onLimit, MAX_SECONDS * 1000)
  }

  get recording() {
    return !!this.ctx
  }

  /** Stops and returns the recording, resampled to 16 kHz. */
  async stop(): Promise<Recording> {
    const rate = this.ctx?.sampleRate ?? TARGET_RATE
    const all = new Float32Array(this.length)
    let at = 0
    for (const c of this.chunks) {
      all.set(c, at)
      at += c.length
    }
    this.cancel()
    const samples = resample(all, rate).subarray(0, TARGET_RATE * MAX_SECONDS)
    const wav = encodeWav(samples)
    return { wav, seconds: samples.length / TARGET_RATE, url: URL.createObjectURL(new Blob([wav], { type: 'audio/wav' })) }
  }

  /** Stops without keeping anything and releases the microphone. */
  cancel() {
    clearTimeout(this.timer)
    this.node?.port.close()
    this.node?.disconnect()
    this.stream?.getTracks().forEach((t) => t.stop())
    void this.ctx?.close()
    this.node = this.ctx = this.stream = undefined
    this.chunks = []
    this.length = 0
  }
}
