import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { MODULES } from '@/lib/curriculum'
import { EN_MODULES } from '@/lib/curriculum-en'
import { TRILHAS } from '@/lib/trilhas'
import { chaveDaUnidade, proximaUnidade } from '@/lib/atalhos'
import { toCourseIndex } from '@/lib/curriculum-index'
import { semComentarios } from './sem-comentarios'

const ler = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8')

/**
 * O progresso só vale se ele for gravado onde a pessoa acha que foi.
 *
 * Três defeitos moravam aqui, e os três tinham a mesma cara: a tela dizia
 * que alguma coisa tinha acontecido e o banco não ficava sabendo.
 */

describe('terminar a prática marca a unidade', () => {
  const tela = semComentarios(ler('app/learn/[studentId]/praticar/[mod]/[unit]/view.tsx'))

  it('a tela de prática avisa o /api/progress', () => {
    /**
     * O LAÇO FECHADO, que é o motivo deste arquivo existir.
     *
     * "Praticar" é um dos atalhos da home, e ele aponta para
     * `proximaUnidade` — a primeira unidade que NÃO tem linha em
     * `StudentLesson`. A tela de prática gravava cada tentativa em
     * `/api/attempts` e nunca dizia que a unidade tinha acabado.
     *
     * Então quem entrava por esse atalho fazia o treino inteiro, acertava
     * tudo, voltava no dia seguinte — e o atalho mandava para a MESMA
     * unidade. Para sempre, sem nada na tela explicando por quê.
     */
    expect(tela).toContain("fetch('/api/progress'")
    expect(tela).toContain('if (!finished) return')
  })

  it('o atalho "Praticar" e o que a prática grava falam do mesmo par', () => {
    // Gravar `moduleId`/`unitIndex` diferentes do que o atalho pede deixaria
    // o laço fechado do mesmo jeito, só que mais difícil de enxergar.
    const bloco = tela.slice(tela.indexOf('if (!finished) return'))
    expect(bloco.slice(0, 400)).toContain('{ studentId, moduleId, unitIndex }')

    // E o par que o atalho usa é exatamente esse.
    const proxima = proximaUnidade(toCourseIndex(EN_MODULES), new Set<string>())
    expect(proxima).toBeTruthy()
    expect(ler('lib/atalhos.ts')).toContain("'/praticar/' + proxima.moduloId + '/' + proxima.unidadeIndice")
  })
})

describe('a barra de progresso não passa de 100%', () => {
  /**
   * `StudentLesson` guarda tudo na mesma tabela: as unidades do A1–C2 e as
   * lições das trilhas, que gravam `moduleId: 'viagem-6'` pela mesma rota.
   * A conta era `student.lessons.length` contra o total de unidades do
   * CURSO — então quem fazia as trilhas, ou seja quem paga, via a barra
   * estourar.
   */
  const contar = (
    modulos: { id: string; units: unknown[] }[],
    linhas: { moduleId: string; unitIndex: number }[],
  ) => {
    const feitas = new Set(linhas.map(l => chaveDaUnidade(l.moduleId, l.unitIndex)))
    return modulos.reduce(
      (s, m) => s + m.units.filter((_, i) => feitas.has(chaveDaUnidade(m.id, i))).length,
      0,
    )
  }

  it('lição de trilha não conta como unidade do curso', () => {
    const daTrilha = TRILHAS
      .filter(t => t.id !== 'geral')
      .flatMap(t => t.modulos)
      .flatMap(m => m.licoes.map((_, i) => ({ moduleId: m.id, unitIndex: i })))
    expect(daTrilha.length).toBeGreaterThan(20)
    expect(contar(EN_MODULES, daTrilha)).toBe(0)
  })

  it('nem com TUDO marcado a conta passa do total', () => {
    // Tudo: as unidades do curso de inglês, as do de português (que
    // compartilham "a1".."c2") e todas as lições de trilha, juntas.
    const tudo = [
      ...[...MODULES, ...EN_MODULES].flatMap(m => m.units.map((_, i) => ({ moduleId: m.id, unitIndex: i }))),
      ...TRILHAS.filter(t => t.id !== 'geral').flatMap(t => t.modulos)
        .flatMap(m => m.licoes.map((_, i) => ({ moduleId: m.id, unitIndex: i }))),
    ]
    const total = EN_MODULES.reduce((s, m) => s + m.units.length, 0)
    expect(contar(EN_MODULES, tudo)).toBe(total)
  })

  it('as duas telas que mostram a barra fazem essa conta', () => {
    // O painel do aluno e o do professor mostram o mesmo número e erravam
    // os dois do mesmo jeito.
    for (const tela of ['app/learn/[studentId]/view.tsx', 'app/students/[id]/view.tsx']) {
      const codigo = semComentarios(ler(tela))
      expect(codigo, tela).not.toContain('const totalDone = student.lessons.length')
      expect(codigo, tela).toContain('const totalDone = modules.reduce(')
    }
  })
})

describe('o certinho não some depois de aparecer', () => {
  const hook = semComentarios(ler('lib/use-progress.ts'))

  it('a leitura do servidor não apaga o que esta aba acabou de marcar', () => {
    // A pessoa termina a unidade, a tela navega, a tela nova pede a lista
    // inteira. Se a gravação ainda não bateu no banco, a resposta vem sem a
    // unidade de agora — e apagava o certinho na frente dela.
    expect(hook).toContain('marcadosAqui')
    expect(hook).toContain('[...new Set([...doServidor, ...daqui])]')
  })

  it('markDone diz se gravou, e a lição espera antes de sair', () => {
    expect(hook).toContain('Promise<boolean>')
    expect(semComentarios(ler('components/LessonPageView.tsx')))
      .toContain('await markDone(unitIndex)')
  })
})

describe('o botão vai para onde ele diz que vai', () => {
  const tela = ler('app/learn/[studentId]/trilha/[trilha]/[modulo]/[licao]/view.tsx')

  it('"Próxima lição" leva à próxima lição, e não à lista do módulo', () => {
    // Ele dizia "Próxima lição" e levava para a lista nos dois casos. Num
    // módulo de três lições, isso é mentira em duas de cada três.
    expect(tela).toContain("{ultima ? 'Terminar o módulo' : 'Próxima lição'}")
    expect(semComentarios(tela)).toContain('const destino = ultima ? base : `${base}/${posicao + 1}`')
  })
})

describe('o fio da conversa não escreve a mesma fala duas vezes', () => {
  const tela = semComentarios(ler('app/learn/[studentId]/conversa/[mod]/[unit]/view.tsx'))

  it('escrever no fio e falar em voz alta são efeitos separados', () => {
    /**
     * Eram um efeito só, com `[turnIndex, audio.ready, autoSpeak.auto]`, e
     * ele APENDAVA no fio. `audio.ready` vira verdadeiro sozinho quando o
     * navegador acaba de carregar as vozes — segundos depois da tela abrir —,
     * e o interruptor de som é do aluno. Qualquer um dos dois repetia o
     * mesmo turno, e a fala do personagem aparecia duas vezes, uma embaixo
     * da outra.
     */
    const escrever = tela.indexOf('turnosEscritos.current.add(turnIndex)')
    expect(escrever).toBeGreaterThan(0)
    const efeitoDeEscrever = tela.slice(escrever, tela.indexOf('}, [', escrever) + 20)
    expect(efeitoDeEscrever).toContain('}, [turnIndex])')
    expect(efeitoDeEscrever).not.toContain('audio.ready')
  })

  it('e escrever é à prova de rodar duas vezes', () => {
    // Porque roda: o React repete os efeitos na montagem em modo estrito.
    // Visto na tela antes da trava, com a primeira fala duplicada.
    expect(tela).toContain('turnosEscritos.current.has(turnIndex)')
    // E recomeçar limpa a trava, senão a conversa de novo ficaria muda.
    expect(tela).toContain('turnosEscritos.current = new Set()')
  })

  it('a resposta do personagem espera a fala do aluno acabar', () => {
    // `speak` começa com `cancelSpeech()`: a resposta entrava por cima e
    // cortava a frase do aluno na primeira sílaba. Ele acertava e não ouvia
    // o que tinha acertado.
    expect(tela).toContain('ultimaFala.current.then(')
    expect(tela).toContain('ultimaFala.current = speak(turn.options[index]')
  })
})

describe('o vídeo da cena não se desmonta ao ficar pronto', () => {
  it('`pronto` não está nas dependências do efeito que cria o player', () => {
    /**
     * Estava, e o efeito se mordia: `onReady` chamava `setPronto(true)`, o
     * efeito rodava de novo, a limpeza fazia `player.destroy()`, e o vídeo
     * que o aluno tinha acabado de ver carregar era montado outra vez. Um
     * pisca-pisca a cada cena, sempre no segundo em que ela ficava pronta.
     */
    const tela = semComentarios(ler('components/SceneClip.tsx'))
    expect(tela).toContain('}, [videoId, inicio, fim])')
    expect(tela).not.toContain('}, [videoId, inicio, fim, pronto])')
    // O temporizador de 8s lê o valor de agora por uma ref, que era o único
    // motivo de `pronto` estar na lista.
    expect(tela).toContain('!prontoRef.current')
  })
})

describe('o áudio automático da trilha toca em todo ditado, não só no primeiro', () => {
  it('é efeito, e `texto` está nas dependências', () => {
    // Era `useMemo` — efeito colateral durante a renderização — e sem
    // `texto`. Como o botão é o mesmo componente de um item para o outro,
    // o automático funcionava uma vez e calava a partir do segundo.
    const tela = semComentarios(ler('app/learn/[studentId]/trilha/[trilha]/[modulo]/[licao]/view.tsx'))
    expect(tela).toContain('useEffect(() => { if (auto && audio.ready) void tocar() }, [auto, audio.ready, texto])')
  })
})
