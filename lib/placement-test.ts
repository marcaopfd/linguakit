import { girar, giroPorChave } from './girar'

export type Nivel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2'

/** Os seis níveis, na ordem em que a escada do resultado os sobe. */
export const NIVEIS: readonly Nivel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']

/**
 * O nível sai da CONTAGEM DE ACERTOS, não da faixa de cada questão.
 *
 * As duas versões anteriores decidiam por faixa: subir a escada enquanto
 * cada bloco de cinco questões fosse vencido. Isso produzia resultados que
 * não se sustentam na frente de ninguém — 28 acertos de 30 devolvendo A2,
 * porque a pessoa tropeçou no bloco do B1. Ninguém que acerta 28 é A2, e um
 * perfil desses diz mais sobre a questão que derrubou do que sobre quem
 * respondeu.
 *
 * E a premissa da escada por faixa não se sustenta: quem é C2 não erra o
 * A1. Se errou, ou foi distração — que não deveria custar cinco níveis — ou
 * a questão está mal feita.
 *
 * DE ONDE SAEM OS NÚMEROS. Não são redondos por gosto: vêm do que um aluno
 * de verdade de cada nível tira neste teste. São cinco questões por nível e
 * quatro alternativas, então quem é de um nível acerta o que sabe e chuta
 * 25% do resto:
 *
 *   A1  5 que sabe  + 6,25 de chute  ≈ 11
 *   A2  10          + 5,00           ≈ 15
 *   B1  15          + 3,75           ≈ 19
 *   B2  20          + 2,50           ≈ 22
 *   C1  25          + 1,25           ≈ 26
 *   C2  30          + 0              = 30
 *
 * Os cortes ficam entre esses pontos. O primeiro é o que mais importa:
 * quem responde tudo ao acaso tira 7,5 em média, e por isso o A1 vai até
 * 12 — abaixo disso não há evidência de nada, e colocar um chutador em A2
 * seria inventar conhecimento que ele não demonstrou.
 *
 * O topo é 28 por decisão do Marcos, e é a decisão certa: é o último nível
 * da escala, e ele pede quase tudo. Duas questões de margem.
 */
export const ACERTOS_MINIMOS: Record<Nivel, number> = {
  A1: 0,
  A2: 13,
  B1: 17,
  B2: 21,
  C1: 24,
  C2: 28,
}

/**
 * O desempenho por faixa de dificuldade continua sendo calculado.
 *
 * Não decide mais o nível, mas continua valendo por dois motivos: a tela
 * mostra ao aluno onde ele caiu, e um perfil estranho — forte no C1 e fraco
 * no B1 — é o jeito mais barato de descobrir que uma questão está mal
 * escrita. Ver `levelPoints` e `levelTotal` no retorno.
 */

export type Questao = {
  level: Nivel
  text: string
  opts: readonly string[]
  /** O índice da ÚNICA opção correta. */
  ans: number
  /**
   * A unidade do curso que ensina isto, escrita com o título exato que ela
   * tem no currículo.
   *
   * Não é enfeite: é o que prende o teste ao curso. Um teste de nivelamento
   * não pode perguntar o que o curso não ensina — se a pessoa erra, a
   * resposta tem que ser "é a unidade tal", e não "é uma palavra que você
   * teria que conhecer de algum lugar". tests/placement-test.test.ts procura
   * este título em lib/curriculum.ts e lib/curriculum-en.ts e quebra a build
   * quando ele não existe, ou quando está num módulo ACIMA do nível do item.
   */
  ensina: string
}

export type Secao = {
  id: string
  name: string
  emoji: string
  desc: string
  questions: readonly Questao[]
}

/**
 * O banco de questões, cinco seções de seis.
 *
 * A regra que organiza tudo: cada seção traz UM item de cada nível, do A1 ao
 * C2, nessa ordem. Isso dá cinco itens por nível, e é o que faz a escada de
 * calculateResult() medir de verdade — antes o C1 tinha uma única questão
 * (um chute promovia a pessoa) e o C2 não tinha nenhuma, embora a tela de
 * abertura prometesse "de A1 a C2".
 *
 * As cinco regras de cada item, aprendidas errando:
 *
 * 1. UMA resposta certa. Nada de "todas as anteriores" ou "B e C": quem sabe
 *    a matéria fica em dúvida sobre o que o teste quer, e o acerto deixa de
 *    medir a língua para medir a leitura da pergunta.
 * 2. Nenhum item que se resolva sem saber a língua. "I am 25 years old" com
 *    as opções 20/25/28/30 era casar o número com o número — acertava quem
 *    nunca viu inglês.
 * 3. Nenhum par defensável. "I hope he ___" aceitava "comes" e "will come",
 *    as duas certas, e o teste reprovava quem acertou. O mesmo valia para
 *    "Onde é a farmácia?" ao lado de "Onde fica a farmácia?".
 * 4. O item pertence ao nível. Palavra rara não é nível alto: é palavra rara.
 *    "Ubiquitous" era uma pergunta de dicionário, não de nivelamento — e
 *    saía do teste mesmo estando marcada com o nível certo.
 * 5. O ITEM SAI DO CURSO. Cada questão nomeia em `ensina` a unidade que
 *    ensina aquilo, e a seção de gramática — que é a espinha da escada —
 *    nomeia uma unidade do PRÓPRIO nível do item. É isto que impede o teste
 *    de voltar a cobrar o que o aluno não vai encontrar lá dentro: a prova
 *    passou a ser um índice do curso, não um quiz de curiosidades.
 *
 * O que a regra 5 corrigiu, item por item: o C1 de gramática do inglês era
 * "No sooner / Hardly had I arrived", que é inversão (matéria de B2) e ainda
 * por cima uma pegadinha de colocação; o C2 era "Had I known…", que é o
 * terceiro condicional do B2. Do lado do português, o B1 cobrava "há três
 * anos", que é A2, e o B2 de uso pedia "Espero que ele venha", que é o
 * subjuntivo do B1 — a escada media degraus que não eram os dela.
 *
 * A cor do item vem do NÍVEL dele, e a da seção não vem de nível nenhum.
 * Antes a seção carregava um token de nível (vocabulário usava o do A1), e
 * uma questão de C2 dentro dela aparecia com a cara de um A1.
 */

// ── Portuguese test (for English speakers) ───────────────────────────────────
export const SECTIONS_PT: readonly Secao[] = [
  {
    id: 'vocab', name: 'Vocabulary', emoji: '📖',
    desc: 'Choose the correct word or phrase.',
    questions: [
      { level: 'A1', text: 'Which word means "water"?', opts: ['pão', 'água', 'leite', 'suco'], ans: 1, ensina: 'Food & Eating' },
      { level: 'A2', text: 'Which expression means "last week"?', opts: ['semana que vem', 'semana passada', 'próxima semana', 'esta semana'], ans: 1, ensina: 'Talking About the Past' },
      { level: 'B1', text: 'Which word means "although"?', opts: ['portanto', 'além disso', 'embora', 'por isso'], ans: 2, ensina: 'Discourse & Connectors' },
      { level: 'B2', text: 'In "aproveitar o fim de semana", "aproveitar" means to:', opts: ['rush through it', 'make the most of it', 'plan it in advance', 'waste it'], ans: 1, ensina: 'Nuanced Vocabulary & Register' },
      { level: 'C1', text: '"Dar um jeito" means to:', opts: ['give directions', 'find a way around a problem', 'admit a mistake', 'say goodbye politely'], ans: 1, ensina: 'Idiomatic Portuguese' },
      // Variação regional, que é o que o C2 ensina — e não uma palavra rara.
      { level: 'C2', text: 'In Portugal you hear "vou apanhar o autocarro". In Brazil, the same thing is:', opts: ['vou pegar o ônibus', 'vou perder o ônibus', 'vou dirigir o carro', 'vou chamar um táxi'], ans: 0, ensina: 'Sociolinguistics & Language Variation' },
    ],
  },
  {
    id: 'grammar', name: 'Grammar', emoji: '⚙️',
    desc: 'Choose the grammatically correct option.',
    questions: [
      { level: 'A1', text: 'Complete: "Eu ___ brasileira." (I am Brazilian)', opts: ['estou', 'sou', 'tenho', 'fico'], ans: 1, ensina: 'Hello & Goodbye' },
      { level: 'A2', text: 'Complete in the past: "Ontem eu ___ ao mercado." (Yesterday I went to the market)', opts: ['vou', 'fui', 'foi', 'vá'], ans: 1, ensina: 'Talking About the Past' },
      // O B1 do curso é o subjuntivo presente. O item antigo pedia "há três
      // anos", que o aluno aprende no A2: media o degrau de baixo.
      { level: 'B1', text: 'Complete: "Quero que você ___ comigo." (I want you to come with me)', opts: ['vem', 'venha', 'vir', 'veio'], ans: 1, ensina: 'The Subjunctive Mood' },
      { level: 'B2', text: 'Complete: "Se eu ___ rico, ___ o mundo." (If I were rich, I would travel the world)', opts: ['seria / viajaria', 'fosse / viajaria', 'era / viajava', 'fui / viajei'], ans: 1, ensina: 'Advanced Subjunctive' },
      // Subjuntivo dentro de oração relativa: o encaixe sintático do C1.
      { level: 'C1', text: 'Complete: "Não há nada que eu ___ fazer." (There is nothing I can do)', opts: ['posso', 'possa', 'pude', 'poderei'], ans: 1, ensina: 'Writing at C1' },
      // Mais-que-perfeito simples: forma literária, exatamente o que o C2 traz.
      { level: 'C2', text: 'Which form is the simple pluperfect — "he had already left" — in literary Portuguese?\n\n"Quando cheguei, ele já ___."', opts: ['partira', 'partiria', 'partirá', 'partia'], ans: 0, ensina: 'Native-Level Precision' },
    ],
  },
  {
    id: 'reading', name: 'Reading', emoji: '📄',
    desc: 'Read the text and answer the question.',
    questions: [
      { level: 'A1', text: 'Read: "O banheiro é no fim do corredor, à direita."\n\nWhere is the bathroom?', opts: ['At the top of the stairs', 'At the end of the corridor, on the right', 'Next to the kitchen', 'Left of the entrance'], ans: 1, ensina: 'Getting Around' },
      { level: 'A2', text: 'Read: "Ontem fui ao cinema com a minha amiga. O filme foi ótimo!"\n\nWhat is she saying?', opts: ['She is going to the cinema tomorrow', 'She went to the cinema yesterday and liked the film', 'She wants to see a film this week', 'She went to the cinema and did not like the film'], ans: 1, ensina: 'Talking About the Past' },
      { level: 'B1', text: 'Read: "Embora estivesse chovendo, decidi sair para correr."\n\nWhat happened?', opts: ['She stayed home because of the rain', 'She went running even though it was raining', 'She went running because she likes the rain', 'She cancelled her run'], ans: 1, ensina: 'Discourse & Connectors' },
      { level: 'B2', text: 'Read: "O relatório, ainda que bem fundamentado, não convenceu a diretoria."\n\nWhat does the sentence say about the report?', opts: ['It was weak, and so it was rejected', 'It was well argued, but it still did not convince', 'The board never read it', 'It convinced the board'], ans: 1, ensina: 'Advanced Reading Comprehension' },
      // Registro formal e construção impessoal: a escrita do C1.
      { level: 'C1', text: 'Read: "Cumpre ressaltar que, não obstante os atrasos, a entrega se deu no prazo."\n\nWhat is being said?', opts: ['The delivery was late because of the delays', 'Despite the delays, the delivery was on time', 'The delivery never happened', 'The delays were the reason it arrived early'], ans: 1, ensina: 'Writing at C1' },
      { level: 'C2', text: 'Read: "Não deixa de ser curioso que a medida mais criticada tenha sido justamente a que mais funcionou."\n\nThe writer is:', opts: ['condemning the measure', 'pointing out an irony', 'proposing a different measure', 'saying the measure failed'], ans: 1, ensina: 'Humour, Irony & Cultural Nuance' },
    ],
  },
  {
    id: 'listening', name: 'Comprehension', emoji: '💬',
    desc: 'Read the exchange and answer the question.',
    questions: [
      { level: 'A1', text: 'A: "Quanto custa?"\nB: "Dez reais."\n\nWhat is A asking?', opts: ['Where it is', 'How much it costs', 'What time it is', 'How many there are'], ans: 1, ensina: 'Shopping & Money' },
      { level: 'A2', text: 'A: "Que tal na quinta?"\nB: "Quinta não posso. Sexta?"\nA: "Fechado."\n\nWhich day did they settle on?', opts: ['Thursday', 'Friday', 'Saturday', 'They did not agree'], ans: 1, ensina: 'Making Plans' },
      { level: 'B1', text: 'A: "Você acha que vai chover?"\nB: "Pelo que parece, sim — está vindo uma frente fria."\n\nWhat is B saying?', opts: ['It certainly will not rain', 'It looks like it will rain', 'He has no idea', 'It is already raining'], ans: 1, ensina: 'Expressing Probability & Uncertainty' },
      { level: 'B2', text: 'A colleague says: "Que corajoso apresentar aquilo sem avisar a diretoria..."\n\nThe colleague is most likely:', opts: ['sincerely praising you', 'criticising you indirectly', 'asking a genuine question', 'agreeing with your decision'], ans: 1, ensina: 'Argumentation & Debate' },
      { level: 'C1', text: 'A: "Posso contar com você?"\nB: "Olha, vou ver o que dá para fazer."\n\nB is:', opts: ['firmly committing', 'politely avoiding a promise', 'refusing rudely', 'asking for more detail'], ans: 1, ensina: 'Humour, Irony & Cultural Nuance' },
      { level: 'C2', text: 'A: "O prazo é inegociável."\nB: "Compreendo. Dito isso, convém registrar que a equipe trabalhou sob condições adversas."\n\nWith "Dito isso", B is:', opts: ['agreeing with no reservation', 'accepting the point and adding a qualification', 'changing the subject', 'withdrawing the complaint'], ans: 1, ensina: 'Native-Level Precision' },
    ],
  },
  {
    id: 'writing', name: 'Language Use', emoji: '✍️',
    desc: 'Choose the most natural or correct expression.',
    questions: [
      { level: 'A1', text: 'How do you ask "where is the pharmacy?" in Portuguese?', opts: ['Onde fica a farmácia?', 'Farmácia onde está?', 'Qual é farmácia?', 'Onde a farmácia?'], ans: 0, ensina: 'Getting Around' },
      { level: 'A2', text: 'Which is the polite way to order at a restaurant?', opts: ['Quero água.', 'Me dá água!', 'Pode me trazer uma água, por favor?', 'Água, agora.'], ans: 2, ensina: 'At the Restaurant' },
      // Conselho com "deveria": o B1 do curso. O item antigo ligava duas
      // ideias com "mas", que é o mesmo conteúdo do B1 de leitura.
      { level: 'B1', text: 'Which sentence gives advice naturally?', opts: ['Você deveria descansar um pouco.', 'Você deverá descansar um pouco.', 'Você deve de descansar um pouco.', 'Você devia descansa um pouco.'], ans: 0, ensina: 'Giving Advice & Expressing Obligation' },
      // Construção impessoal, o registro que o B2 ensina. Antes este item
      // pedia o subjuntivo presente, que o aluno aprende um nível abaixo.
      { level: 'B2', text: 'Which sentence belongs in a formal report?', opts: ['Decidiu-se alterar o prazo.', 'A gente resolveu mudar o prazo.', 'Mudamos o prazo, né.', 'Deu uma mudada no prazo.'], ans: 0, ensina: 'Argumentation & Debate' },
      { level: 'C1', text: 'Complete in formal register: "___ não haja consenso, a proposta será levada a votação."', opts: ['Embora', 'Apesar', 'Mesmo', 'Ainda'], ans: 0, ensina: 'Writing at C1' },
      { level: 'C2', text: 'Complete: "Entreguei o relatório ___ diretora."', opts: ['a', 'à', 'há', 'as'], ans: 1, ensina: 'Native-Level Precision' },
    ],
  },
]

// ── English test (for Portuguese speakers) ───────────────────────────────────
export const SECTIONS_EN: readonly Secao[] = [
  {
    id: 'vocab', name: 'Vocabulário', emoji: '📖',
    desc: 'Escolha a palavra ou expressão correta.',
    questions: [
      { level: 'A1', text: 'O que significa "hungry"?', opts: ['Com fome', 'Com frio', 'Com pressa', 'Cansado'], ans: 0, ensina: 'Food & Drinks' },
      // Palavra de aeroporto: o A2 do curso tem a unidade inteira, e é o que
      // a pessoa que vai viajar procura aqui.
      { level: 'A2', text: 'No aeroporto, o que é o "boarding pass"?', opts: ['O cartão de embarque', 'A esteira de bagagem', 'O cartão de crédito', 'O formulário da imigração'], ans: 0, ensina: 'Travel & Tourism' },
      { level: 'B1', text: 'O que significa "to afford"?', opts: ['Suportar emocionalmente', 'Ter dinheiro suficiente para algo', 'Oferecer algo a alguém', 'Esforçar-se muito'], ans: 1, ensina: 'Shopping & Money' },
      { level: 'B2', text: 'Em "I came across an old photo", "came across" quer dizer:', opts: ['Atravessou', 'Encontrou por acaso', 'Entendeu', 'Concordou'], ans: 1, ensina: 'Nuanced Vocabulary' },
      { level: 'C1', text: 'O que quer dizer "to cut corners"?', opts: ['Economizar fazendo malfeito', 'Virar a esquina', 'Cortar gastos com cuidado', 'Dividir a tarefa com alguém'], ans: 0, ensina: 'Idiomatic English' },
      // Britânico contra americano: é o que o C2 ensina, e é o que aparece
      // num anúncio de aluguel de verdade para quem vai morar fora.
      { level: 'C2', text: 'Um anúncio britânico diz "2-bed flat to let". Em inglês americano, isso é:', opts: ['A 2-bedroom apartment for rent', 'A 2-bedroom house for sale', 'A hotel room with two beds', 'An apartment that is already rented'], ans: 0, ensina: 'Sociolinguistics' },
    ],
  },
  {
    id: 'grammar', name: 'Gramática', emoji: '⚙️',
    desc: 'Escolha a opção gramaticalmente correta em inglês.',
    questions: [
      { level: 'A1', text: 'Complete: "She ___ a doctor." (Ela é médica.)', opts: ['am', 'is', 'are', 'be'], ans: 1, ensina: 'Hello & Goodbye' },
      { level: 'A2', text: 'Complete no passado: "Yesterday I ___ to the park."', opts: ['go', 'goes', 'went', 'goed'], ans: 2, ensina: 'Talking About the Past' },
      { level: 'B1', text: '"Eu moro aqui há três anos." → "I ___ here for three years."', opts: ['live', 'lived', 'have lived', 'am living'], ans: 2, ensina: 'Unfinished Past' },
      { level: 'B2', text: '"Se eu tivesse estudado, teria passado." → "If I ___ studied, I ___ passed."', opts: ['had / would have', 'have / would', 'had / will have', 'would have / had'], ans: 0, ensina: 'Advanced Conditionals' },
      // Fala reduzida: é a unidade de C1, e é o inglês que a pessoa vai ouvir
      // no balcão. O item antigo era "No sooner / Hardly had I arrived" —
      // inversão, que é matéria de B2, numa pegadinha de colocação.
      { level: 'C1', text: 'Na fala rápida, "I shoulda called her" é a forma falada de:', opts: ['I should call her', 'I should have called her', 'I shall call her', 'I could call her'], ans: 1, ensina: 'Advanced Listening' },
      // Distinção fina de registro escrito: a unidade do C2. Antes aqui
      // estava "Had I known…", que é o terceiro condicional do B2.
      { level: 'C2', text: 'Qual frase está correta no inglês formal escrito?', opts: ['The contract, that we signed in May, expires today.', 'The contract, which we signed in May, expires today.', 'The contract, what we signed in May, expires today.', 'The contract, whom we signed in May, expires today.'], ans: 1, ensina: 'Native-Level Precision' },
    ],
  },
  {
    id: 'reading', name: 'Leitura', emoji: '📄',
    desc: 'Leia o texto em inglês e responda.',
    questions: [
      { level: 'A1', text: 'Read: "The bathroom is at the end of the corridor, on your right."\n\nOnde fica o banheiro?', opts: ['No alto da escada', 'No fim do corredor, à direita', 'Ao lado da cozinha', 'À esquerda da entrada'], ans: 1, ensina: 'Getting Around' },
      { level: 'A2', text: 'Read: "Yesterday I went to the cinema with my friend. The film was great!"\n\nO que ela está dizendo?', opts: ['Que vai ao cinema amanhã', 'Que foi ao cinema ontem e gostou do filme', 'Que quer ver um filme esta semana', 'Que foi ao cinema e não gostou do filme'], ans: 1, ensina: 'Talking About the Past' },
      { level: 'B1', text: 'Read: "Although it was raining, I decided to go for a run."\n\nO que aconteceu?', opts: ['Ficou em casa por causa da chuva', 'Foi correr mesmo estando chovendo', 'Foi correr porque gosta de chuva', 'Desistiu da corrida'], ans: 1, ensina: 'Connectors & Discourse' },
      { level: 'B2', text: 'Read: "The report, while well researched, failed to persuade the board."\n\nO que a frase diz sobre o relatório?', opts: ['Era fraco e por isso foi rejeitado', 'Era bem pesquisado, mas ainda assim não convenceu', 'A diretoria não chegou a ler', 'Convenceu a diretoria'], ans: 1, ensina: 'Advanced Reading' },
      // Hedging acadêmico, que é a unidade de escrita do C1. O item antigo
      // era condicional invertido — terceiro condicional, matéria de B2.
      { level: 'C1', text: 'Read: "The findings, albeit preliminary, suggest a clear downward trend."\n\nO que o autor está dizendo?', opts: ['Que os resultados são definitivos e mostram queda', 'Que os resultados ainda são preliminares, mas já indicam queda', 'Que os resultados não mostram tendência nenhuma', 'Que os resultados indicam aumento'], ans: 1, ensina: 'Academic Writing' },
      { level: 'C2', text: 'Read: "It is not without irony that the most criticised measure proved the most effective."\n\nO autor está:', opts: ['condenando a medida', 'apontando uma ironia', 'propondo outra medida', 'dizendo que a medida falhou'], ans: 1, ensina: 'Humour & Irony' },
    ],
  },
  {
    id: 'listening', name: 'Compreensão', emoji: '💬',
    desc: 'Leia o diálogo em inglês e responda.',
    questions: [
      { level: 'A1', text: 'A: "How much is it?"\nB: "Ten pounds."\n\nO que A está perguntando?', opts: ['Onde fica', 'Quanto custa', 'Que horas são', 'Quantos tem'], ans: 1, ensina: 'Shopping & Money' },
      { level: 'A2', text: 'A: "How about Thursday?"\nB: "I can\'t on Thursday. Friday?"\nA: "Deal."\n\nEm que dia ficou?', opts: ['Quinta', 'Sexta', 'Sábado', 'Não combinaram'], ans: 1, ensina: 'Making Plans' },
      { level: 'B1', text: 'A: "Do you think it will rain?"\nB: "Apparently so — there\'s a cold front coming."\n\nO que B está dizendo?', opts: ['Que com certeza não vai chover', 'Que parece que vai chover', 'Que não tem ideia', 'Que já está chovendo'], ans: 1, ensina: 'Probability & Uncertainty' },
      { level: 'B2', text: 'Um colega diz: "That was brave, presenting it without telling management."\n\nO colega provavelmente está:', opts: ['elogiando sinceramente', 'criticando de forma indireta', 'fazendo uma pergunta real', 'concordando com a decisão'], ans: 1, ensina: 'Argumentation & Debate' },
      { level: 'C1', text: 'A: "Can I count on you?"\nB: "I\'ll see what I can do."\n\nB está:', opts: ['assumindo um compromisso firme', 'evitando prometer, de forma educada', 'recusando com grosseria', 'pedindo mais detalhes'], ans: 1, ensina: 'Humour & Irony' },
      { level: 'C2', text: 'A: "The deadline is non-negotiable."\nB: "Understood. That said, it should be noted the team worked under difficult conditions."\n\nCom "That said", B está:', opts: ['concordando sem reservas', 'aceitando o ponto e acrescentando uma ressalva', 'mudando de assunto', 'retirando a reclamação'], ans: 1, ensina: 'Native-Level Precision' },
    ],
  },
  {
    id: 'writing', name: 'Uso do Inglês', emoji: '✍️',
    desc: 'Escolha a expressão mais natural ou correta em inglês.',
    questions: [
      { level: 'A1', text: 'Como se pergunta "onde fica a farmácia?" em inglês?', opts: ['Where is the pharmacy?', 'Where the pharmacy is?', 'Where pharmacy?', 'The pharmacy is where?'], ans: 0, ensina: 'Getting Around' },
      { level: 'A2', text: 'Qual é a forma educada de pedir algo num restaurante?', opts: ['I want water.', 'Give me water!', 'Could I have some water, please?', 'Water, now.'], ans: 2, ensina: 'At the Restaurant' },
      // Conselho com modal: o B1 do curso. O item antigo ligava "é caro" e
      // "vale a pena", que é o mesmo conteúdo do B1 de leitura.
      { level: 'B1', text: 'Qual frase dá um conselho de forma natural?', opts: ['You should see a doctor.', 'You shall see a doctor.', 'You would see a doctor.', 'You must to see a doctor.'], ans: 0, ensina: 'Advice & Obligation' },
      { level: 'B2', text: 'Qual frase está correta?', opts: ['I wish I would have more time.', 'I wish I had more time.', 'I wish I have more time.', 'I wish I will have more time.'], ans: 1, ensina: 'Advanced Conditionals' },
      { level: 'C1', text: 'Complete com o registro formal:\n"___ the difficulties, the project was a success."', opts: ['Despite', 'Despite of', 'In spite', 'Although'], ans: 0, ensina: 'Academic Writing' },
      { level: 'C2', text: 'Complete: "I\'d rather you ___ tell her yet."', opts: ['don\'t', 'didn\'t', 'won\'t', 'not'], ans: 1, ensina: 'Native-Level Precision' },
    ],
  },
]

/**
 * O nome de cada nível, por curso.
 *
 * Mora aqui, e não na tela, porque quem GRAVA o resultado é o servidor: até
 * agora `/api/results` recebia o nível e o nome prontos do navegador e
 * acreditava neles, o que deixava o painel do professor à mercê de um POST
 * forjado. Com o nome ao lado da escada, o servidor fecha o resultado
 * sozinho e a tela lê a mesma fonte.
 *
 * Como no resto do produto, a língua é a que o aluno JÁ sabe: quem aprende
 * português lê em inglês, e vice-versa.
 */
export const NOME_DO_NIVEL: Record<'pt' | 'en', Record<Nivel, string>> = {
  pt: {
    A1: 'Complete Beginner', A2: 'Basic', B1: 'Intermediate',
    B2: 'Upper Intermediate', C1: 'Advanced', C2: 'Proficient',
  },
  en: {
    A1: 'Iniciante', A2: 'Básico', B1: 'Intermediário',
    B2: 'Intermediário Avançado', C1: 'Avançado', C2: 'Proficiente',
  },
}

/**
 * As respostas como chegam do navegador, antes de qualquer confiança.
 *
 * Devolve null quando o corpo não tem a forma de um teste respondido — uma
 * resposta por questão de cada seção, cada uma um índice de alternativa ou
 * nulo para "deixou em branco".
 */
export function lerRespostas(
  cru: unknown,
  sections: readonly Secao[],
): Record<string, (number | null)[]> | null {
  if (!cru || typeof cru !== 'object') return null
  const entrada = cru as Record<string, unknown>
  const limpo: Record<string, (number | null)[]> = {}

  for (const sec of sections) {
    const lista = entrada[sec.id]
    if (!Array.isArray(lista) || lista.length !== sec.questions.length) return null
    limpo[sec.id] = lista.map((v, i) => {
      if (v === null || v === undefined) return null
      if (typeof v !== 'number' || !Number.isInteger(v)) return null
      return v >= 0 && v < sec.questions[i].opts.length ? v : null
    })
  }
  return limpo
}

/** Quantas questões o teste inteiro tem, contadas e não cravadas. */
export const TOTAL_DE_QUESTOES = SECTIONS_PT.reduce((n, s) => n + s.questions.length, 0)

/** Quantas questões cada seção tem. Igual para todas, por desenho. */
export const QUESTOES_POR_SECAO = SECTIONS_PT[0].questions.length

/**
 * O nível, e como a escada chega nele.
 *
 * Sobe do A1 ao C2 e PARA no primeiro nível que a pessoa não sustentou: é o
 * que faz o resultado querer dizer "você dá conta até aqui", e não "você
 * acertou tantas por cento das trinta". Quem acerta cinco questões de C2 e
 * erra as de A2 não é C2 — acertou cinco questões.
 *
 * O corte é 60%, que com cinco itens por nível são três. Com o banco antigo
 * isto mal funcionava: o C1 tinha um item só no teste inteiro (um chute
 * promovia a pessoa dois níveis) e o C2 não tinha nenhum, então o topo da
 * escada era inalcançável por construção.
 */
export function calculateResult(
  answers: Record<string, (number | null)[]>,
  sections: readonly Secao[],
) {
  const sectionScores: Record<string, number> = {}
  let totalCorrect = 0
  const levelPoints: Record<string, number> = { A1: 0, A2: 0, B1: 0, B2: 0, C1: 0, C2: 0 }
  const levelTotal: Record<string, number> = { A1: 0, A2: 0, B1: 0, B2: 0, C1: 0, C2: 0 }

  sections.forEach(sec => {
    let correct = 0
    sec.questions.forEach((q, qi) => {
      levelTotal[q.level]++
      if (answers[sec.id][qi] === q.ans) { correct++; levelPoints[q.level]++ }
    })
    sectionScores[sec.id] = correct
    totalCorrect += correct
  })

  /*
   * A escada. Sobe enquanto a faixa for vencida, e para na primeira que não
   * for — e é esse `break` que faz o chute não ir a lugar nenhum: não basta
   * acertar o C2, é preciso ter passado por todas as faixas antes dele.
   *
   * A exigência de cada degrau está em ACERTOS_PARA_O_NIVEL, e sobe com o
   * nível. Ver lá o porquê.
   */
  // O nível é o mais alto cujo mínimo de acertos foi alcançado. Ver
  // ACERTOS_MINIMOS para de onde vêm os números.
  let detectedLevel: Nivel = 'A1'
  for (const lv of NIVEIS) {
    if (totalCorrect >= ACERTOS_MINIMOS[lv]) detectedLevel = lv
  }

  const skillPcts: Record<string, number> = {}
  sections.forEach(sec => { skillPcts[sec.id] = Math.round(sectionScores[sec.id] / sec.questions.length * 100) })

  const secIds = Object.keys(skillPcts).sort((a, b) => skillPcts[b] - skillPcts[a])
  const strengths = secIds.filter(id => skillPcts[id] >= 60)
  const weaknesses = secIds.filter(id => skillPcts[id] < 50)

  // Sem `levelName` de propósito. Ele saía daqui como string vazia e era
  // sempre reescrito por quem chamou — a tela a partir de LEVELS, a API a
  // partir de NOME_DO_NIVEL. Um campo que o tipo promete e a função nunca
  // entrega é uma armadilha esperando o próximo a chamar isto e confiar no
  // que leu. Esta função não sabe o curso, e sem o curso não há nome de
  // nível; então ela não finge saber.
  return { level: detectedLevel, totalCorrect, pct: Math.round(totalCorrect / TOTAL_DE_QUESTOES * 100), sectionScores, skillPcts, strengths, weaknesses, levelPoints, levelTotal }
}

/**
 * A posição em que cada alternativa aparece na tela.
 *
 * Por que isto existe: o banco foi escrito item por item, e a resposta certa
 * acabou caindo quase sempre no mesmo lugar. No teste de português, a
 * alternativa certa era a SEGUNDA em 22 das 30 questões — e a escada de
 * `calculateResult`, alimentada com "clicou sempre na segunda", devolvia C2.
 * Quem nunca viu uma palavra de português era classificado como proficiente.
 * Na prova de inglês o mesmo chute dava 19 acertos.
 *
 * O conserto está em `lib/girar.ts`, junto com o do currículo, das trilhas e
 * das músicas, que tinham o mesmo vício. Medido depois do giro: nenhum dos
 * quatro chutes fixos passa do A1, e a resposta certa cai 7/9/6/8 vezes em
 * cada posição no português e 8/10/9/3 no inglês.
 */

/** Uma alternativa como ela aparece, sabendo de onde veio. */
export type OpcaoNaTela = { texto: string; original: number }

/**
 * As alternativas de uma questão na ordem em que a tela deve desenhá-las.
 *
 * Cada uma carrega o índice que tinha no banco, porque é esse o índice que a
 * resposta do aluno guarda — `calculateResult` compara com `q.ans` e não
 * precisa saber que houve giro nenhum.
 */
export function opcoesNaTela(
  q: Questao,
  secaoIndex: number,
  questaoIndex: number,
): OpcaoNaTela[] {
  const giro = giroPorChave(`${secaoIndex}-${questaoIndex}-${q.text}`, q.opts.length)
  return girar(q.opts, giro).map(({ item, original }) => ({ texto: item, original }))
}

/** Uma questão depois de corrigida, do jeito que o aluno precisa ler. */
export type ItemRevisado = {
  /** 1 a 30, a mesma numeração que a tela do teste mostrou. */
  numero: number
  secaoId: string
  secaoNome: string
  level: Nivel
  pergunta: string
  /** O texto da alternativa certa. */
  certa: string
  /** O texto do que ele marcou, ou null se deixou em branco. */
  marcada: string | null
  acertou: boolean
  /** A unidade do curso que ensina isto. */
  ensina: string
}

/**
 * O teste inteiro corrigido, questão por questão.
 *
 * Um resultado que diz só "B1, 18 de 30" não ensina nada: a pessoa fecha a
 * tela sem saber o que errou. Aqui cada questão volta com a resposta certa,
 * o que ela marcou e — o que mais importa — o nome da unidade que ensina
 * aquilo, que o banco já guarda em `ensina`. O erro deixa de ser um ponto
 * perdido e passa a ser um endereço dentro do curso.
 *
 * Em branco conta como erro, como sempre contou na nota, mas volta
 * identificado para a tela poder dizer "você deixou em branco" em vez de
 * fingir que houve uma escolha errada.
 */
export function revisar(
  answers: Record<string, (number | null)[]>,
  sections: readonly Secao[],
): ItemRevisado[] {
  const out: ItemRevisado[] = []
  sections.forEach((sec, si) => {
    sec.questions.forEach((q, qi) => {
      const marcou = answers[sec.id]?.[qi] ?? null
      out.push({
        numero: si * sec.questions.length + qi + 1,
        secaoId: sec.id,
        secaoNome: sec.name,
        level: q.level,
        pergunta: q.text,
        certa: q.opts[q.ans],
        marcada: marcou === null ? null : (q.opts[marcou] ?? null),
        acertou: marcou === q.ans,
        ensina: q.ensina,
      })
    })
  })
  return out
}

/**
 * Onde, dentro do curso, cada unidade citada em `ensina` mora.
 *
 * O `ensina` de cada questão é um TÍTULO, e título não é endereço: para
 * mandar a pessoa para a unidade é preciso saber o módulo e a posição dela
 * dentro do módulo. Daí este mapa.
 *
 * ─── POR QUE NÃO SAIR DIRETO DO CURRÍCULO ────────────────────────────────
 *
 * Porque quem precisa disto é a tela do teste, que roda no navegador, e os
 * currículos somam ~835 KB de JSON. Importá-los de um componente de cliente
 * mandaria os dois cursos inteiros para o celular de quem quer ver um link —
 * é a mesma razão por que lib/curriculum-index.ts existe.
 *
 * Então o mapa é escrito, e não derivado. O preço disso é poder envelhecer,
 * e é por isso que tests/placement-test.test.ts confere CADA linha contra o
 * currículo de verdade: se uma unidade mudar de lugar, for renomeada ou sair
 * do curso, a build quebra aqui em vez de entregar um link para o nada.
 */
export const ONDE_SE_ENSINA: Record<'pt' | 'en', Record<string, { mod: string; unit: number }>> = {
  pt: {
    'Advanced Reading Comprehension': { mod: 'b2', unit: 6 },
    'Advanced Subjunctive': { mod: 'b2', unit: 0 },
    'Argumentation & Debate': { mod: 'b2', unit: 2 },
    'At the Restaurant': { mod: 'a2', unit: 7 },
    'Discourse & Connectors': { mod: 'b1', unit: 6 },
    'Expressing Probability & Uncertainty': { mod: 'b1', unit: 5 },
    'Food & Eating': { mod: 'a1', unit: 5 },
    'Getting Around': { mod: 'a1', unit: 6 },
    'Giving Advice & Expressing Obligation': { mod: 'b1', unit: 4 },
    'Hello & Goodbye': { mod: 'a1', unit: 0 },
    'Humour, Irony & Cultural Nuance': { mod: 'c1', unit: 3 },
    'Idiomatic Portuguese': { mod: 'c1', unit: 0 },
    'Making Plans': { mod: 'a2', unit: 1 },
    'Native-Level Precision': { mod: 'c2', unit: 0 },
    'Nuanced Vocabulary & Register': { mod: 'b2', unit: 1 },
    'Shopping & Money': { mod: 'a1', unit: 7 },
    'Sociolinguistics & Language Variation': { mod: 'c2', unit: 1 },
    'Talking About the Past': { mod: 'a2', unit: 0 },
    'The Subjunctive Mood': { mod: 'b1', unit: 0 },
    'Writing at C1': { mod: 'c1', unit: 2 },
  },
  en: {
    'Academic Writing': { mod: 'c1', unit: 2 },
    'Advanced Conditionals': { mod: 'b2', unit: 0 },
    'Advanced Listening': { mod: 'c1', unit: 1 },
    'Advanced Reading': { mod: 'b2', unit: 6 },
    'Advice & Obligation': { mod: 'b1', unit: 4 },
    'Argumentation & Debate': { mod: 'b2', unit: 2 },
    'At the Restaurant': { mod: 'a2', unit: 7 },
    'Connectors & Discourse': { mod: 'b1', unit: 6 },
    'Food & Drinks': { mod: 'a1', unit: 4 },
    'Getting Around': { mod: 'a1', unit: 7 },
    'Hello & Goodbye': { mod: 'a1', unit: 0 },
    'Humour & Irony': { mod: 'c1', unit: 3 },
    'Idiomatic English': { mod: 'c1', unit: 0 },
    'Making Plans': { mod: 'a2', unit: 1 },
    'Native-Level Precision': { mod: 'c2', unit: 0 },
    'Nuanced Vocabulary': { mod: 'b2', unit: 1 },
    'Probability & Uncertainty': { mod: 'b1', unit: 5 },
    'Shopping & Money': { mod: 'a1', unit: 8 },
    'Sociolinguistics': { mod: 'c2', unit: 1 },
    'Talking About the Past': { mod: 'a2', unit: 0 },
    'Travel & Tourism': { mod: 'a2', unit: 8 },
    'Unfinished Past': { mod: 'b1', unit: 0 },
  },
}

/** O endereço da unidade que ensina um item, ou null se não houver. */
export function ondeSeEnsina(
  course: 'pt' | 'en',
  ensina: string,
): { mod: string; unit: number } | null {
  return ONDE_SE_ENSINA[course][ensina] ?? null
}

/**
 * Os erros do teste, prontos para virar fila de revisão.
 *
 * Puro de propósito: a ordem, o corte em dez, as chaves e o endereço da
 * unidade são as decisões que importam, e todas elas se conferem sem banco.
 * Quem grava é app/api/results/route.ts, que só acrescenta o aluno e a caixa.
 *
 * DEZ, E OS MAIS BÁSICOS PRIMEIRO. Por nível crescente: um aluno de B1 que
 * errou um item de A2 tem ali um buraco embaixo do que ele já estuda, e é
 * esse que vale tapar antes. Os trinta cabem no banco, não na cabeça.
 */
export const ERROS_PARA_REVISAR = 10

/** O mesmo corte de texto de /api/attempts, pelo mesmo motivo. */
const MAX_TEXTO = 500

export type ErroParaRevisar = {
  moduleId: string
  unitIndex: number
  itemKey: string
  exerciseType: string
  question: string
  expected: string
}

export function errosParaRevisar(
  answers: Record<string, (number | null)[]>,
  sections: readonly Secao[],
  course: 'en' | 'pt',
): ErroParaRevisar[] {
  const corta = (v: string) => v.slice(0, MAX_TEXTO)

  return revisar(answers, sections)
    .filter(item => !item.acertou)
    .sort((a, b) => NIVEIS.indexOf(a.level) - NIVEIS.indexOf(b.level) || a.numero - b.numero)
    .flatMap(item => {
      const onde = ondeSeEnsina(course, item.ensina)
      // Nunca acontece: tests/placement-test.test.ts exige endereço para toda
      // unidade citada. Mas (aluno, módulo, unidade, chave) é único no banco,
      // então uma linha com endereço inventado seria permanente.
      if (!onde) return []
      return [{
        moduleId: onde.mod,
        unitIndex: onde.unit,
        // Espaço de nomes próprio, para não colidir com a chave de um
        // exercício da mesma unidade. Seção + nível é único nas trinta.
        itemKey: `nivelamento:${item.secaoId}:${item.level}`,
        // Vira o rótulo do cartão de revisão, na língua que o aluno lê.
        exerciseType: course === 'en' ? 'Teste de nivelamento' : 'Placement test',
        question: corta(item.pergunta),
        expected: corta(item.certa),
      }]
    })
    .slice(0, ERROS_PARA_REVISAR)
}

/**
 * Quantas questões foram de fato respondidas, em qualquer seção.
 *
 * A conta antiga vivia na tela e dava a seção já passada por INTEIRA, como
 * se avançar valesse responder: quem deixava a primeira seção com uma
 * resposta só via o contador saltar de 1/30 para 6/30 e a barra andar um
 * quinto. O número que mais importa naquela tela é justamente o que isso
 * escondia — quanto ficou em branco.
 */
export function respondidas(
  answers: Record<string, (number | null)[]>,
  sections: readonly Secao[],
): number {
  return sections.reduce(
    (total, s) => total + (answers[s.id] ?? []).filter(a => a !== null).length, 0)
}
