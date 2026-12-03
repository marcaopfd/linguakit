import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import {
  VERSAO,
  devePerguntar,
  lerEstado,
  podeRastrear,
  registrar,
} from '@/lib/consentimento'

/**
 * O que não pode falhar: nada carrega antes do "sim".
 *
 * Esta é a única parte do site onde um erro quebra uma promessa publicada
 * numa página legal. Se o pixel carregar para quem recusou, a política de
 * privacidade passa a mentir — e ela foi reescrita justamente para parar de
 * mentir.
 */

describe('silêncio não é consentimento', () => {
  it('quem nunca respondeu não é rastreado', () => {
    expect(podeRastrear(lerEstado(null))).toBe(false)
    expect(podeRastrear(lerEstado(undefined))).toBe(false)
    expect(podeRastrear(lerEstado(''))).toBe(false)
  })

  it('quem recusou não é rastreado', () => {
    const guardado = JSON.stringify(registrar('recusado'))
    expect(lerEstado(guardado)).toBe('recusado')
    expect(podeRastrear(lerEstado(guardado))).toBe(false)
  })

  it('só o sim explícito abre', () => {
    const guardado = JSON.stringify(registrar('aceito'))
    expect(podeRastrear(lerEstado(guardado))).toBe(true)
  })

  it('lixo no armazenamento não vira consentimento', () => {
    // Na dúvida não rastreia: errar para este lado custa um dado, errar para
    // o outro custa a confiança de quem disse não.
    for (const lixo of ['{', 'null', '"aceito"', '[]', '{"resposta":"talvez"}', '{"resposta":true}']) {
      expect(podeRastrear(lerEstado(lixo)), lixo).toBe(false)
    }
  })

  it('um sim de versão antiga não vale para o que veio depois', () => {
    // O consentimento foi dado para o pixel do Meta. Se entrar outra
    // ferramenta, a versão sobe e a pergunta é refeita.
    const antigo = JSON.stringify({ resposta: 'aceito', versao: VERSAO - 1, em: new Date().toISOString() })
    expect(lerEstado(antigo)).toBe('nao-perguntado')
    expect(podeRastrear(lerEstado(antigo))).toBe(false)
  })

  it('o banner aparece só para quem não respondeu', () => {
    expect(devePerguntar('nao-perguntado')).toBe(true)
    expect(devePerguntar('aceito')).toBe(false)
    expect(devePerguntar('recusado')).toBe(false)
  })

  it('o registro guarda a data: consentimento sem data não prova nada', () => {
    const r = registrar('aceito', new Date('2026-11-29T12:00:00Z'))
    expect(r).toEqual({ resposta: 'aceito', versao: VERSAO, em: '2026-11-29T12:00:00.000Z' })
  })
})

const pixel = readFileSync(join(process.cwd(), 'components/PixelDoMeta.tsx'), 'utf-8')
const semComentarios = pixel
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .split('\n')
  .filter(l => !l.trim().startsWith('//'))
  .join('\n')

describe('o componente respeita a resposta', () => {
  it('o script só é renderizado atrás de podeRastrear', () => {
    // Carregar o script e "desligar" depois não serve: o navegador já teria
    // baixado de facebook.net, e só isso entrega o IP de quem não autorizou.
    //
    // O `<>` no meio apareceu quando o PageView das trocas de rota passou a
    // morar ao lado do init, dentro do MESMO guarda — que é onde ele tem que
    // estar: disparar PageView sem consentimento seria o mesmo vazamento
    // pela outra porta.
    expect(semComentarios).toMatch(/podeRastrear\(estado\)\s*&&\s*\(\s*(<>\s*)?<Script/)

    // E há um só: um segundo `<Script` em outro lugar do arquivo furaria o
    // guarda sem quebrar a expressão acima.
    expect((semComentarios.match(/<Script/g) ?? []).length).toBe(1)
  })

  it('o PageView das trocas de rota também está atrás do consentimento', () => {
    // Ele é um `track`, e `fbq.track` manda a URL da página para o Meta.
    const bloco = semComentarios.slice(semComentarios.indexOf('podeRastrear(estado) &&'))
    const fecha = bloco.indexOf('{devePerguntar(estado)')
    expect(bloco.slice(0, fecha)).toContain('<PageView caminho={caminho} />')
  })

  it('sem a variável de ambiente, não há script nem banner', () => {
    // Quem clona o repositório não deve ser perguntado sobre um rastreador
    // que não vai carregar.
    expect(semComentarios).toMatch(/if \(!ID \|\| !montado\) return null/)
  })

  it('recusar e aceitar têm o mesmo tamanho', () => {
    // Botão de recusa apagado ao lado de um aceitar grande é o padrão da
    // internet inteira e é consentimento viciado.
    const botoes = semComentarios.match(/flex: '1 1 140px', minHeight: 44/g) ?? []
    expect(botoes.length).toBe(2)
  })
})

describe('a política de privacidade conta a verdade', () => {
  const politica = readFileSync(join(process.cwd(), 'app/privacidade/page.tsx'), 'utf-8')

  it('não promete mais que não há rastreador', () => {
    // Era verdade até 29/11/2026 e deixou de ser. Uma política que descreve
    // a versão anterior do site é promessa quebrada.
    expect(politica).not.toContain('Não há nenhum rastreador no site')
    expect(politica).not.toContain('não há\n        banner de cookies aqui')
  })

  it('diz que existe pixel, que ele depende do sim, e como dizer não', () => {
    expect(politica).toContain('pixel do Facebook')
    expect(politica).toContain('só carrega se você aceitar')
    expect(politica).toMatch(/Para mudar de ideia/)
  })

  it('nomeia a base legal', () => {
    expect(politica).toContain('art. 7º, I')
  })

  it('avisa que a compra acontece fora e o pixel não a vê', () => {
    expect(politica).toContain('acontece no site da Kiwify')
  })
})
