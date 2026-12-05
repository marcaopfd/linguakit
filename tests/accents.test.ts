import { readFileSync, readdirSync, statSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import {
  ACCENTS, DEFAULT_ACCENT, accentTag, courseLang, findAccent, isKnownAccent,
} from '@/lib/accents'
import { uiStrings } from '@/lib/ui-strings'

const ler = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8')

describe('courseLang', () => {
  it('reads the English course, and treats anything else as Portuguese', () => {
    expect(courseLang('en')).toBe('en')
    expect(courseLang('pt')).toBe('pt')
    expect(courseLang(null)).toBe('pt')
    expect(courseLang(undefined)).toBe('pt')
  })
})

describe('accentTag', () => {
  it('honours a choice that belongs to the course', () => {
    expect(accentTag('en', 'en-IE')).toBe('en-IE')
    expect(accentTag('en', 'en-AU')).toBe('en-AU')
    expect(accentTag('pt', 'pt-PT')).toBe('pt-PT')
  })

  it('falls back to the course default when nothing is chosen', () => {
    // Pinned to DEFAULT_ACCENT, not to a literal: the tag is a product
    // decision that moved once already (en-US → en-GB) and the point of this
    // test is the FALLBACK, not which accent is currently the default.
    expect(accentTag('en', null)).toBe(DEFAULT_ACCENT.en)
    expect(accentTag('pt', undefined)).toBe(DEFAULT_ACCENT.pt)
  })

  it('reads English in the spelling the course is written in', () => {
    /**
     * Esta é a decisão em si, e por isso tem teste próprio.
     *
     * O curso é britânico de ponta a ponta — tests/ingles-britanico.test.ts
     * guarda isso porque a resposta digitada é comparada letra a letra. A voz
     * padrão, porém, era americana: quem nunca abriu o seletor lia "colour" e
     * ouvia um americano lendo. Se alguém voltar o padrão para en-US sem
     * voltar o curso junto, este teste explica o que se perde.
     */
    expect(DEFAULT_ACCENT.en).toBe('en-GB')
  })

  it('refuses an accent from the other course', () => {
    // Otherwise a student who switched courses would hear Portuguese read by
    // an Australian voice, or English by a Brazilian one.
    expect(accentTag('pt', 'en-IE')).toBe(DEFAULT_ACCENT.pt)
    expect(accentTag('en', 'pt-PT')).toBe(DEFAULT_ACCENT.en)
  })

  it('ignores anything that is not an accent we offer', () => {
    expect(accentTag('en', 'en-ZZ')).toBe(DEFAULT_ACCENT.en)
    expect(accentTag('en', '')).toBe(DEFAULT_ACCENT.en)
    expect(accentTag('en', 'javascript:alert(1)')).toBe(DEFAULT_ACCENT.en)
  })
})

describe('isKnownAccent', () => {
  it('accepts every tag we offer and nothing else', () => {
    for (const accent of [...ACCENTS.en, ...ACCENTS.pt]) {
      expect(isKnownAccent(accent.tag), accent.tag).toBe(true)
    }
    expect(isKnownAccent('en-ZZ')).toBe(false)
    expect(isKnownAccent(null)).toBe(false)
    expect(isKnownAccent(42)).toBe(false)
    expect(isKnownAccent({ tag: 'en-IE' })).toBe(false)
  })
})

describe('the catalogue itself', () => {
  it('offers Ireland and Australia, which is the point of all this', () => {
    const tags = ACCENTS.en.map(a => a.tag)
    expect(tags).toContain('en-IE')
    expect(tags).toContain('en-AU')
  })

  it('gives each course a default that is in its own list', () => {
    for (const lang of ['en', 'pt'] as const) {
      expect(ACCENTS[lang].map(a => a.tag)).toContain(DEFAULT_ACCENT[lang])
    }
  })

  it('uses tags whose base matches the course they belong to', () => {
    for (const lang of ['en', 'pt'] as const) {
      for (const accent of ACCENTS[lang]) {
        expect(accent.tag.startsWith(lang + '-'), accent.tag).toBe(true)
      }
    }
  })

  it('never repeats a tag, which would render two identical buttons', () => {
    const all = [...ACCENTS.en, ...ACCENTS.pt].map(a => a.tag)
    expect(new Set(all).size).toBe(all.length)
  })

  it('labels every accent with a place and a flag', () => {
    for (const accent of [...ACCENTS.en, ...ACCENTS.pt]) {
      expect(accent.place.length, accent.tag).toBeGreaterThan(2)
      expect(accent.flag.length, accent.tag).toBeGreaterThan(0)
    }
  })

  it('finds an accent by tag, for showing what is chosen', () => {
    expect(findAccent('en-IE')?.place).toBe('Irlanda')
    expect(findAccent('pt-PT')?.place).toBe('Portugal')
    expect(findAccent('en-ZZ')).toBeUndefined()
  })
})

describe('o seletor de sotaque quando não há o que escolher', () => {
  // A página de vendas promete ouvir o curso "no sotaque do lugar para onde
  // você vai". Num aparelho com uma voz só, o seletor sumia calado: a pessoa
  // procurava o que lhe foi prometido, não achava, e concluía que o produto
  // não cumpre — sem saber que a falta é do aparelho.
  const fonte = ler('components/AccentPicker.tsx')

  it('não some calado quando o aparelho tem menos de dois sotaques', () => {
    expect(fonte).not.toMatch(/available\.length < 2\)\s*return null/)
    expect(fonte).toContain('accentNoSpeech')
    expect(fonte).toContain('accentOnlyOne')
  })

  it('as duas frases existem nos dois idiomas, e dizem o que fazer', () => {
    // `uiStrings(lang)` recebe o idioma ENSINADO e devolve o idioma que o
    // aluno lê — quem estuda inglês lê em português, e vice-versa.
    for (const lang of ['en', 'pt'] as const) {
      const t = uiStrings(lang)
      expect(t.accentNoSpeech.length, lang).toBeGreaterThan(40)
      expect(t.accentOnlyOne('Irlanda'), lang).toContain('Irlanda')
      // Ambas apontam uma saída: outro aparelho, ou outro navegador.
      expect(`${t.accentNoSpeech} ${t.accentOnlyOne('x')}`.toLowerCase(), lang)
        .toMatch(/chrome|outro|another/)
    }
  })
})

describe('o sotaque escolhido chega em TODO botão de ouvir', () => {
  /**
   * UM `lang="en-US"` NA PEDRA NO MEIO DAS MÚSICAS.
   *
   * A tela da música já recebe `sotaque` e já o entrega ao `useVoice` do
   * cabeçalho — mas o botão de ouvir do vocabulário pedia en-US fixo. Quem
   * escolheu o sotaque britânico, irlandês ou australiano porque vai morar
   * lá ouvia a frase da música em americano, na única tela do curso em que
   * o assunto É o jeito de falar.
   *
   * Todo o resto do projeto passa a variável. Esta era a exceção.
   */
  const arquivosDoAluno = (dir: string, achados: string[] = []): string[] => {
    for (const nome of readdirSync(join(__dirname, '..', dir))) {
      if (nome.startsWith('.') || nome === 'node_modules') continue
      const rel = `${dir}/${nome}`
      if (statSync(join(__dirname, '..', rel)).isDirectory()) arquivosDoAluno(rel, achados)
      else if (nome.endsWith('.tsx')) achados.push(rel)
    }
    return achados
  }

  it('nenhuma tela do portal escreve o sotaque na pedra', () => {
    const naPedra: string[] = []
    for (const arquivo of arquivosDoAluno('app/learn')) {
      const fonte = readFileSync(join(__dirname, '..', arquivo), 'utf8')
        .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, '')
      for (const achado of fonte.matchAll(/lang="(en|pt)-[A-Z]{2}"/g)) {
        naPedra.push(`${arquivo}: ${achado[0]}`)
      }
    }
    expect(naPedra, `\n${naPedra.join('\n')}\n`).toEqual([])
  })

  it('e a tela da música passa a variável que ela já tinha na mão', () => {
    const tela = readFileSync(join(__dirname, '..', 'app/learn/[studentId]/musicas/[videoId]/view.tsx'), 'utf8')
    expect(tela).toContain('<SpeakButton text={v.en} lang={sotaque}')
    // A variável existe e vem do aluno: sem isto a afirmação acima passaria
    // com um `sotaque` qualquer declarado ali do lado.
    expect(tela).toMatch(/sotaque/)
    expect(tela).toContain('useVoice(sotaque)')
  })
})
