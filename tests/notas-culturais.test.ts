import { describe, expect, it } from 'vitest'
import { MODULES } from '@/lib/curriculum'
import { EN_MODULES } from '@/lib/curriculum-en'

/**
 * As afirmações que já foram checadas, e o que a checagem achou.
 *
 * As notas culturais traziam cinco números que soavam bem e não se
 * sustentavam. Nenhum era invenção deliberada: são do tipo que circula
 * repetido, entra num texto e nunca mais é conferido. Num curso pago, cada um
 * deles custa o direito de ser levado a sério no resto da página — e o resto
 * da página é verdade.
 *
 * Este teste existe para que a pesquisa não se perca. Daqui a seis meses
 * alguém pode reescrever a nota da Globo e pôr "quarta maior do mundo" de
 * volta, de boa-fé, porque é o que se lê por aí. O teste diz que não.
 *
 * Cada entrada guarda O QUE foi afirmado, POR QUE caiu e o que ficou no
 * lugar. Se um dia uma delas voltar a ser verdade, a correção é apagar a
 * linha daqui — de propósito: assim alguém precisa olhar para a fonte antes.
 */

const PROIBIDAS: { trecho: string; porque: string }[] = [
  {
    trecho: "fourth-largest commercial TV network",
    porque:
      'A Globo é citada como SEGUNDA maior rede comercial do mundo, não quarta — e o ranking é por receita, de dado de ~2012, marcado com "citation needed" na própria Wikipédia. Ficou o que se sustenta: maior da América Latina e maior produtora de telenovelas do mundo.',
  },
  {
    trecho: "100 million viewers nightly",
    porque:
      'O RECORDE histórico de uma novela da Globo é ~50 milhões (Avenida Brasil, 2012); Pantanal fez 35,8 milhões por dia. "100 milhões por noite" é o dobro do recorde, toda noite. Ficou "audiences in the tens of millions".',
  },
  {
    trecho: "second-largest market for beauty products",
    porque:
      'O Brasil aparece em terceiro (ABIHPEC, 2024) ou quarto (Euromonitor), nunca em segundo. A frase ainda juntava produtos e cirurgia plástica num número só — e em cirurgia o Brasil é PRIMEIRO (ISAPS), ou seja, a mesma frase errava para baixo e para cima ao mesmo tempo.',
  },
  {
    trecho: "6th most spoken language",
    porque:
      'Depende da métrica: 5º por total de falantes, ~7º a 9º por nativos, conforme a fonte e o ano. Ficou "one of the ten most spoken", que é verdade em todas elas.',
  },
  {
    trecho: "260+ million native speakers",
    porque:
      '260 milhões é o total de falantes; os nativos são ~236 milhões. O número estava certo com o rótulo errado. Ficou "around 260 million speakers", sem "native".',
  },
  {
    trecho: "yellow VW Kombis",
    porque:
      'Nenhuma fonte sustenta Kombi amarela no Rio. O amarelo do Rio é o táxi. As Kombis faziam lotação informal, foram substituídas por micro-ônibus, e a produção acabou em 2013 — que é o que ficou escrito.',
  },
]

function todoOTexto(): string {
  const pedacos: string[] = []
  for (const mods of [MODULES, EN_MODULES]) {
    for (const mod of mods) {
      for (const unit of mod.units) {
        const c = (unit as { culture?: { title?: string; text?: string } }).culture
        if (c?.title) pedacos.push(c.title)
        if (c?.text) pedacos.push(c.text)
      }
    }
  }
  return pedacos.join('\n')
}

describe('as afirmações que já foram checadas e caíram', () => {
  const texto = todoOTexto()

  it('tem notas culturais para olhar', () => {
    // Se a forma dos dados mudar, o teste abaixo passaria vazio.
    expect(texto.length).toBeGreaterThan(10000)
  })

  for (const { trecho, porque } of PROIBIDAS) {
    it(`não volta a dizer "${trecho}"`, () => {
      expect(texto.includes(trecho), porque).toBe(false)
    })
  }
})

describe('o que ficou no lugar', () => {
  const texto = todoOTexto()

  it('mantém sobre a Globo só o que se sustenta', () => {
    expect(texto).toContain("Latin America's largest commercial TV network")
    expect(texto).toContain('biggest producer of telenovelas')
  })

  it('diz o número do português sem rótulo errado', () => {
    expect(texto).toContain('around 260 million speakers')
  })
})
