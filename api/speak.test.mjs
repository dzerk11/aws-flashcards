import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildSsml, MAX_CHARS, SpeakError } from './speak.mjs'

test('verb hints become <w> roles, exact sounds <phoneme>', () => {
  const { ssml } = buildSsml({
    lang: 'en-US',
    parts: [{ text: 'she ' }, { text: 'addresses', role: 'verb' }, { pause: true }, { text: 'read', role: 'past' }],
  })
  assert.equal(ssml, '<speak>she <w role="amazon:VB">addresses</w> <break time="450ms"/> <w role="amazon:VBD">read</w></speak>')
  const fr = buildSsml({ lang: 'fr-FR', parts: [{ text: 'nous ' }, { text: 'portions', ipa: 'pɔʁ.tjɔ̃' }] })
  assert.equal(fr.ssml, '<speak>nous <phoneme alphabet="ipa" ph="pɔʁ.tjɔ̃">portions</phoneme></speak>')
})

test('text is escaped, so it cannot add SSML', () => {
  const { ssml } = buildSsml({ lang: 'fr-FR', parts: [{ text: `j'ai <break time="9s"/> & "co"` }] })
  assert.equal(ssml, '<speak>j&apos;ai &lt;break time=&quot;9s&quot;/&gt; &amp; &quot;co&quot;</speak>')
})

test('the speed becomes a prosody rate, clamped', () => {
  assert.match(buildSsml({ lang: 'en-US', rate: 0.8, parts: [{ text: 'go' }] }).ssml, /^<speak><prosody rate="80%">go<\/prosody><\/speak>$/)
  assert.match(buildSsml({ lang: 'en-US', rate: 9, parts: [{ text: 'go' }] }).ssml, /rate="150%"/)
  assert.equal(buildSsml({ lang: 'en-US', rate: 1, parts: [{ text: 'go' }] }).ssml, '<speak>go</speak>')
})

test('bad requests are refused', () => {
  const refuses = (body, status = 400) =>
    assert.throws(
      () => buildSsml(body),
      (e) => e instanceof SpeakError && e.status === status,
    )
  refuses({ lang: 'de-DE', parts: [{ text: 'gehen' }] })
  refuses({ lang: 'toString', parts: [{ text: 'x' }] })
  refuses({ lang: 'en-US', parts: [] })
  refuses({ lang: 'en-US', parts: [{ text: '  ' }] })
  refuses({ lang: 'en-US', parts: [{ text: 'go', role: 'noun' }] })
  refuses({ lang: 'en-US', parts: [{ text: 'go', role: 'constructor' }] })
  refuses({ lang: 'en-US', parts: [{ text: 'go', ipa: 'ɡoʊ"/><break time="9s' }] })
  refuses({ lang: 'en-US', parts: [{ text: 'a'.repeat(MAX_CHARS + 1) }] }, 413)
})
