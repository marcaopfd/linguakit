'use client'

import Link from 'next/link'
import { Icon } from '@/components/Icon'
import { NavInferior } from '@/components/NavInferior'
import type { ModuleSummary } from '@/lib/curriculum-index'
import { levelTone } from '@/lib/levels'
import { caminhoDoModulo, type TrilhaResumo } from '@/lib/trilhas/resumo'
import { uiStrings } from '@/lib/ui-strings'

/**
 * Os módulos de cima para baixo, ligados por um fio.
 *
 * Nada fica escondido: o módulo que ainda não tem lição aparece igual aos
 * outros, com a meta escrita, e só não abre. A pessoa precisa ver o caminho
 * inteiro para saber onde está indo — esconder o que vem depois é o que faz
 * um curso parecer que acabou.
 */
export function MapaDaTrilha({ studentId, trilha, niveis, lessons, assinante, frasesNoKit, tarefasNaChegada }: {
  studentId: string
  trilha: TrilhaResumo
  /**
   * Quantas frases o kit de bolso tem. Contado no servidor: `tamanhoDoKit`
   * varre as lições inteiras, e chamá-lo daqui traria a trilha paga junto.
   */
  frasesNoKit: number
  /**
   * Quantas tarefas o Checklist da 1ª semana fora tem — zero nas trilhas que
   * não têm checklist. Contado no servidor pelo mesmo motivo do kit: a lista
   * é material do plano.
   */
  tarefasNaChegada: number
  niveis: ModuleSummary[]
  lessons: { moduleId: string; unitIndex: number }[]
  /** Quem não assina vê o cadeado do segundo módulo em diante. */
  assinante: boolean
}) {
  // No curso de inglês quem lê a interface é brasileiro.
  const t = uiStrings('en-US')
  const modulos = trilha.modulos
  const temKit = frasesNoKit > 0
  const tom = levelTone(trilha.tom)

  const unidadesPorModulo = new Map(niveis.map(n => [n.id, n.units.length]))
  const feitasEm = (id: string) => new Set(lessons.filter(l => l.moduleId === id).map(l => l.unitIndex)).size

  return (
    <div style={{ minHeight: '100dvh', background: 'var(--cream)' }}>
      <header style={{ background: 'var(--panel)', color: 'var(--on-panel)', padding: 'calc(1.5rem + env(safe-area-inset-top, 0px)) 1.25rem 1.6rem' }}>
        <Link
          href={`/learn/${studentId}`}
          style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, fontSize: 13, color: 'rgba(255,255,255,.5)', textDecoration: 'none' }}
        >
          ← {t.trilhaVoltar}
        </Link>
        <div style={{ fontSize: 30, marginTop: '.2rem' }}>{trilha.emoji}</div>
        <h1 style={{ fontFamily: 'var(--font-display), Bricolage Grotesque, sans-serif', fontSize: 25, fontWeight: 700, marginTop: '.25rem' }}>
          {trilha.nome}
        </h1>
        <p style={{ fontSize: 13.5, color: 'rgba(255,255,255,.6)', lineHeight: 1.5, marginTop: '.3rem' }}>
          {trilha.promessa}
        </p>
        <div style={{ fontSize: 12, color: 'rgba(255,255,255,.5)', marginTop: '.5rem' }}>{trilha.ritmo}</div>
      </header>

      <main style={{ maxWidth: 620, margin: '0 auto', padding: '1.25rem 1rem 0' }}>
        {/* O Kit de bolso e o Checklist, e quem os vê.

            O cartão do Kit era `temKit && assinante`: quem não paga não via
            NADA — nem que o Kit existe. É o contrário do que o resto desta
            tela faz, e o comentário logo abaixo diz isso com todas as letras
            ("nada fica escondido... esconder o que vem depois é o que faz um
            curso parecer que acabou"). O módulo 2 aparece com cadeado; o Kit,
            que é o material que a pessoa leva no bolso no dia da viagem, não
            aparecia.

            Agora aparece para os dois, e muda só o destino: quem assina baixa
            o PDF, quem não assina vai para a página do plano e lê o tamanho do
            que vem nele. Os PDFs continuam fechados nas rotas (402), então
            mostrar o cartão não abre nada. */}
        {temKit && (
          <CartaoDeMaterial
            assinante={assinante}
            icone="book"
            titulo={t.kitTitulo}
            sub={t.kitSub(frasesNoKit)}
            fechado={t.kitFechado}
            selo={t.kitSelo}
            href={`/api/pdf/trilha/${trilha.id}?s=${studentId}`}
            paraAssinar={`/learn/${studentId}/assinar`}
          />
        )}

        {/* Só a trilha de quem vai MORAR tem checklist de chegada: quem viaja
            duas semanas não abre conta no banco nem registra endereço. Quem
            tem é decidido no servidor (page.tsx), porque a lista de tarefas é
            conteúdo pago e não pode ser empacotada para o navegador. */}
        {tarefasNaChegada > 0 && (
          <CartaoDeMaterial
            assinante={assinante}
            icone="check"
            titulo={t.chegadaTitulo}
            sub={t.chegadaSub(tarefasNaChegada)}
            fechado={t.kitFechado}
            selo={t.kitSelo}
            href={`/api/pdf/chegada?s=${studentId}`}
            paraAssinar={`/learn/${studentId}/assinar`}
          />
        )}

        {modulos.map((mod, i) => {
          const total = unidadesPorModulo.get(mod.id) ?? mod.licoes.length
          const feitas = feitasEm(mod.id)
          const pronto = total > 0 && feitas >= total
          const href = caminhoDoModulo(studentId, trilha, mod)
          // A trilha Geral é de graça inteira; nas outras, o primeiro módulo
          // é a amostra e o resto é do plano.
          const fechado = trilha.id !== 'geral' && !assinante && mod.numero > 1

          const corpo = (
            <div style={{ display: 'flex', gap: '.85rem', alignItems: 'flex-start' }}>
              {/* A coluna do caminho: o número e o fio que liga ao próximo. */}
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', alignSelf: 'stretch', flexShrink: 0 }}>
                <div
                  style={{
                    width: 38, height: 38, borderRadius: '50%',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 15, fontWeight: 700,
                    background: pronto ? 'var(--accent)' : 'var(--surface)',
                    color: pronto ? 'var(--on-accent)' : 'var(--ink3)',
                    border: `2px solid ${pronto ? 'var(--accent)' : 'var(--border)'}`,
                  }}
                >
                  {pronto ? '✓' : mod.numero}
                </div>
                {i < modulos.length - 1 && (
                  <div style={{ flex: 1, width: 2, minHeight: 22, background: 'var(--border)', marginTop: 4 }} />
                )}
              </div>

              <div
                style={{
                  flex: 1, minWidth: 0, marginBottom: '.85rem',
                  background: 'var(--surface)', border: '1px solid var(--border)',
                  borderRadius: 14, padding: '.9rem 1rem',
                  opacity: href ? 1 : .72,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '.5rem', marginBottom: '.2rem' }}>
                  <span style={{ fontSize: 17 }}>{mod.emoji}</span>
                  <span style={{ flex: 1, minWidth: 0, fontSize: 15.5, fontWeight: 700, color: 'var(--ink)' }}>{mod.nome}</span>
                  {fechado && (
                    <span style={{ flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: '.25rem', background: 'var(--paper)', border: '1px solid var(--border)', borderRadius: 999, padding: '.15rem .5rem', fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.05em', color: 'var(--ink3)' }}>
                      <Icon name="key" size={11} /> Plano
                    </span>
                  )}
                </div>
                <p style={{ fontSize: 13, color: 'var(--ink2)', lineHeight: 1.5 }}>{mod.consegue}</p>

                {total > 0 ? (
                  <div style={{ marginTop: '.6rem' }}>
                    <div style={{ height: 5, background: 'var(--paper)', borderRadius: 3 }}>
                      <div style={{ height: 5, borderRadius: 3, background: 'var(--accent-dim)', width: `${Math.round((feitas / total) * 100)}%`, transition: 'width .4s' }} />
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--ink3)', marginTop: '.3rem' }}>{feitas}/{total}</div>
                  </div>
                ) : (
                  <div style={{ fontSize: 11.5, color: 'var(--ink3)', marginTop: '.5rem', fontStyle: 'italic' }}>
                    {t.trilhaEscrevendo}
                  </div>
                )}
              </div>
            </div>
          )

          return href
            ? <Link key={mod.id} href={href} style={{ display: 'block', textDecoration: 'none', color: 'inherit' }}>{corpo}</Link>
            : <div key={mod.id}>{corpo}</div>
        })}
      </main>

      <NavInferior studentId={studentId} trilha={trilha.id} t={t} />
    </div>
  )
}

/**
 * Um cartão de material para baixar — o Kit, a folha de um momento, o
 * checklist.
 *
 * Um componente só porque os dois cartões têm a MESMA regra de cadeado, e
 * essa regra é o conserto desta tela: o cartão existe para todo mundo, e o
 * que muda é o destino do link. Dois blocos copiados seriam duas chances de
 * um deles voltar a sumir para quem não paga.
 */
function CartaoDeMaterial({ assinante, icone, titulo, sub, fechado, selo, href, paraAssinar }: {
  assinante: boolean
  icone: 'book' | 'check'
  titulo: string
  sub: string
  fechado: string
  selo: string
  /** Onde o material está, para quem assina. */
  href: string
  /** Onde a pessoa lê o que vem no plano, para quem não assina. */
  paraAssinar: string
}) {
  return (
    <a
      href={assinante ? href : paraAssinar}
      style={{
        display: 'flex', alignItems: 'center', gap: '.75rem',
        background: 'var(--surface)', border: '1px solid var(--border)',
        borderRadius: 14, padding: '.85rem 1rem', marginBottom: '.7rem',
        textDecoration: 'none', color: 'inherit', minHeight: 60,
      }}
    >
      <span style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        width: 38, height: 38, borderRadius: 10, flexShrink: 0,
        background: assinante ? 'var(--accent)' : 'var(--paper)',
        color: assinante ? 'var(--on-accent)' : 'var(--ink3)',
      }}>
        <Icon name={assinante ? icone : 'key'} size={19} />
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: '.4rem' }}>
          <span style={{ fontSize: 14.5, fontWeight: 700 }}>{titulo}</span>
          {!assinante && (
            <span style={{ flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: '.25rem', background: 'var(--paper)', border: '1px solid var(--border)', borderRadius: 999, padding: '.15rem .5rem', fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.05em', color: 'var(--ink3)' }}>
              <Icon name="key" size={11} /> {selo}
            </span>
          )}
        </span>
        {/* O tamanho do material vai nos dois casos de propósito: é ele que
            diz o que está do outro lado do cadeado. */}
        <span style={{ display: 'block', fontSize: 12.5, color: 'var(--ink3)', marginTop: 1 }}>
          {assinante ? sub : `${sub} ${fechado}`}
        </span>
      </span>
      <span style={{ flexShrink: 0, color: 'var(--ink3)', fontSize: 16 }}>{assinante ? '↓' : '→'}</span>
    </a>
  )
}
