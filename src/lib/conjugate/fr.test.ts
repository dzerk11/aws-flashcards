import { describe, expect, it } from 'vitest'
import { conjugateFr, frAnswers, frLine, type FrTense } from './fr'

const line = (inf: string, t: FrTense) => conjugateFr(inf)!.tenses[t].map((f) => frLine(f).text)

describe('conjugateFr', () => {
  it('regular -er verbs, with their spelling changes', () => {
    expect(line('parler', 'present')).toEqual(['je parle', 'tu parles', 'il/elle parle', 'nous parlons', 'vous parlez', 'ils/elles parlent'])
    expect(line('commencer', 'imparfait')).toEqual(['je commençais', 'tu commençais', 'il/elle commençait', 'nous commencions', 'vous commenciez', 'ils/elles commençaient'])
    expect(line('manger', 'present')[3]).toBe('nous mangeons')
    expect(line('acheter', 'futur')[0]).toBe("j'achèterai")
    expect(line('appeler', 'present')[5]).toBe('ils/elles appellent')
    expect(line('espérer', 'present')[0]).toBe("j'espère")
    expect(line('espérer', 'futur')[0]).toBe("j'espérerai")
    expect(line('nettoyer', 'futur')[3]).toBe('nous nettoierons')
    expect(line('envoyer', 'futur')[0]).toBe("j'enverrai")
  })

  it('finir, vendre and the irregular verbs', () => {
    expect(line('finir', 'present')[3]).toBe('nous finissons')
    expect(line('attendre', 'present')[2]).toBe('il/elle attend')
    expect(line('être', 'subjonctif')).toEqual(['que je sois', 'que tu sois', "qu'il/elle soit", 'que nous soyons', 'que vous soyez', "qu'ils/elles soient"])
    expect(line('aller', 'futur')[0]).toBe("j'irai")
    expect(line('faire', 'present')[4]).toBe('vous faites')
    expect(line('pouvoir', 'subjonctif')[0]).toBe('que je puisse')
    expect(line('devenir', 'present')[5]).toBe('ils/elles deviennent')
    expect(line('recevoir', 'present')[0]).toBe('je reçois')
    expect(line('boire', 'subjonctif')).toEqual(['que je boive', 'que tu boives', "qu'il/elle boive", 'que nous buvions', 'que vous buviez', "qu'ils/elles boivent"])
    expect(line('partir', 'present')[2]).toBe('il/elle part')
    expect(line('ouvrir', 'imperatif')).toEqual(['ouvre', 'ouvrons', 'ouvrez'])
    expect(line('connaître', 'present')[2]).toBe('il/elle connaît')
    expect(conjugateFr('pouvoir')!.tenses.imperatif).toEqual([])
  })

  it('passé composé with avoir or être, and pronominal verbs', () => {
    expect(line('manger', 'passeCompose')[0]).toBe("j'ai mangé")
    expect(line('aller', 'passeCompose')[3]).toBe('nous sommes allé(e)s')
    expect(line('se lever', 'present')).toEqual(['je me lève', 'tu te lèves', 'il/elle se lève', 'nous nous levons', 'vous vous levez', 'ils/elles se lèvent'])
    expect(line('se lever', 'passeCompose')[1]).toBe("tu t'es levé(e)")
    expect(line("s'asseoir", 'present')[0]).toBe("je m'assieds")
    expect(line("s'asseoir", 'passeCompose')[3]).toBe('nous nous sommes assis(es)')
    expect(line('se lever', 'imperatif')).toEqual(['lève-toi', 'levons-nous', 'levez-vous'])
  })

  it('impersonal verbs have only "il"', () => {
    expect(line('falloir', 'present')).toEqual(['il faut'])
    expect(line('falloir', 'passeCompose')).toEqual(['il a fallu'])
    expect(line('falloir', 'subjonctif')).toEqual(["qu'il faille"])
  })

  it('unknown verbs give null instead of a guess', () => {
    expect(conjugateFr('bouillir')).toBeNull()
    expect(conjugateFr('la mère')).toBeNull()
  })

  it('agreement marks are accepted either way, and not spoken', () => {
    expect(frAnswers('suis allé(e)')).toEqual(['suis allé(e)', 'suis allé', 'suis allée'])
    expect(frAnswers('sommes allé(e)s')).toEqual(['sommes allé(e)s', 'sommes allés', 'sommes allées'])
    expect(frAnswers('sommes assis(es)')).toEqual(['sommes assis(es)', 'sommes assis', 'sommes assises'])
    const f = conjugateFr('aller')!.tenses.passeCompose[3]
    expect(frLine(f).say).toBe('nous sommes allés')
  })
})
