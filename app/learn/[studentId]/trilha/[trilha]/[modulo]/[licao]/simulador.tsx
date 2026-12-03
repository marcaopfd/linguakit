'use client'

import { useMemo, useState } from 'react'
import { Caramelo } from '@/components/Caramelo'
import { SpeakButton, useVoice } from '@/components/SpeakButton'
import { girar, giroPorChave } from '@/lib/girar'
import { ehMissao, estrelas, estrelasPorEstrategia, precoApos, type Opcao, type Simulacao } from '@/lib/trilhas/simulacoes-regras'
import { botaoPrincipal } from './view'

/**
 * A conversa com o vendedor.
 *
 * Ele tem um preço mínimo e não o fura. Cada escolha do aluno derruba o preço
 * de acordo com a estratégia usada — ou não derruba nada, quando a frase foi
 * uma exigência. No fim o aluno vê quanto pagou, quanto era a meta, que
 * estratégias usou e como teria dito melhor as frases fracas.
 */
export function Simulador({ sim, lang, audio, onSeguir }: {
  /**
   * A conversa, entregue pelo servidor.
   *
   * Antes esta tela recebia só o `simulacaoId` e buscava o resto com
   * `simulacaoPorId` — o que trazia as SEIS simulações pagas para dentro do
   * JavaScript de qualquer visitante, com cada resposta do vendedor e cada
   * "como teria soado melhor". Agora chega uma, e só depois de `podeAbrir`.
   *
   * Indefinida quando o bloco foi retirado da lição por falta de plano: a
   * tela segue adiante em vez de quebrar.
   */
  sim: Simulacao | undefined
  lang: string
  audio: ReturnType<typeof useVoice>
  onSeguir: () => void
}) {
  const [turno, setTurno] = useState(0)
  const [escolhidas, setEscolhidas] = useState<Opcao[]>([])
  const [acabou, setAcabou] = useState(false)
  const [ajuda, setAjuda] = useState(false)
  /**
   * A jogada que acabou de ser feita, esperando o "Continuar".
   *
   * Antes não existia, e era o maior defeito da conversa: `escolher` passava
   * direto para o turno seguinte, então `resposta` e `respostaPt` — a REAÇÃO
   * do personagem, escrita à mão para cada uma das opções — nunca apareciam
   * na tela. O aluno escolhia uma frase e o vendedor não respondia nada.
   *
   * No "sair andando" era pior: é a jogada mais forte do jogo, ele chama a
   * pessoa de volta com o preço mínimo, e o aluno só via o preço cair na tela
   * final sem entender por quê.
   */
  const [reagindo, setReagindo] = useState<Opcao | null>(null)

  /**
   * As opções giradas.
   *
   * Medido antes: em 15 dos 19 turnos a melhor jogada era o PRIMEIRO botão.
   * Quem tocasse sempre no primeiro fechava o negócio pelo melhor preço sem
   * ler inglês nenhum — e a conversa, que é o produto pago, virava um botão.
   *
   * Giro e não sorteio, pela razão de `lib/girar.ts`: a ordem relativa fica
   * de pé. E a semente é o texto da fala do personagem, então o mesmo turno
   * gira sempre igual — a pessoa que refaz a conversa reencontra a tela que
   * conhece, em vez de um baralho novo.
   */
  const giradas = useMemo(() => {
    if (!sim) return []
    return sim.turnos.map(t => girar(t.opcoes, giroPorChave(t.fala, t.opcoes.length)))
  }, [sim])

  if (!sim) return <button onClick={onSeguir} className="lk-alto" style={botaoPrincipal()}>Continuar</button>

  const preco = precoApos(sim, escolhidas.map(o => o.corta))
  const atual = sim.turnos[turno]

  function escolher(o: Opcao) {
    if (!sim) return
    // O preço anda na hora — é o placar, e ele tem de reagir ao toque. A
    // conversa é que espera o "Continuar".
    setEscolhidas(e => [...e, o])
    setAjuda(false)
    setReagindo(o)
  }

  /** Depois de ler a reação: próximo turno, ou o fim. */
  function seguirDaReacao() {
    if (!sim || !reagindo) return
    const o = reagindo
    setReagindo(null)
    if (o.saiEmbora || o.fecha || turno >= sim.turnos.length - 1) { setAcabou(true); return }
    setTurno(t => t + 1)
  }

  if (acabou) {
    const saiu = escolhidas[escolhidas.length - 1]?.saiEmbora
    const final = saiu ? sim.precoMinimo : preco
    const estrategias = escolhidas.map(o => o.estrategia).filter(Boolean) as string[]
    const porMissao = ehMissao(sim)
    const nota = porMissao ? estrelasPorEstrategia(sim, estrategias.length) : estrelas(sim, final)
    const bateu = porMissao ? nota >= 2 : final <= sim.meta
    const melhores = escolhidas.filter(o => o.melhor)

    return (
      <div className="lk-card" style={{ textAlign: 'center' }}>
        <div style={{ display: 'flex', justifyContent: 'center', color: 'var(--ink)' }}>
          <Caramelo mood={bateu ? 'happy' : 'sad'} size={68} />
        </div>
        <div style={{ fontSize: 26, letterSpacing: '.1em', marginTop: '.2rem' }}>
          {'★'.repeat(nota)}<span style={{ color: 'var(--border)' }}>{'★'.repeat(3 - nota)}</span>
        </div>
        <h3 style={{ fontFamily: 'var(--font-display), Bricolage Grotesque, sans-serif', fontSize: 21, fontWeight: 700, marginTop: '.4rem' }}>
          {porMissao
            ? bateu ? 'Você se saiu bem' : 'Dava para ir melhor'
            : `Você pagou ${final} ${sim.moeda}`}
        </h3>
        <p style={{ fontSize: 13.5, color: 'var(--ink3)', marginTop: '.2rem' }}>
          {porMissao
            ? `${estrategias.length} de ${sim.precisaDe ?? sim.turnos.length} jogadas certas`
            : `Meta: ${sim.meta} ${sim.moeda} ${bateu ? '✅' : '— ficou acima'}`}
        </p>

        {estrategias.length > 0 && (
          <div style={{ marginTop: '1rem', textAlign: 'left', background: 'var(--ok-bg)', border: '1px solid var(--ok-border)', borderRadius: 12, padding: '.8rem .9rem' }}>
            <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.07em', color: 'var(--ok-ink)', marginBottom: '.35rem' }}>
              O que você usou
            </div>
            {estrategias.map((e, i) => (
              <div key={i} style={{ fontSize: 13.5, color: 'var(--ink)', lineHeight: 1.6 }}>• {e}</div>
            ))}
          </div>
        )}

        {melhores.length > 0 && (
          <div style={{ marginTop: '.7rem', textAlign: 'left', background: 'var(--note-bg)', border: '1px solid var(--note-border)', borderRadius: 12, padding: '.8rem .9rem' }}>
            <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.07em', color: 'var(--note-ink)', marginBottom: '.35rem' }}>
              Daria para dizer melhor
            </div>
            {melhores.map((o, i) => (
              <div key={i} style={{ fontSize: 13, color: 'var(--note-ink)', lineHeight: 1.6, marginBottom: '.3rem' }}>
                <s>{o.en}</s><br />→ <strong>{o.melhor}</strong>
              </div>
            ))}
          </div>
        )}

        <button onClick={onSeguir} className="lk-alto" style={botaoPrincipal()}>Continuar</button>
      </div>
    )
  }

  return (
    <div>
      <div className="lk-card" style={{ padding: '.9rem 1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '.75rem' }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 14.5, fontWeight: 700 }}>{sim.personagem}</div>
            <div style={{ fontSize: 12, color: 'var(--ink3)', lineHeight: 1.4 }}>{sim.papel}</div>
          </div>
          {!ehMissao(sim) && (
            <div style={{ flexShrink: 0, textAlign: 'right' }}>
              <div style={{ fontSize: 10.5, textTransform: 'uppercase', letterSpacing: '.07em', color: 'var(--ink3)' }}>na mesa</div>
              <div style={{ fontFamily: 'var(--font-display), Bricolage Grotesque, sans-serif', fontSize: 20, fontWeight: 700 }}>{preco}</div>
            </div>
          )}
        </div>
        <div style={{ marginTop: '.6rem', fontSize: 12.5, color: 'var(--ink2)', background: 'var(--paper)', borderRadius: 10, padding: '.55rem .7rem' }}>
          🎯 {sim.missao}
        </div>
      </div>

      {/* A conversa até aqui: o que o aluno disse e o que ele respondeu. */}
      {escolhidas.map((o, i) => (
        <div key={i}>
          <MinhaFala opcao={o} />
          <EleResponde
            nome={sim.personagem}
            opcao={o}
            lang={lang}
            audio={audio}
            /* O preço COMO ESTAVA depois daquela jogada, e não o de agora:
               um balão lá de cima tem de continuar dizendo o número que foi
               dito naquela hora. */
            preco={o.saiEmbora ? sim.precoMinimo : precoApos(sim, escolhidas.slice(0, i + 1).map(e => e.corta))}
          />
        </div>
      ))}

      {/* O que ele diz agora — só enquanto não há reação na tela. */}
      {!reagindo && (
      <div style={{ display: 'flex', gap: '.6rem', margin: '1rem 0', alignItems: 'flex-start' }}>
        <div style={{ width: 36, height: 36, borderRadius: '50%', flexShrink: 0, background: 'var(--panel)', color: 'var(--on-panel)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, fontWeight: 700 }}>
          {sim.personagem[0]}
        </div>
        <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '4px 16px 16px 16px', padding: '.8rem .95rem', flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '.5rem' }}>
            <div style={{ flex: 1, fontSize: 15.5, lineHeight: 1.45 }}>{atual.fala}</div>
            <SpeakButton text={atual.fala} lang={lang} voice={audio.voice} ready={audio.ready} listen="Ouvir" />
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--ink3)', marginTop: '.35rem' }}>{atual.falaPt}</div>
        </div>
      </div>
      )}

      {reagindo ? (
        <button onClick={seguirDaReacao} className="lk-alto" style={botaoPrincipal()}>
          {reagindo.saiEmbora ? 'Voltar e fechar' : 'Continuar'}
        </button>
      ) : (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '.5rem' }}>
        {giradas[turno].map(({ item: o }) => (
          <button
            key={o.en}
            onClick={() => escolher(o)}
            style={{
              textAlign: 'left', minHeight: 56, padding: '.8rem 1rem', borderRadius: 14,
              border: '1.5px solid var(--border)', background: 'var(--surface)',
              fontFamily: 'inherit', cursor: 'pointer',
            }}
          >
            <span style={{ display: 'block', fontSize: 15, color: 'var(--ink)' }}>{o.en}</span>
            {ajuda && <span style={{ display: 'block', fontSize: 12.5, color: 'var(--ink3)', marginTop: 2 }}>{o.pt}</span>}
          </button>
        ))}
      </div>
      )}

      {!reagindo && (
      <button
        onClick={() => setAjuda(a => !a)}
        style={{ width: '100%', marginTop: '.8rem', minHeight: 44, borderRadius: 10, border: '1px dashed var(--border)', background: 'transparent', color: 'var(--ink3)', fontSize: 13, fontFamily: 'inherit', cursor: 'pointer' }}
      >
        {ajuda ? 'Esconder a tradução' : 'Me ajuda — mostrar o que cada uma quer dizer'}
      </button>
      )}
    </div>
  )
}

/**
 * Põe o preço de verdade dentro da fala.
 *
 * O PROBLEMA QUE ISTO RESOLVE: as respostas do personagem traziam o número
 * escrito à mão — "Look, 610, very last" —, e aquele 610 só era verdade num
 * caminho. Quem chegasse ao mesmo turno por outra sequência de escolhas via
 * o vendedor dizer 610 com 670 no placar ao lado. Cinco falas estavam
 * erradas em TODOS os caminhos possíveis, e as outras acertavam só num.
 *
 * O número de quarto do hotel ("Room 402") não é preço e continua escrito à
 * mão, que é o motivo de isto ser um marcador explícito e não uma troca de
 * qualquer número que apareça na frase.
 */
function comPreco(texto: string, preco: number): string {
  return texto.replace(/\{preco\}/g, String(preco))
}

/** O balão do aluno, à direita. */
function MinhaFala({ opcao }: { opcao: Opcao }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'flex-end', margin: '1rem 0 .4rem' }}>
      <div style={{ background: 'var(--panel)', color: 'var(--on-panel)', borderRadius: '16px 4px 16px 16px', padding: '.7rem .9rem', maxWidth: '85%' }}>
        <div style={{ fontSize: 15, lineHeight: 1.45 }}>{opcao.en}</div>
        <div style={{ fontSize: 12, opacity: .7, marginTop: '.2rem' }}>{opcao.pt}</div>
      </div>
    </div>
  )
}

/**
 * A reação do personagem.
 *
 * Com o botão de ouvir, e esta é a razão principal de ela existir na tela: é
 * a única fala da conversa que responde ao que o ALUNO escolheu dizer, e
 * ouvi-la é metade do exercício.
 */
function EleResponde({ nome, opcao, lang, audio, preco }: {
  nome: string
  opcao: Opcao
  lang: string
  audio: ReturnType<typeof useVoice>
  preco: number
}) {
  const diz = comPreco(opcao.resposta, preco)
  const dizPt = comPreco(opcao.respostaPt, preco)
  return (
    <div style={{ display: 'flex', gap: '.6rem', alignItems: 'flex-start' }}>
      <div style={{ width: 36, height: 36, borderRadius: '50%', flexShrink: 0, background: 'var(--panel)', color: 'var(--on-panel)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, fontWeight: 700 }}>
        {nome[0]}
      </div>
      <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '4px 16px 16px 16px', padding: '.8rem .95rem', flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '.5rem' }}>
          <div style={{ flex: 1, fontSize: 15.5, lineHeight: 1.45 }}>{diz}</div>
          <SpeakButton text={diz} lang={lang} voice={audio.voice} ready={audio.ready} listen="Ouvir" />
        </div>
        <div style={{ fontSize: 12.5, color: 'var(--ink3)', marginTop: '.35rem' }}>{dizPt}</div>
      </div>
    </div>
  )
}
