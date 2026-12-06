/*
 * O Checklist da Primeira Semana: as tarefas e as frases de quem acabou de
 * chegar. Produto pago, e por isso `server-only`.
 *
 * Sem a marca, só o nome do arquivo numa lista de teste separava este
 * conteúdo do bundle do navegador — e lista escrita à mão é lista que fica
 * para trás.
 */
import 'server-only'

import type { Trilha, TrilhaId } from './tipos'

/**
 * O Checklist da primeira semana fora.
 *
 * Não é uma lição: é a folha que a pessoa imprime, dobra e vai riscando. O
 * curso ensina a frase; esta folha diz EM QUE ORDEM as frases são usadas, que
 * é a parte que ninguém conta. A ordem importa porque as tarefas se travam
 * umas nas outras: sem número de telefone não se preenche formulário, sem
 * comprovante de endereço o banco não abre a conta, sem conta o trabalho não
 * paga.
 *
 * ─── A REGRA DE HONESTIDADE DESTA FOLHA ───────────────────────────────────
 *
 * Eu não sei em que país o aluno vai morar, e as regras não são as mesmas.
 * O número que a Irlanda chama de PPS o Reino Unido chama de National
 * Insurance e Portugal chama de NIF, e o que cada um exige muda com o ano,
 * com o visto e com o balcão.
 *
 * Então esta folha NÃO diz o que o país exige. Ela diz:
 *
 *   • a tarefa, em português;
 *   • por que ela vem antes da seguinte;
 *   • a frase em inglês que resolve o balcão — tirada do curso, não inventada;
 *   • e, quando o nome ou a regra mudam de país, um aviso de que mudam, com a
 *     instrução de confirmar na fonte oficial.
 *
 * Prometer "é assim que funciona" numa folha impressa é o tipo de erro que a
 * pessoa só descobre na fila, com o dia perdido. O teste
 * `tests/chegada.test.ts` cobra as duas metades disso: toda frase desta folha
 * tem de existir no conteúdo da trilha, e nenhum texto dela pode afirmar
 * exigência de país.
 */

export type ItemDaChegada = {
  id: string
  /** O que fazer, em português do Brasil. */
  tarefa: string
  /** Por que esta vem antes da próxima. É isto que a folha tem de novo. */
  porque: string
  /** A frase que resolve o balcão. Existe no conteúdo da trilha. */
  frase: string
  /** O módulo que ensina essa frase, para a pessoa voltar e treinar. */
  moduloId: string
  /** O que a pessoa anota à mão quando resolver (número, data, nome). */
  anote?: string
  /** O que muda de país para país. Vira aviso para confirmar na fonte. */
  varia?: string
}

export const ITENS_DA_CHEGADA: ItemDaChegada[] = [
  {
    id: 'chip',
    tarefa: 'Comprar um chip de telefone local',
    porque: 'Todo formulário, banco e anúncio de quarto pede um número de telefone do país. É a primeira peça porque tudo depois depende dela.',
    frase: 'I need a pay-as-you-go SIM card.',
    moduloId: 'morar-1',
    anote: 'Meu número:',
  },
  {
    id: 'endereco',
    tarefa: 'Guardar um comprovante de endereço',
    porque: 'É o documento que o banco e os órgãos pedem, e quem está em hostel ou quarto temporário não tem nenhum. Peça um por escrito a quem te hospeda, antes de precisar.',
    frase: 'I have proof of address here.',
    moduloId: 'morar-1',
    varia: 'O que serve como comprovante muda de país e de banco.',
  },
  {
    id: 'banco',
    tarefa: 'Abrir conta no banco',
    porque: 'Sem conta, o trabalho não tem onde depositar e o aluguel não tem de onde sair. Pergunte a tarifa mensal antes de assinar.',
    frase: 'Is there a monthly fee?',
    moduloId: 'morar-1',
    anote: 'Banco e agência:',
    varia: 'Os documentos pedidos mudam de país e de banco — confirme no site do banco antes de ir.',
  },
  {
    id: 'numero',
    tarefa: 'Pedir o número de contribuinte / seguro social',
    porque: 'É o que permite ser contratado e pagar imposto certo. Costuma ter fila e prazo, por isso entra na primeira semana e não na segunda.',
    frase: 'I need to apply for a PPS number.',
    moduloId: 'morar-1',
    anote: 'Meu número e a data do pedido:',
    varia: 'O nome e o processo mudam de país (PPS, National Insurance, NIF). Confirme no site oficial do país qual é o seu e como se pede.',
  },
  {
    id: 'formulario',
    tarefa: 'Não travar no formulário',
    porque: 'Formulário em inglês trava mais gente do que conversa em inglês. Perguntar o que um campo quer dizer é normal no balcão, e é mais rápido que errar e voltar.',
    frase: 'Could you help me fill in this form?',
    moduloId: 'morar-1',
  },
  {
    id: 'clinico',
    tarefa: 'Se registrar no clínico geral',
    porque: 'Em boa parte dos países é o clínico que abre a porta para qualquer especialista. Registrar-se com saúde é de minutos; doente, é de semanas.',
    frase: 'How soon can I be seen?',
    moduloId: 'morar-9',
    anote: 'Clínica e telefone:',
    varia: 'Como se registra e o que isso cobre mudam de país — confirme no serviço de saúde local.',
  },
  {
    id: 'escola',
    tarefa: 'Falar com a escola, se você veio com criança',
    porque: 'A matrícula tem prazo e lista de espera, e é a escola que diz o que falta de documento. Vale a ligação na primeira semana mesmo que a vaga seja para depois.',
    frase: 'What do I need to bring?',
    moduloId: 'morar-9',
    varia: 'Matrícula e prazos mudam de cidade.',
  },
  {
    id: 'moradia',
    tarefa: 'Procurar moradia para ficar',
    porque: 'O quarto temporário acaba, e os bons anúncios saem por telefone antes de sair na internet. As perguntas que importam são as contas e a caução.',
    frase: 'Are bills included?',
    moduloId: 'morar-2',
  },
  {
    id: 'caucao',
    tarefa: 'Pedir inventário e o que acontece com a caução',
    porque: 'A caução é o dinheiro que mais se perde na saída, por marca que já estava lá. Fotografar o que achou e pedir por escrito custa uma frase na entrada.',
    frase: 'Can we do an inventory before I move in?',
    moduloId: 'morar-2',
    anote: 'Valor da caução e data:',
    varia: 'A proteção legal da caução muda de país — pergunte onde a sua fica guardada e peça por escrito.',
  },
  {
    id: 'trabalho',
    tarefa: 'Mandar as primeiras candidaturas',
    porque: 'Resposta demora, então o e-mail sai antes de estar tudo resolvido. Currículo anexado e uma linha de assunto clara já colocam você na frente de quem só liga.',
    frase: 'Please find my CV attached.',
    moduloId: 'morar-3',
  },
]

/**
 * A frase que vale em todas as linhas acima.
 *
 * Ela está no curso e é a mais útil da folha: dita no começo da conversa,
 * muda o jeito que a pessoa do outro lado fala com você. Vem destacada no
 * rodapé em vez de virar um item com caixinha, porque não é tarefa que se
 * risca.
 */
export const FRASE_DO_BALCAO = 'Sorry, my English is still basic — could you speak a bit slower?'

/**
 * De quem é esta folha.
 *
 * Só de quem vai MORAR. Quem viaja duas semanas não abre conta no banco, não
 * registra endereço e não pede número de contribuinte — oferecer a folha na
 * trilha de Viagem seria prometer uma coisa e entregar outra.
 */
export const TRILHA_DO_CHECKLIST: TrilhaId = 'morar-fora'

/** Quantas tarefas a folha tem numa trilha. Zero em quem não tem folha. */
export function tarefasDaChegada(trilhaId: string): number {
  return trilhaId === TRILHA_DO_CHECKLIST ? ITENS_DA_CHEGADA.length : 0
}

/** Toda frase que a folha usa, para o teste conferir contra o conteúdo. */
export function frasesDoChecklist(): string[] {
  return [...ITENS_DA_CHEGADA.map(i => i.frase), FRASE_DO_BALCAO]
}

/** As frases em inglês que existem de verdade numa trilha. */
export function frasesEscritas(trilha: Trilha): Set<string> {
  const todas = new Set<string>()
  for (const modulo of trilha.modulos) {
    for (const licao of modulo.licoes) {
      for (const bloco of licao.blocos) {
        if (bloco.tipo === 'frases') bloco.frases.forEach(f => todas.add(f.en))
      }
    }
  }
  return todas
}
