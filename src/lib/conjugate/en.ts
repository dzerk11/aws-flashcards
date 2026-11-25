// English verb forms for the English deck (North American): he/she/it, past, past participle, -ing,
// plus how the regular endings sound (-ed as /t/, /d/ or /ɪd/; -s as /s/, /z/ or /ɪz/), which Italian
// speakers often get wrong.

export interface EnVerb {
  base: string
  /** he / she / it */
  third: string
  /** Past simple; more than one when both are used (US first): "dove", "dived". "be" has "was", "were". */
  past: string[]
  participle: string[]
  ing: string
  irregular: boolean
  /** How the regular -ed ending sounds; undefined for irregular pasts. */
  ed?: 't' | 'd' | 'ɪd'
  /** How the -s ending sounds. */
  s: 's' | 'z' | 'ɪz'
}

export type EnForm = 'base' | 'third' | 'past' | 'participle' | 'ing'

export const EN_FORMS: { id: EnForm; label: string; frame: [string, string] }[] = [
  { id: 'base', label: 'Base form', frame: ['to', ''] },
  { id: 'third', label: 'He / she / it', frame: ['she', ''] },
  { id: 'past', label: 'Past simple', frame: ['yesterday she', ''] },
  { id: 'participle', label: 'Past participle', frame: ['she has', ''] },
  { id: 'ing', label: '-ing form', frame: ['she is', ''] },
]

/* Irregular verbs: base, past, participle; alternatives with "/", the usual American one first. */
const IRREGULAR_TABLE = `
arise arose arisen
awake awoke awoken
be was/were been
bear bore borne
beat beat beaten
become became become
befall befell befallen
begin began begun
behold beheld beheld
bend bent bent
bet bet bet
bid bid bid
bind bound bound
bite bit bitten
bleed bled bled
blow blew blown
break broke broken
breed bred bred
bring brought brought
broadcast broadcast broadcast
build built built
burn burned/burnt burned/burnt
burst burst burst
buy bought bought
cast cast cast
catch caught caught
choose chose chosen
cling clung clung
come came come
cost cost cost
creep crept crept
cut cut cut
deal dealt dealt
dig dug dug
dive dove/dived dived
do did done
draw drew drawn
dream dreamed/dreamt dreamed/dreamt
drink drank drunk
drive drove driven
dwell dwelled/dwelt dwelled/dwelt
eat ate eaten
fall fell fallen
feed fed fed
feel felt felt
fight fought fought
find found found
fit fit/fitted fit/fitted
flee fled fled
fling flung flung
fly flew flown
forbid forbade forbidden
forecast forecast forecast
foresee foresaw foreseen
forget forgot forgotten
forgive forgave forgiven
freeze froze frozen
get got gotten/got
give gave given
go went gone
grind ground ground
grow grew grown
hang hung hung
have had had
hear heard heard
hide hid hidden
hit hit hit
hold held held
hurt hurt hurt
keep kept kept
kneel knelt/kneeled knelt/kneeled
know knew known
lay laid laid
lead led led
leap leaped/leapt leaped/leapt
leave left left
lend lent lent
let let let
lie lay lain
light lit/lighted lit/lighted
lose lost lost
make made made
mean meant meant
meet met met
mislead misled misled
mistake mistook mistaken
outdo outdid outdone
overcome overcame overcome
overdo overdid overdone
overhear overheard overheard
override overrode overridden
oversee oversaw overseen
oversleep overslept overslept
overtake overtook overtaken
overthink overthought overthought
overthrow overthrew overthrown
pay paid paid
plead pleaded/pled pleaded/pled
prove proved proven/proved
put put put
quit quit quit
read read read
rebuild rebuilt rebuilt
redo redid redone
rewrite rewrote rewritten
rid rid rid
ride rode ridden
ring rang rung
rise rose risen
run ran run
say said said
see saw seen
seek sought sought
sell sold sold
send sent sent
set set set
sew sewed sewn/sewed
shake shook shaken
shed shed shed
shine shone/shined shone/shined
shoot shot shot
show showed shown/showed
shrink shrank shrunk
shut shut shut
sing sang sung
sink sank sunk
sit sat sat
sleep slept slept
slide slid slid
sling slung slung
slit slit slit
sneak snuck/sneaked snuck/sneaked
speak spoke spoken
speed sped sped
spend spent spent
spin spun spun
spit spit/spat spit/spat
split split split
spread spread spread
spring sprang sprung
stand stood stood
steal stole stolen
stick stuck stuck
sting stung stung
stink stank stunk
stride strode stridden
strike struck struck
string strung strung
strive strove/strived striven/strived
swear swore sworn
sweep swept swept
swell swelled swollen/swelled
swim swam swum
swing swung swung
take took taken
teach taught taught
tear tore torn
tell told told
think thought thought
throw threw thrown
thrust thrust thrust
tread trod trodden
undergo underwent undergone
understand understood understood
undertake undertook undertaken
undo undid undone
uphold upheld upheld
upset upset upset
wake woke woken
wear wore worn
weave wove woven
weep wept wept
wet wet/wetted wet/wetted
win won won
wind wound wound
withdraw withdrew withdrawn
withhold withheld withheld
withstand withstood withstood
wring wrung wrung
write wrote written
`
const IRREGULAR = new Map(
  IRREGULAR_TABLE.trim()
    .split('\n')
    .map((l) => l.split(' '))
    .map(([b, p, pp]) => [b, { past: p.split('/'), participle: pp.split('/') }]),
)

/** Two-syllable verbs stressed on the last syllable double the final consonant (admitted, preferred). */
const DOUBLE = new Set(
  'abet acquit admit allot annul begin commit compel confer control deter dispel embed emit equip excel expel extol forbid forget incur infer occur offset omit outrun outwit overlap overrun patrol permit prefer propel rebel rebut recur refer regret remit repel submit transfer transmit underpin unplug unwrap upset'.split(' '),
)
const VOWELS = 'aeiou'
const isV = (c: string | undefined) => !!c && VOWELS.includes(c)

/** CVC at the end of a one-syllable verb (nag, sob, nod), or a verb in DOUBLE: the consonant doubles. */
function doubles(v: string): boolean {
  if (DOUBLE.has(v)) return true
  const [a, b, c] = v.slice(-3)
  if (!c || isV(c) || 'wxy'.includes(c) || !isV(b) || isV(a)) return false
  // One vowel group only: "nag", "sob", "rib", "flag"; not "visit", "offer", "limp".
  return (v.match(/[aeiouy]+/g) ?? []).length === 1
}

function third(v: string): string {
  if (v === 'be') return 'is'
  if (v === 'have') return 'has'
  if (/(?:s|sh|ch|x|z|o)$/.test(v)) return `${v}es`
  if (/[^aeiou]y$/.test(v)) return `${v.slice(0, -1)}ies`
  return `${v}s`
}

function ing(v: string): string {
  if (v === 'be' || /(?:ee|ye|oe)$/.test(v)) return `${v}ing`
  if (/ie$/.test(v)) return `${v.slice(0, -2)}ying`
  if (/[^aeiou]e$/.test(v) || /ue$/.test(v)) return `${v.slice(0, -1)}ing`
  if (/ic$/.test(v)) return `${v}king`
  if (doubles(v)) return `${v}${v.at(-1)}ing`
  return `${v}ing`
}

function ed(v: string): string {
  if (/e$/.test(v)) return `${v}d`
  if (/[^aeiou]y$/.test(v)) return `${v.slice(0, -1)}ied`
  if (/ic$/.test(v)) return `${v}ked`
  if (doubles(v)) return `${v}${v.at(-1)}ed`
  return `${v}ed`
}

/* How the endings sound, from the spelling. Final -se is /s/ or /z/ depending on the word. */
const SE_VOICELESS = /(?:nse|rse|pse|sse|lse|ease|ise|ose|use)$/
const SE_VOICED = new Set(['advise', 'praise', 'raise', 'rise', 'please', 'ease', 'tease', 'close', 'choose', 'use', 'refuse', 'abuse', 'excuse', 'amuse', 'pause', 'cause', 'compose', 'propose', 'suppose', 'oppose', 'expose', 'impose', 'dispose', 'devise', 'revise', 'surprise', 'despise', 'apprise', 'comprise', 'improvise', 'supervise', 'chastise', 'browse', 'arouse', 'house', 'spouse', 'confuse', 'muse', 'fuse', 'accuse', 'peruse', 'lose', 'whose'])

/** The last sound of the verb: 'sib' (s, z, sh, ch, j), 'unv' (p, t, k, f, θ), 'voi' (the rest); plus t/d for -ed. */
function lastSound(v: string): { kind: 'sib' | 'unv' | 'voi'; td: boolean } {
  if (/(?:s|ce|se|sh|ch|x|z|ze|ge)$/.test(v)) return { kind: 'sib', td: false }
  if (/(?:t|te|tt)$/.test(v)) return { kind: 'unv', td: true }
  if (/(?:d|de|dd)$/.test(v)) return { kind: 'voi', td: true }
  // laugh, cough: /f/; but weigh, sigh end in a vowel sound.
  if (/(?:p|pe|k|ke|f|fe|[ao]ugh|th|c)$/.test(v)) return { kind: 'unv', td: false }
  return { kind: 'voi', td: false }
}
/** Whether a sibilant is voiceless (/s/ as in "address", "practice") or voiced (/z/ as in "praise"). */
const sibVoiceless = (v: string) => !SE_VOICED.has(v) && (!/se$/.test(v) || SE_VOICELESS.test(v)) && !/(?:z|ze|ge|dge)$/.test(v)

export function conjugateEn(base: string): EnVerb {
  const v = base.trim().toLowerCase()
  // spoon-feed → spoon-fed: the last part is the verb.
  const dash = v.lastIndexOf('-')
  if (dash > 0) {
    const head = v.slice(0, dash + 1)
    const e = conjugateEn(v.slice(dash + 1))
    const pre = (w: string) => head + w
    return { ...e, base: v, third: pre(e.third), past: e.past.map(pre), participle: e.participle.map(pre), ing: pre(e.ing) }
  }
  const irr = IRREGULAR.get(v)
  const sound = lastSound(v)
  const s = sound.kind === 'sib' ? 'ɪz' : sound.kind === 'unv' ? 's' : 'z'
  const edSound = sound.td ? 'ɪd' : sound.kind === 'unv' || (sound.kind === 'sib' && sibVoiceless(v)) ? 't' : 'd'
  const regular = ed(v)
  return {
    base: v,
    third: third(v),
    past: irr?.past ?? [regular],
    participle: irr?.participle ?? [regular],
    ing: ing(v),
    irregular: !!irr,
    ed: irr ? undefined : edSound,
    s: v === 'be' || v === 'have' ? 'z' : s,
  }
}

/** The text of one form; the alternatives joined ("dove / dived"). */
export function enFormText(verb: EnVerb, form: EnForm): string {
  if (form === 'past' || form === 'participle') return verb[form].join(' / ')
  return verb[form]
}

/** Every spelling accepted for a form. */
export function enAnswers(verb: EnVerb, form: EnForm): string[] {
  if (form === 'past' || form === 'participle') return verb[form]
  return [verb[form]]
}

const PARTICLES = new Set('about across along around away back by down in into off on onto out over through to up'.split(' '))

/** Head verbs of a deck card: "come up with [something]" → come; "suggest / recommend [doing]" → suggest, recommend. */
export function headVerbs(front: string): string[] {
  const clean = front.replace(/\[[^\]]*\]/g, ' ').replace(/\([^)]*\)/g, ' ')
  const out: string[] = []
  clean.split(/\s+\/\s+|\s+or\s+/).forEach((alt, i) => {
    const words = alt.trim().toLowerCase().split(/\s+/).filter(Boolean)
    const w = words[0] === 'not' ? words[1] : words[0]
    // "drive up / down": the second half is just another particle.
    if (i > 0 && PARTICLES.has(w)) return
    if (w && /^[a-z]+(?:-[a-z]+)?$/.test(w) && !out.includes(w)) out.push(w)
  })
  return out
}
