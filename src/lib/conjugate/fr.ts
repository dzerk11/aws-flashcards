// French conjugation for the verbs in the French deck: regular -er verbs (with their spelling changes),
// -ir verbs like finir, -re verbs like vendre, and the irregular ones, each built from a few principal
// parts (present, future stem, past participle). Verbs it doesn't know return null rather than a guess.

export type FrTense = 'present' | 'passeCompose' | 'imparfait' | 'futur' | 'conditionnel' | 'subjonctif' | 'imperatif'

export const FR_TENSES: { id: FrTense; label: string }[] = [
  { id: 'present', label: 'Présent' },
  { id: 'passeCompose', label: 'Passé composé' },
  { id: 'imparfait', label: 'Imparfait' },
  { id: 'futur', label: 'Futur' },
  { id: 'conditionnel', label: 'Conditionnel' },
  { id: 'subjonctif', label: 'Subjonctif' },
  { id: 'imperatif', label: 'Impératif' },
]

export interface FrForm {
  /** 0 je, 1 tu, 2 il, 3 nous, 4 vous, 5 ils. */
  person: number
  /** Shown before the form: "je", "j'", "il/elle", "que nous", "qu'ils/elles"; empty in the imperative. */
  subject: string
  /** Said before the form: "je", "il", "qu'ils". */
  sayAs: string
  /** The verb part, with the reflexive pronoun and the auxiliary: "me suis levé(e)". */
  form: string
}

export interface FrVerb {
  /** As in the deck: "se lever", "s'asseoir". */
  infinitive: string
  /** Without the reflexive pronoun: "lever", "asseoir". */
  verb: string
  group: 1 | 2 | 3
  aux: 'avoir' | 'être'
  participle: string
  pronominal: boolean
  tenses: Record<FrTense, FrForm[]>
}

/** Principal parts: everything else follows from them. */
interface Parts {
  /** Present, je → ils (null where the person doesn't exist). */
  pres: (string | null)[]
  /** Future and conditional stem: "viendr". */
  fut: string
  pp: string
  /** Imperfect stem when it isn't the nous form minus -ons (être: "ét"). */
  impf?: string
  /** The stem before -ions and -iez when it differs (commençais but commencions). */
  impfI?: string
  /** Subjunctive, when it doesn't follow from the ils and nous stems. */
  subj?: (string | null)[]
  /** Imperative tu, nous, vous; null for verbs that have none. */
  imp?: (string | null)[] | null
  group?: 1 | 2 | 3
}

const P6 = [0, 1, 2, 3, 4, 5]
const end = (stem: string, endings: string[]) => endings.map((e) => stem + e)

/* ---------- regular -er verbs ---------- */

/** -eler and -eter verbs that double the consonant (appelle, jette); the others take è (achète). */
const DOUBLES = new Set(['appeler', 'rappeler', 'épeler', 'renouveler', 'jeter', 'rejeter', 'projeter', 'feuilleter', 'étiqueter'])

/** Regular -er verbs, with spelling changes: commençons, mangeons, nettoie, achète, appelle, espère. */
function erParts(inf: string): Parts {
  const stem = inf.slice(0, -2)
  // Before an ending starting with a or o: c → ç, g → ge.
  const ao = stem.endsWith('c') ? `${stem.slice(0, -1)}ç` : stem.endsWith('g') ? `${stem}e` : stem
  // Before a silent e (je, tu, il, ils in the present and subjunctive, the future stem).
  let mute = stem
  let fut = inf
  if (/[^e]yer$/.test(inf)) {
    mute = `${stem.slice(0, -1)}i`
    fut = `${mute}er`
  } else if (DOUBLES.has(inf)) {
    mute = stem + stem.at(-1)
    fut = `${mute}er`
  } else if (/e[^aeiouyéèêë]$/.test(stem)) {
    mute = stem.replace(/e([^aeiouyéèêë])$/, 'è$1')
    fut = `${mute}er`
  } else if (/é[^aeiouyéèêë]+$/.test(stem)) {
    // espérer: espère, but the future keeps é (espérerai).
    mute = stem.replace(/é([^aeiouyéèêë]+)$/, 'è$1')
  }
  return {
    pres: [`${mute}e`, `${mute}es`, `${mute}e`, `${ao}ons`, `${stem}ez`, `${mute}ent`],
    impf: ao,
    impfI: stem,
    fut,
    pp: `${stem}é`,
    subj: [`${mute}e`, `${mute}es`, `${mute}e`, `${stem}ions`, `${stem}iez`, `${mute}ent`],
    imp: [`${mute}e`, `${ao}ons`, `${stem}ez`],
    group: 1,
  }
}

/* ---------- the irregular verbs ---------- */

const venir = (p: string, v = 'v'): Parts => ({
  pres: end(p, [`${v}iens`, `${v}iens`, `${v}ient`, `${v}enons`, `${v}enez`, `${v}iennent`]),
  fut: `${p}${v}iendr`,
  pp: `${p}${v}enu`,
})
const prendre = (p: string): Parts => ({ pres: end(p, ['prends', 'prends', 'prend', 'prenons', 'prenez', 'prennent']), fut: `${p}prendr`, pp: `${p}pris` })
const mettre = (p: string): Parts => ({ pres: end(p, ['mets', 'mets', 'met', 'mettons', 'mettez', 'mettent']), fut: `${p}mettr`, pp: `${p}mis` })
const battre = (p: string): Parts => ({ pres: end(p, ['bats', 'bats', 'bat', 'battons', 'battez', 'battent']), fut: `${p}battr`, pp: `${p}battu` })
/** connaître, paraître: -ais, -aît, -aissons. */
const aitre = (stem: string, pp: string): Parts => ({
  pres: end(stem, ['ais', 'ais', 'aît', 'aissons', 'aissez', 'aissent']),
  fut: `${stem}aîtr`,
  pp,
})
/** ouvrir, offrir: present like an -er verb. */
const vrir = (stem: string, pp: string): Parts => ({ pres: end(stem, ['e', 'es', 'e', 'ons', 'ez', 'ent']), fut: `${stem}ir`, pp })
/** partir, sortir, dormir, servir, sentir, mentir: the stem's last consonant goes in the singular. */
const partir = (inf: string): Parts => {
  const stem = inf.slice(0, -2) // part, dorm, serv
  const short = stem.slice(0, -1) // par, dor, ser
  return { pres: [`${short}s`, `${short}s`, `${short}t`, `${stem}ons`, `${stem}ez`, `${stem}ent`], fut: inf, pp: `${stem}i` }
}
/** conduire, construire, produire, traduire, cuire. */
const uire = (stem: string): Parts => ({ pres: end(stem, ['uis', 'uis', 'uit', 'uisons', 'uisez', 'uisent']), fut: `${stem}uir`, pp: `${stem}uit` })
/** recevoir, apercevoir, décevoir. */
const cevoir = (p: string): Parts => ({ pres: end(p, ['çois', 'çois', 'çoit', 'cevons', 'cevez', 'çoivent']), fut: `${p}cevr`, pp: `${p}çu` })
/** écrire, décrire, inscrire. */
const crire = (p: string): Parts => ({ pres: end(p, ['cris', 'cris', 'crit', 'crivons', 'crivez', 'crivent']), fut: `${p}crir`, pp: `${p}crit` })
/** craindre, peindre, joindre: -ains/-eins/-oins, -gnons. */
const ndre = (inf: string): Parts => {
  const s = inf.slice(0, -4) // crai / pei / joi
  return { pres: [`${s}ns`, `${s}ns`, `${s}nt`, `${s}gnons`, `${s}gnez`, `${s}gnent`], fut: inf.slice(0, -1), pp: `${s}nt` }
}

const IRREGULAR: Record<string, Parts> = {
  être: {
    pres: ['suis', 'es', 'est', 'sommes', 'êtes', 'sont'],
    impf: 'ét',
    fut: 'ser',
    pp: 'été',
    subj: ['sois', 'sois', 'soit', 'soyons', 'soyez', 'soient'],
    imp: ['sois', 'soyons', 'soyez'],
  },
  avoir: {
    pres: ['ai', 'as', 'a', 'avons', 'avez', 'ont'],
    fut: 'aur',
    pp: 'eu',
    subj: ['aie', 'aies', 'ait', 'ayons', 'ayez', 'aient'],
    imp: ['aie', 'ayons', 'ayez'],
  },
  aller: {
    pres: ['vais', 'vas', 'va', 'allons', 'allez', 'vont'],
    fut: 'ir',
    pp: 'allé',
    subj: ['aille', 'ailles', 'aille', 'allions', 'alliez', 'aillent'],
    imp: ['va', 'allons', 'allez'],
  },
  faire: {
    pres: ['fais', 'fais', 'fait', 'faisons', 'faites', 'font'],
    fut: 'fer',
    pp: 'fait',
    subj: ['fasse', 'fasses', 'fasse', 'fassions', 'fassiez', 'fassent'],
    imp: ['fais', 'faisons', 'faites'],
  },
  dire: { pres: ['dis', 'dis', 'dit', 'disons', 'dites', 'disent'], fut: 'dir', pp: 'dit', imp: ['dis', 'disons', 'dites'] },
  pouvoir: {
    pres: ['peux', 'peux', 'peut', 'pouvons', 'pouvez', 'peuvent'],
    fut: 'pourr',
    pp: 'pu',
    subj: ['puisse', 'puisses', 'puisse', 'puissions', 'puissiez', 'puissent'],
    imp: null,
  },
  vouloir: {
    pres: ['veux', 'veux', 'veut', 'voulons', 'voulez', 'veulent'],
    fut: 'voudr',
    pp: 'voulu',
    subj: ['veuille', 'veuilles', 'veuille', 'voulions', 'vouliez', 'veuillent'],
    imp: ['veuille', 'veuillons', 'veuillez'],
  },
  devoir: { pres: ['dois', 'dois', 'doit', 'devons', 'devez', 'doivent'], fut: 'devr', pp: 'dû', imp: null },
  savoir: {
    pres: ['sais', 'sais', 'sait', 'savons', 'savez', 'savent'],
    fut: 'saur',
    pp: 'su',
    subj: ['sache', 'saches', 'sache', 'sachions', 'sachiez', 'sachent'],
    imp: ['sache', 'sachons', 'sachez'],
  },
  valoir: {
    pres: ['vaux', 'vaux', 'vaut', 'valons', 'valez', 'valent'],
    fut: 'vaudr',
    pp: 'valu',
    subj: ['vaille', 'vailles', 'vaille', 'valions', 'valiez', 'vaillent'],
    imp: null,
  },
  falloir: {
    pres: [null, null, 'faut', null, null, null],
    impf: 'fall',
    fut: 'faudr',
    pp: 'fallu',
    subj: [null, null, 'faille', null, null, null],
    imp: null,
  },
  pleuvoir: {
    pres: [null, null, 'pleut', null, null, null],
    impf: 'pleuv',
    fut: 'pleuvr',
    pp: 'plu',
    subj: [null, null, 'pleuve', null, null, null],
    imp: null,
  },
  voir: { pres: ['vois', 'vois', 'voit', 'voyons', 'voyez', 'voient'], fut: 'verr', pp: 'vu' },
  revoir: { pres: ['revois', 'revois', 'revoit', 'revoyons', 'revoyez', 'revoient'], fut: 'reverr', pp: 'revu' },
  prévoir: { pres: ['prévois', 'prévois', 'prévoit', 'prévoyons', 'prévoyez', 'prévoient'], fut: 'prévoir', pp: 'prévu' },
  croire: { pres: ['crois', 'crois', 'croit', 'croyons', 'croyez', 'croient'], fut: 'croir', pp: 'cru' },
  boire: { pres: ['bois', 'bois', 'boit', 'buvons', 'buvez', 'boivent'], fut: 'boir', pp: 'bu' },
  lire: { pres: ['lis', 'lis', 'lit', 'lisons', 'lisez', 'lisent'], fut: 'lir', pp: 'lu' },
  relire: { pres: ['relis', 'relis', 'relit', 'relisons', 'relisez', 'relisent'], fut: 'relir', pp: 'relu' },
  plaire: { pres: ['plais', 'plais', 'plaît', 'plaisons', 'plaisez', 'plaisent'], fut: 'plair', pp: 'plu' },
  suivre: { pres: ['suis', 'suis', 'suit', 'suivons', 'suivez', 'suivent'], fut: 'suivr', pp: 'suivi' },
  vivre: { pres: ['vis', 'vis', 'vit', 'vivons', 'vivez', 'vivent'], fut: 'vivr', pp: 'vécu' },
  courir: { pres: ['cours', 'cours', 'court', 'courons', 'courez', 'courent'], fut: 'courr', pp: 'couru' },
  mourir: { pres: ['meurs', 'meurs', 'meurt', 'mourons', 'mourez', 'meurent'], fut: 'mourr', pp: 'mort' },
  rire: { pres: ['ris', 'ris', 'rit', 'rions', 'riez', 'rient'], fut: 'rir', pp: 'ri' },
  sourire: { pres: ['souris', 'souris', 'sourit', 'sourions', 'souriez', 'sourient'], fut: 'sourir', pp: 'souri' },
  asseoir: {
    pres: ['assieds', 'assieds', 'assied', 'asseyons', 'asseyez', 'asseyent'],
    fut: 'assiér',
    pp: 'assis',
  },
  naître: aitre('n', 'né'),
  conclure: { pres: ['conclus', 'conclus', 'conclut', 'concluons', 'concluez', 'concluent'], fut: 'conclur', pp: 'conclu' },
  résoudre: { pres: ['résous', 'résous', 'résout', 'résolvons', 'résolvez', 'résolvent'], fut: 'résoudr', pp: 'résolu' },
  interrompre: {
    pres: ['interromps', 'interromps', 'interrompt', 'interrompons', 'interrompez', 'interrompent'],
    fut: 'interrompr',
    pp: 'interrompu',
  },
  envoyer: { ...erParts('envoyer'), fut: 'enverr', group: 1 },
  renvoyer: { ...erParts('renvoyer'), fut: 'renverr', group: 1 },
}

/** Irregular families, by ending: "devenir" → venir with "de". */
const FAMILIES: [RegExp, (inf: string, m: RegExpMatchArray) => Parts][] = [
  [/^(.*)venir$/, (_, m) => venir(m[1])],
  [/^(.*)tenir$/, (_, m) => venir(m[1], 't')],
  [/^(.*)prendre$/, (_, m) => prendre(m[1])],
  [/^(.*)mettre$/, (_, m) => mettre(m[1])],
  [/^(.*)battre$/, (_, m) => battre(m[1])],
  [/^(.*)connaître$/, (_, m) => aitre(`${m[1]}conn`, `${m[1]}connu`)],
  [/^(.*)paraître$/, (_, m) => aitre(`${m[1]}par`, `${m[1]}paru`)],
  [/^(.*(?:ouv|couv|off|souff))rir$/, (_, m) => vrir(`${m[1]}r`, `${m[1]}ert`)],
  [/^(?:re)?(?:partir|sortir|dormir|servir|sentir|mentir)$|^(?:res|con)sentir$|^endormir$/, (inf) => partir(inf)],
  [/^(.*(?:cond|constr|détr|prod|trad|réd|introd|séd|c))uire$/, (_, m) => uire(m[1])],
  [/^(.*)cevoir$/, (_, m) => cevoir(m[1])],
  [/^(.*)crire$/, (_, m) => crire(m[1])],
  [/^.*[aeo]indre$/, (inf) => ndre(inf)],
]

/** -ir verbs conjugated like finir (2nd group). */
const SECOND_GROUP = new Set(
  'accomplir agir applaudir atterrir avertir bâtir blanchir choisir définir démolir divertir éclaircir élargir embellir enrichir envahir établir finir fleurir fournir franchir garantir grandir grossir guérir investir jaillir maigrir mincir noircir nourrir obéir pâlir punir rafraîchir rajeunir ralentir réagir réfléchir remplir réjouir réunir réussir rougir saisir salir subir unir vieillir vomir'.split(' '),
)
/** -re verbs conjugated like vendre. */
const RE_REGULAR = /^(.*(?:and|end|ond|erd|ord|omp))re$/


function partsOf(verb: string): Parts | null {
  if (IRREGULAR[verb]) return { group: 3, ...IRREGULAR[verb] }
  for (const [re, make] of FAMILIES) {
    const m = verb.match(re)
    if (m) return { group: 3, ...make(verb, m) }
  }
  if (verb.endsWith('er')) return erParts(verb)
  if (SECOND_GROUP.has(verb)) {
    const s = verb.slice(0, -2)
    return { pres: end(s, ['is', 'is', 'it', 'issons', 'issez', 'issent']), fut: verb, pp: `${s}i`, group: 2 }
  }
  const re = verb.match(RE_REGULAR)
  if (re) {
    const s = re[1]
    // il rompt, interrompt; il vend, attend, perd.
    return { pres: [`${s}s`, `${s}s`, s.endsWith('p') ? `${s}t` : s, `${s}ons`, `${s}ez`, `${s}ent`], fut: `${s}r`, pp: `${s}u`, group: 3 }
  }
  return null
}

/* ---------- putting a verb together ---------- */

/** Verbs that take être in the passé composé (and every pronominal verb). */
const ETRE = new Set(
  'aller venir devenir revenir parvenir survenir intervenir arriver partir repartir sortir entrer rentrer rester tomber retomber monter remonter descendre redescendre naître mourir retourner décéder apparaître'.split(' '),
)
/** H aspiré: no elision (je hais). Every other h is mute (j'habite). */
const H_ASPIRE = /^h(?:aï|a[iï]r|urler|eurter|acher|anter|arceler|ausser|isser|uer|onte|ont)/
const elides = (w: string) => /^[aeiouàâäéèêëîïôöùûüœæ]/i.test(w) || (/^h/i.test(w) && !H_ASPIRE.test(w))

const SUBJECTS = ['je', 'tu', 'il/elle', 'nous', 'vous', 'ils/elles']
const SAID = ['je', 'tu', 'il', 'nous', 'vous', 'ils']
const REFLEXIVE = ['me', 'te', 'se', 'nous', 'vous', 'se']
const IMP_REFLEXIVE = ['toi', 'nous', 'vous']
const AUX = {
  avoir: ['ai', 'as', 'a', 'avons', 'avez', 'ont'],
  être: ['suis', 'es', 'est', 'sommes', 'êtes', 'sont'],
}

/** "me" + "assieds" → "m'assieds". */
const withReflexive = (p: number, rest: string) => {
  const r = REFLEXIVE[p]
  return r.endsWith('e') && elides(rest) ? `${r.slice(0, -1)}'${rest}` : `${r} ${rest}`
}

function subjectFor(p: number, form: string, que: boolean): { subject: string; sayAs: string } {
  let subject = SUBJECTS[p]
  let sayAs = SAID[p]
  if (p === 0 && elides(form)) subject = sayAs = "j'"
  if (que) {
    const q = /^[ie]/.test(sayAs) ? "qu'" : 'que '
    subject = q + subject
    sayAs = q + sayAs
  }
  return { subject, sayAs }
}

/** Splits "se lever" / "s'asseoir" into the verb and whether it is pronominal. */
export function splitPronominal(infinitive: string): { verb: string; pronominal: boolean } {
  const m = infinitive.match(/^(?:se\s+|s')(.+)$/)
  return m ? { verb: m[1], pronominal: true } : { verb: infinitive, pronominal: false }
}

/** The whole conjugation of a verb, or null when it isn't one this module knows. */
export function conjugateFr(infinitive: string): FrVerb | null {
  const { verb, pronominal } = splitPronominal(infinitive.trim())
  const parts = partsOf(verb)
  if (!parts) return null
  const aux: 'avoir' | 'être' = pronominal || ETRE.has(verb) ? 'être' : 'avoir'
  const impfStem = parts.impf ?? parts.pres[3]!.replace(/ons$/, '')
  const impfI = parts.impfI ?? impfStem
  const ilsStem = parts.pres[5]?.replace(/ent$/, '')
  const impersonal = parts.pres[0] === null

  const simple: Record<Exclude<FrTense, 'passeCompose' | 'imperatif'>, (string | null)[]> = {
    present: parts.pres,
    imparfait: [...end(impfStem, ['ais', 'ais', 'ait']), `${impfI}ions`, `${impfI}iez`, `${impfStem}aient`],
    futur: end(parts.fut, ['ai', 'as', 'a', 'ons', 'ez', 'ont']),
    conditionnel: end(parts.fut, ['ais', 'ais', 'ait', 'ions', 'iez', 'aient']),
    subjonctif: parts.subj ?? end(ilsStem!, ['e', 'es', 'e', '', '', 'ent']).map((f, p) => (p === 3 ? `${impfI}ions` : p === 4 ? `${impfI}iez` : f)),
  }
  if (impersonal) for (const t of ['imparfait', 'futur', 'conditionnel'] as const) simple[t] = simple[t].map((f, p) => (p === 2 ? f : null))

  const tenses = {} as Record<FrTense, FrForm[]>
  for (const [t, forms] of Object.entries(simple) as [FrTense, (string | null)[]][]) {
    tenses[t] = P6.filter((p) => forms[p]).map((p) => {
      const form = pronominal ? withReflexive(p, forms[p]!) : forms[p]!
      return { person: p, ...subjectFor(p, form, t === 'subjonctif'), form }
    })
  }

  // Passé composé: auxiliary + participle; with être the participle agrees: allé(e), allé(e)s.
  const agree = (p: number) => (aux === 'avoir' ? parts.pp : p < 3 ? `${parts.pp}(e)` : parts.pp.endsWith('s') ? `${parts.pp}(es)` : `${parts.pp}(e)s`)
  tenses.passeCompose = P6.filter((p) => !impersonal || p === 2).map((p) => {
    const a = `${AUX[aux][p]} ${agree(p)}`
    const form = pronominal ? withReflexive(p, a) : a
    return { person: p, ...subjectFor(p, form, false), form }
  })

  // Imperative: tu (an -er form loses its s: parle, ouvre, va), nous, vous.
  let imp = parts.imp === undefined ? [parts.pres[1]!.replace(/es$/, 'e'), parts.pres[3], parts.pres[4]] : parts.imp
  if (impersonal) imp = null
  tenses.imperatif = imp
    ? imp.flatMap((f, i) => (f ? [{ person: [1, 3, 4][i], subject: '', sayAs: '', form: pronominal ? `${f}-${IMP_REFLEXIVE[i]}` : f }] : []))
    : []

  // falloir, pleuvoir: only "il".
  if (impersonal) for (const forms of Object.values(tenses)) for (const f of forms) f.subject = f.subject.replace('il/elle', 'il')
  return { infinitive: infinitive.trim(), verb, group: parts.group ?? 3, aux, participle: parts.pp, pronominal, tenses }
}

/** "il/elle est allé(e)" as shown; `say` is the spoken version ("il est allé"). */
export function frLine(f: FrForm): { text: string; say: string } {
  const join = (s: string, form: string) => (!s ? form : s.endsWith("'") ? s + form : `${s} ${form}`)
  return { text: join(f.subject, f.form), say: join(f.sayAs, f.form.replace(/\((?:e|es)\)/g, '')) }
}

/** The answers accepted for a form: "suis allé(e)" accepts "suis allé", "suis allée" and "suis allé(e)". */
export function frAnswers(form: string): string[] {
  for (const [marker, options] of [
    ['(e)s', ['s', 'es']],
    ['(es)', ['', 'es']],
    ['(e)', ['', 'e']],
  ] as const) {
    if (form.includes(marker)) return [form, ...options.map((o) => form.replace(marker, o))]
  }
  return [form]
}
