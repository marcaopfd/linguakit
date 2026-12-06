/*
 * Conteúdo pago, e por isso `server-only`: um `import` deste arquivo de
 * dentro de um componente de cliente arrastaria estas frases, com gabarito e
 * armadilhas, para um chunk do navegador — e o sintoma seria só a página
 * ficando pesada. Com isto, é erro de build.
 *
 * A marca já estava nos barris (lib/trilhas/index.ts) e nos arquivos que
 * reúnem os módulos (viagem.ts, morar-fora.ts). Faltava nas FOLHAS, que são
 * onde o conteúdo mora de verdade: quem importasse uma delas direto passava
 * por fora das duas defesas.
 */
import 'server-only'

import type { Licao } from './tipos'

/**
 * Módulo 4 — Comida e restaurante.
 *
 * Três lições porque são três conversas diferentes: pedir, avisar de uma
 * alergia (onde errar tem consequência de verdade) e acertar a conta, que é
 * onde o brasileiro trava — dividir conta e gorjeta funcionam diferente lá
 * fora, e ninguém avisa.
 */
export const LICOES_COMIDA: Licao[] = [
  {
    id: 'viagem-4-1',
    titulo: 'Pedir no restaurante',
    consegue: 'Você consegue pedir comida e bebida, e perguntar o que vem no prato antes de escolher.',
    minutos: 12,
    blocos: [
      {
        tipo: 'situacao',
        texto: 'O garçom chega com o cardápio e volta em dois minutos. Você ainda está no primeiro item e não sabe o que é metade das coisas. Duas frases resolvem: uma pede tempo, a outra pergunta o que vem no prato.',
      },
      {
        tipo: 'frases',
        frases: [
          { en: 'Could we have a few more minutes?', pt: 'Pode nos dar mais alguns minutinhos?' },
          { en: "I'll have the chicken, please.", pt: 'Vou querer o frango, por favor.', armadilha: 'O jeito natural de pedir é "I\'ll have…". "I want" soa como criança pedindo, e "I would like" é correto mas mais formal.' },
          { en: "What's in it?", pt: 'O que vem nele?' },
          { en: 'What do you recommend?', pt: 'O que você recomenda?' },
          { en: 'Still or sparkling?', pt: 'Sem gás ou com gás?', armadilha: 'É o garçom quem pergunta, sobre a água. "Still" é sem gás. Se você quiser da torneira: "tap water, please" — e é de graça.' },
          { en: 'Is it very spicy?', pt: 'É muito apimentado?' },
          { en: 'That was lovely, thank you.', pt: 'Estava ótimo, obrigado.' },
        ],
      },
      {
        tipo: 'pratica',
        itens: [
          {
            key: 'v41-1', type: 'Escolha a resposta',
            instruction: 'O garçom está esperando o seu pedido. Qual soa como quem mora lá?',
            question: '',
            options: ["I'll have the chicken, please.", 'I want the chicken.', 'Give me chicken.'],
            answerIndex: 0,
            expected: "I'll have the chicken, please.",
            why: '"I\'ll have" é como se pede em inglês. "I want" funciona, mas soa como criança; "give me" é ordem.',
            audio: { text: "I'll have the chicken, please.", afterAnswer: true },
            optionsSpeak: true,
            stage: 2,
          },
          {
            key: 'v41-2', type: 'Ouça e escolha',
            instruction: 'O garçom perguntou algo ao servir a água. O quê?',
            question: 'Still or sparkling?',
            audio: { text: 'Still or sparkling?', isQuestion: true },
            options: ['Sem gás ou com gás', 'Gelada ou natural', 'Copo ou garrafa', 'Grande ou pequena'],
            answerIndex: 0,
            expected: 'Sem gás ou com gás',
            why: 'Water: "still" é sem gás, "sparkling" é com gás. E "tap water" é a da torneira, que não se cobra.',
            stage: 1,
          },
          {
            key: 'v41-3', type: 'Monte a frase',
            instruction: 'Peça mais tempo para escolher.',
            question: '',
            kind: 'order',
            tokens: ['minutes', 'more', 'few', 'a', 'have', 'we', 'could'],
            expected: 'Could we have a few more minutes',
            compare: 'loose',
            audio: { text: 'Could we have a few more minutes?', afterAnswer: true },
            stage: 6,
          },
          {
            key: 'v41-4', type: 'Combine os pares',
            instruction: 'Ligue a pergunta ao momento.',
            question: '',
            kind: 'pares',
            pares: [
              { a: 'Não sei o que escolher', b: 'What do you recommend?' },
              { a: 'Não sei o que vem no prato', b: "What's in it?" },
              { a: 'Não como picante', b: 'Is it very spicy?' },
              { a: 'Gostei da comida', b: 'That was lovely, thank you.' },
            ],
            expected: 'pares',
            stage: 4,
          },
          {
            key: 'v41-5', type: 'Ouça e escreva',
            instruction: 'Ouça e escreva.',
            question: 'What do you recommend?',
            audio: { text: 'What do you recommend?', isQuestion: true },
            expected: 'What do you recommend',
            recall: 'Escreva em inglês: «O que você recomenda?»',
            compare: 'loose',
            stage: 7,
          },
        ],
      },
      { tipo: 'resumo' },
    ],
  },

  {
    id: 'viagem-4-2',
    titulo: 'Alergia e restrição',
    consegue: 'Você consegue avisar de uma alergia de um jeito que a cozinha leva a sério.',
    minutos: 12,
    blocos: [
      {
        tipo: 'situacao',
        texto: 'Esta é a lição em que errar a palavra tem consequência de verdade. Em inglês existe uma diferença que salva: dizer que você é alérgico é um aviso médico e a cozinha trata como tal; dizer que você "não gosta" é preferência, e ninguém confere.',
      },
      {
        tipo: 'frases',
        frases: [
          { en: "I'm allergic to peanuts.", pt: 'Sou alérgico a amendoim.', armadilha: 'Diga "allergic", nunca "I don\'t like". Alergia a cozinha confere; preferência ela ignora.' },
          { en: 'Does this contain nuts?', pt: 'Isto contém castanhas?', armadilha: '"Nuts" cobre castanhas e nozes em geral; amendoim é "peanut" e tecnicamente não é nut — por isso se pergunta pelos dois.' },
          { en: "I can't eat gluten.", pt: 'Não posso comer glúten.' },
          { en: "I'm vegetarian — does it have meat stock?", pt: 'Sou vegetariano — leva caldo de carne?' },
          { en: 'Could you check with the kitchen?', pt: 'Pode confirmar com a cozinha?' },
          { en: 'Is there a dairy-free option?', pt: 'Tem opção sem lactose?' },
          { en: "It's a serious allergy.", pt: 'É uma alergia séria.' },
        ],
      },
      {
        tipo: 'pratica',
        itens: [
          {
            key: 'v42-1', type: 'Escolha a resposta',
            instruction: 'Você tem alergia a amendoim. O que diz ao garçom?',
            question: '',
            options: ["I'm allergic to peanuts.", "I don't like peanuts.", 'Peanuts are bad for me.'],
            answerIndex: 0,
            expected: "I'm allergic to peanuts.",
            why: 'Só a primeira é tratada como aviso médico. As outras duas viram preferência, e preferência a cozinha não confere.',
            audio: { text: "I'm allergic to peanuts. It's a serious allergy.", afterAnswer: true },
            optionsSpeak: true,
            stage: 2,
          },
          {
            key: 'v42-2', type: 'Ouça e escolha',
            instruction: 'O garçom respondeu. O que ele disse?',
            question: "I'll check with the kitchen to be sure.",
            audio: { text: "I'll check with the kitchen to be sure.", isQuestion: true },
            options: ['Vou confirmar com a cozinha', 'A cozinha já fechou', 'Vou trocar o seu prato', 'O chef recomenda outro'],
            answerIndex: 0,
            expected: 'Vou confirmar com a cozinha',
            stage: 1,
          },
          {
            key: 'v42-3', type: 'Combine os pares',
            instruction: 'Ligue a restrição à frase.',
            question: '',
            kind: 'pares',
            pares: [
              { a: 'Não como carne', b: "I'm vegetarian." },
              { a: 'Não posso comer glúten', b: "I can't eat gluten." },
              { a: 'Não posso leite nem queijo', b: 'Is there a dairy-free option?' },
              { a: 'Preciso saber o que vem dentro', b: 'Does this contain nuts?' },
            ],
            expected: 'pares',
            stage: 4,
          },
          {
            key: 'v42-4', type: 'Monte a frase',
            instruction: 'Peça para confirmarem na cozinha.',
            question: '',
            kind: 'order',
            tokens: ['kitchen', 'the', 'with', 'check', 'you', 'could'],
            expected: 'Could you check with the kitchen',
            compare: 'loose',
            audio: { text: 'Could you check with the kitchen?', afterAnswer: true },
            stage: 6,
          },
          {
            key: 'v42-5', type: 'Ouça e escreva',
            instruction: 'Ouça e escreva a frase que reforça o aviso.',
            question: "It's a serious allergy.",
            audio: { text: "It's a serious allergy.", isQuestion: true },
            expected: "It's a serious allergy",
            recall: 'Escreva em inglês: «É uma alergia séria.»',
            compare: 'loose',
            stage: 7,
          },
        ],
      },
      { tipo: 'simulacao', simulacaoId: 'restaurante-prato-errado' },
      { tipo: 'resumo' },
    ],
  },

  {
    id: 'viagem-4-3',
    titulo: 'A conta, a gorjeta e a divisão',
    consegue: 'Você consegue pedir a conta, dividir entre amigos e saber quanto de gorjeta deixar.',
    minutos: 12,
    blocos: [
      {
        tipo: 'situacao',
        texto: 'Acabou o jantar, são quatro pessoas e cada um comeu uma coisa. Nos Estados Unidos a gorjeta é obrigatória na prática — 18 a 20% —, no Reino Unido e na Irlanda costuma já vir na conta como "service charge". Saber disso é dinheiro no bolso.',
      },
      {
        tipo: 'frases',
        frases: [
          { en: 'Could we have the bill, please?', pt: 'A conta, por favor?', armadilha: 'No Reino Unido e na Irlanda é "the bill"; nos Estados Unidos, "the check". Pedir "the check" em Londres soa estrangeiro, mas se entende.' },
          { en: 'Can we split the bill?', pt: 'Dá para dividir a conta?' },
          { en: 'Separate bills, please.', pt: 'Contas separadas, por favor.' },
          { en: 'Is service included?', pt: 'A taxa de serviço está incluída?', armadilha: 'Pergunte antes de deixar gorjeta: se o "service charge" já veio na conta, você estaria pagando duas vezes.' },
          { en: 'Can I pay by card and he pays cash?', pt: 'Posso pagar no cartão e ele em dinheiro?' },
          { en: 'Keep the change.', pt: 'Pode ficar com o troco.' },
          { en: "There's a mistake on the bill.", pt: 'Tem um erro na conta.' },
        ],
      },
      {
        tipo: 'pratica',
        itens: [
          {
            key: 'v43-1', type: 'Escolha a resposta',
            instruction: 'Você está em Dublin e quer a conta. O que pede?',
            question: '',
            options: ['Could we have the bill, please?', 'Bring the account, please.', 'The note, please.'],
            answerIndex: 0,
            expected: 'Could we have the bill, please?',
            why: '"Bill" é a conta do restaurante. "Account" é conta de banco e "note" é cédula — nenhuma das duas chega perto.',
            audio: { text: 'Could we have the bill, please?', afterAnswer: true },
            optionsSpeak: true,
            stage: 2,
          },
          {
            key: 'v43-2', type: 'Ouça e escolha',
            instruction: 'Você perguntou sobre o serviço. O garçom respondeu:',
            question: "Service is included, but anything extra is up to you.",
            audio: { text: 'Service is included, but anything extra is up to you.', isQuestion: true },
            options: ['A taxa já está na conta; a mais é opcional', 'A taxa não está incluída', 'O serviço é cobrado à parte', 'Não aceitam gorjeta'],
            answerIndex: 0,
            expected: 'A taxa já está na conta; a mais é opcional',
            why: 'Quando o "service" já vem incluído, a gorjeta extra é escolha sua. Perguntar evita pagar duas vezes.',
            stage: 1,
          },
          {
            key: 'v43-3', type: 'Monte a frase',
            instruction: 'Peça para dividir.',
            question: '',
            kind: 'order',
            tokens: ['bill', 'the', 'split', 'we', 'can'],
            expected: 'Can we split the bill',
            compare: 'loose',
            audio: { text: 'Can we split the bill?', afterAnswer: true },
            stage: 6,
          },
          {
            key: 'v43-4', type: 'Qual é mais educado',
            instruction: 'Cobraram um item que você não pediu. O que você diz?',
            question: '',
            options: [
              'This is wrong. I did not order this.',
              "Sorry, I think there's a mistake on the bill.",
              'You charged me for something I never ordered.',
              'Can you check the bill? I think you made a mistake.',
            ],
            answerIndex: 1,
            expected: "Sorry, I think there's a mistake on the bill.",
            why: 'Repare onde cada frase põe a culpa. "There\'s a mistake" põe o erro na conta — um papel, que ninguém precisa defender —, e some mais rápido do que uma acusação. "You charged me" e "you made a mistake" põem o erro no garçom, que quase nunca foi quem digitou; mesmo a quarta, que começa educada, escorrega nesse "you". A primeira nem tenta.',
            audio: { text: "Sorry, I think there's a mistake on the bill.", afterAnswer: true },
            optionsSpeak: true,
            stage: 3,
          },
          {
            key: 'v43-5', type: 'Ouça e escreva',
            instruction: 'Ouça e escreva a pergunta que economiza dinheiro.',
            question: 'Is service included?',
            audio: { text: 'Is service included?', isQuestion: true },
            expected: 'Is service included',
            recall: 'Escreva em inglês: «A taxa de serviço está incluída?»',
            compare: 'loose',
            stage: 7,
          },
        ],
      },
      { tipo: 'resumo' },
    ],
  },
]
