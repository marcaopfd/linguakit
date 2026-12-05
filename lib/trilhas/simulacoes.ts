import 'server-only'

import type { Simulacao } from './simulacoes-regras'

/**
 * As simulações: uma conversa com uma pessoa que resiste.
 *
 * Sem IA, de propósito. Uma árvore escrita à mão não improvisa, mas também
 * não custa nada por aluno e nunca responde uma bobagem às três da manhã. O
 * vendedor tem um preço mínimo que ele não fura e reage à estratégia que o
 * aluno usa — que é o que a conversa precisa ter para ensinar barganha.
 *
 * ESTE ARQUIVO NÃO PODE ENTRAR NO NAVEGADOR, e o `server-only` lá em cima é
 * o que garante: são onze conversas, nove delas pagas, com cada resposta do
 * vendedor e cada "como teria soado melhor". Até agora o `simulador.tsx`, que
 * é um componente de cliente, importava `simulacaoPorId` daqui — e levava as
 * conversas inteiras para dentro do navegador de quem não pagou. Quem precisa de uma
 * simulação recebe o objeto do servidor, já conferido o direito.
 *
 * Os tipos e as funções de nota moram em `simulacoes-regras.ts`, que pode ir
 * para o navegador porque não traz conteúdo nenhum.
 */

export type { Opcao, Turno, Simulacao } from './simulacoes-regras'
export { ehMissao, estrelasPorEstrategia, precoApos, estrelas } from './simulacoes-regras'

export const SIMULACOES: Simulacao[] = [
  {
    id: 'mercado-bolsa',
    personagem: 'Somchai',
    papel: 'vendedor de bolsas no mercado de Chatuchak, em Bangkok',
    missao: 'Compre a bolsa por no máximo 550 baht. Ele começa pedindo 800.',
    precoInicial: 800,
    precoMinimo: 480,
    meta: 550,
    moeda: 'baht',
    turnos: [
      {
        fala: 'Hello my friend! Very good quality, real leather. For you, 800 baht.',
        falaPt: 'Olá, meu amigo! Qualidade muito boa, couro de verdade. Para você, 800 baht.',
        opcoes: [
          {
            en: "Oh, that's a bit more than I expected.",
            pt: 'Puxa, é um pouco mais do que eu esperava.',
            corta: 60, estrategia: 'Mostrar surpresa sem ofender',
            resposta: 'Ah, okay okay. How much you want to pay? Maybe I do {preco} for you.',
            respostaPt: 'Ah, tá bom. Quanto você quer pagar? Talvez eu faça {preco} para você.',
          },
          {
            en: "It's very expensive!",
            pt: 'É muito caro!',
            corta: 0,
            resposta: 'Expensive? No, no. Best price in market. Real leather, my friend.',
            respostaPt: 'Caro? Não, não. Melhor preço do mercado. Couro de verdade, meu amigo.',
            melhor: "Oh, that's a bit more than I expected.",
          },
          {
            en: 'I want discount.',
            pt: 'Eu quero desconto.',
            corta: 0,
            resposta: 'Everybody want discount! {preco} is already special price.',
            respostaPt: 'Todo mundo quer desconto! {preco} já é preço especial.',
            melhor: 'Could you do a better price?',
          },
        ],
      },
      {
        fala: 'So? What is your price?',
        falaPt: 'E então? Qual é o seu preço?',
        opcoes: [
          {
            en: 'Would you take 400?',
            pt: 'Você aceita 400?',
            corta: 130, estrategia: 'Ancorar baixo',
            resposta: 'Four hundred! You kill me. Look — {preco}, very last.',
            respostaPt: 'Quatrocentos! Você me mata. Olha — {preco}, última mesmo.',
          },
          {
            en: 'I saw it for less at the other stall.',
            pt: 'Vi mais barato na outra banca.',
            corta: 110, estrategia: 'Comparar com outra banca',
            resposta: 'Other stall? Not same quality. But okay, for you {preco}.',
            respostaPt: 'Outra banca? Não é a mesma qualidade. Mas tá bom, para você {preco}.',
          },
          {
            en: 'I don\'t know. What do you think?',
            pt: 'Não sei. O que você acha?',
            corta: 10,
            resposta: 'I think it is already a very good price! Okay okay, {preco}.',
            respostaPt: 'Eu acho que já é um preço muito bom! Tá bom, {preco}.',
            melhor: 'Would you take 400?',
          },
        ],
      },
      {
        fala: 'This is my price. Good deal for you.',
        falaPt: 'Esse é o meu preço. Bom negócio para você.',
        opcoes: [
          {
            en: 'Cash price?',
            pt: 'Qual o preço à vista?',
            corta: 70, estrategia: 'Pagar em dinheiro',
            resposta: 'Cash? Ah, cash is better for me. Okay, I take off a little.',
            respostaPt: 'Dinheiro? Ah, dinheiro é melhor para mim. Tá, tiro um pouco.',
          },
          {
            en: 'If I take two, can you do a better price for both?',
            pt: 'Se eu levar duas, faz um preço melhor nas duas?',
            corta: 90, estrategia: 'Oferecer em pacote',
            resposta: 'Two bags? Okay, now we talk business. Better price for you.',
            respostaPt: 'Duas bolsas? Agora sim estamos negociando. Preço melhor para você.',
          },
          {
            en: 'Okay, I will pay that.',
            pt: 'Tá bom, eu pago.',
            corta: 0, fecha: true,
            resposta: 'Very good! Thank you my friend.',
            respostaPt: 'Muito bom! Obrigado, meu amigo.',
            melhor: 'Okay, meet me in the middle?',
          },
        ],
      },
      {
        fala: 'Okay. Final price. What you say?',
        falaPt: 'Tá bom. Preço final. O que você diz?',
        opcoes: [
          {
            en: 'Okay, meet me in the middle?',
            pt: 'Vamos no meio-termo?',
            corta: 55, estrategia: 'Dividir a diferença', fecha: true,
            resposta: 'You are tough! Okay — middle. Deal.',
            respostaPt: 'Você é duro na queda! Tá bom — no meio. Fechado.',
          },
          {
            en: "That's okay, thank you. Maybe later.",
            pt: 'Tudo bem, obrigado. Talvez mais tarde.',
            corta: 0, estrategia: 'Ir embora com educação', saiEmbora: true,
            resposta: 'Wait, wait! Come back! For you — my very best price.',
            respostaPt: 'Espera, espera! Volta aqui! Para você — meu melhor preço mesmo.',
          },
          {
            en: 'Deal!',
            pt: 'Fechado!',
            corta: 0, fecha: true,
            resposta: 'Deal! Good choice, my friend.',
            respostaPt: 'Fechado! Boa escolha, meu amigo.',
            melhor: 'Okay, meet me in the middle?',
          },
        ],
      },
    ],
  },
  {
    id: 'taxi-sem-taximetro',
    personagem: 'Dimitris',
    papel: 'taxista na saída do aeroporto, sem taxímetro ligado',
    missao: 'Chegue ao centro pagando no máximo 25 euros. Ele começa pedindo 45.',
    precoInicial: 45,
    precoMinimo: 20,
    meta: 25,
    moeda: 'euros',
    turnos: [
      {
        fala: 'Taxi? City centre? Forty-five euro, very good price, we go now.',
        falaPt: 'Táxi? Centro? Quarenta e cinco euros, preço muito bom, vamos agora.',
        opcoes: [
          {
            en: 'Do you use the meter?',
            pt: 'Você liga o taxímetro?',
            corta: 12, estrategia: 'Pedir o taxímetro',
            resposta: 'Meter, meter... is broken today. Okay, for you thirty-three.',
            respostaPt: 'Taxímetro, taxímetro... está quebrado hoje. Tá bom, para você trinta e três.',
          },
          {
            en: "Okay, let's go.",
            pt: 'Tá bom, vamos.',
            corta: 0, fecha: true,
            resposta: 'Good! Get in, get in.',
            respostaPt: 'Ótimo! Entra, entra.',
            melhor: 'Do you use the meter?',
          },
          {
            en: 'That is too much money for me.',
            pt: 'Isso é dinheiro demais para mim.',
            corta: 3,
            resposta: 'Too much? Is airport price, my friend. Forty-two, final.',
            respostaPt: 'Demais? É preço de aeroporto, meu amigo. Quarenta e dois, final.',
            melhor: 'The app says it is about twenty.',
          },
        ],
      },
      {
        fala: 'So? We go or no?',
        falaPt: 'E então? Vamos ou não?',
        opcoes: [
          {
            en: 'The app says it is about twenty.',
            pt: 'O aplicativo diz que dá uns vinte.',
            corta: 10, estrategia: 'Comparar com o aplicativo',
            resposta: 'App, app! Always the app. Okay — twenty-four, because you know.',
            respostaPt: 'Aplicativo, aplicativo! Sempre o aplicativo. Tá bom — vinte e quatro, porque você sabe.',
          },
          {
            en: 'How much to the city centre?',
            pt: 'Quanto até o centro?',
            corta: 4,
            resposta: 'I tell you already! Okay okay, I make it a little less.',
            respostaPt: 'Eu já te disse! Tá bom, tá bom, faço um pouco menos.',
            melhor: 'The app says it is about twenty.',
          },
          {
            en: 'I will take the bus, thank you.',
            pt: 'Vou de ônibus, obrigado.',
            corta: 0, estrategia: 'Ir embora com educação', saiEmbora: true,
            resposta: 'Bus! No, no, wait — come back. My best price, okay?',
            respostaPt: 'Ônibus! Não, não, espera — volta aqui. Meu melhor preço, tá?',
          },
        ],
      },
      {
        fala: 'Fine. But is far, you know. Traffic now.',
        falaPt: 'Tudo bem. Mas é longe, sabe. Tem trânsito agora.',
        opcoes: [
          {
            en: 'Cash, and we agree on the price now.',
            pt: 'Dinheiro, e combinamos o preço agora.',
            corta: 6, estrategia: 'Combinar antes de entrar', fecha: true,
            resposta: 'Hah! You are not a tourist. Okay, agreed. Get in.',
            respostaPt: 'Hah! Você não é turista. Tá bom, combinado. Entra.',
          },
          {
            en: 'Okay, meet me in the middle?',
            pt: 'Vamos no meio-termo?',
            corta: 4, estrategia: 'Dividir a diferença', fecha: true,
            resposta: 'Middle, middle. Okay, we go.',
            respostaPt: 'Meio, meio. Tá bom, vamos.',
          },
          {
            en: 'Fine, whatever you say.',
            pt: 'Tanto faz, o que você disser.',
            corta: 0, fecha: true,
            resposta: 'Good man. Get in.',
            respostaPt: 'Isso aí. Entra.',
            melhor: 'Cash, and we agree on the price now.',
          },
        ],
      },
    ],
  },

  {
    id: 'hotel-upgrade',
    personagem: 'Niamh',
    papel: 'recepcionista de um hotel em Dublin, no check-in',
    missao: 'Pague no máximo 120 euros pela diária com vista. A tabela está 160.',
    precoInicial: 160,
    precoMinimo: 116,
    meta: 120,
    moeda: 'euros',
    turnos: [
      {
        fala: 'Welcome! I have you in a standard room. The room with the view is 160 a night.',
        falaPt: 'Bem-vindo! Tenho um quarto padrão para você. O quarto com vista sai 160 por noite.',
        opcoes: [
          {
            en: "We're staying four nights — is there a better rate for that?",
            pt: 'Vamos ficar quatro noites — tem um preço melhor para isso?',
            corta: 18, estrategia: 'Usar o tempo de estadia',
            resposta: 'Four nights? Let me see... I can do {preco} a night for the four.',
            respostaPt: 'Quatro noites? Deixa eu ver... posso fazer {preco} por noite nas quatro.',
          },
          {
            en: 'That is very expensive.',
            pt: 'Isso é muito caro.',
            corta: 0,
            resposta: "It's our standard rate, I'm afraid. It is high season.",
            respostaPt: 'É a nossa tarifa padrão, infelizmente. É alta temporada.',
            melhor: "We're staying four nights — is there a better rate for that?",
          },
          {
            en: 'Okay, the standard room is fine.',
            pt: 'Tudo bem, o quarto padrão serve.',
            corta: 0, fecha: true,
            resposta: 'Lovely, I will get your key.',
            respostaPt: 'Perfeito, vou pegar a sua chave.',
            melhor: "We're staying four nights — is there a better rate for that?",
          },
        ],
      },
      {
        fala: 'Would that work for you?',
        falaPt: 'Isso funciona para você?',
        opcoes: [
          {
            en: "I saw it online for less — is that rate still available?",
            pt: 'Vi mais barato no site — essa tarifa ainda vale?',
            corta: 16, estrategia: 'Comparar com o preço do site',
            resposta: 'Ah, the online rate. Let me match it for you — {preco}.',
            respostaPt: 'Ah, a tarifa do site. Deixa eu igualar para você — {preco}.',
          },
          {
            en: 'Is breakfast included at that price?',
            pt: 'O café está incluído nesse preço?',
            corta: 8, estrategia: 'Incluir o café da manhã',
            resposta: "It isn't, but I can add it at no charge if you book direct.",
            respostaPt: 'Não está, mas posso incluir sem custo se você reservar direto.',
          },
          {
            en: 'I want a discount.',
            pt: 'Eu quero desconto.',
            corta: 0,
            resposta: "I'm afraid {preco} is the best I can do on that room.",
            respostaPt: 'Infelizmente {preco} é o melhor que consigo nesse quarto.',
            melhor: "I saw it online for less — is that rate still available?",
          },
        ],
      },
      {
        fala: 'Shall I book you in at that?',
        falaPt: 'Posso fechar nesse valor?',
        opcoes: [
          {
            en: 'If you can do 120, I will book the four nights right now.',
            pt: 'Se fizer 120, fecho as quatro noites agora.',
            corta: 10, estrategia: 'Fechar na hora em troca do preço', fecha: true,
            resposta: 'Four nights, booked direct... go on then, {preco}. Welcome to Dublin.',
            respostaPt: 'Quatro noites, reserva direta... tá bom, {preco}. Bem-vindo a Dublin.',
          },
          {
            en: "That's okay, thank you. I will look elsewhere.",
            pt: 'Tudo bem, obrigado. Vou procurar em outro lugar.',
            corta: 0, estrategia: 'Ir embora com educação', saiEmbora: true,
            resposta: 'Hold on — let me speak to my manager. I can do better than that.',
            respostaPt: 'Espera — deixa eu falar com o meu gerente. Consigo fazer melhor.',
          },
          {
            en: 'Yes, that is fine.',
            pt: 'Sim, está bom.',
            corta: 0, fecha: true,
            resposta: 'Wonderful. Room 402, with the view.',
            respostaPt: 'Maravilha. Quarto 402, com a vista.',
            melhor: 'If you can do 120, I will book the four nights right now.',
          },
        ],
      },
    ],
  },

  {
    id: 'restaurante-prato-errado',
    personagem: 'Tom',
    papel: 'garçom de um restaurante em Londres',
    missao: 'Você avisou da alergia e veio o prato errado. Resolva — e a conta de 46 libras não pode passar de 34.',
    precoInicial: 46,
    precoMinimo: 30,
    meta: 34,
    moeda: 'libras',
    turnos: [
      {
        fala: 'Here you go — the chicken with peanut sauce. Enjoy!',
        falaPt: 'Aqui está — o frango com molho de amendoim. Bom apetite!',
        opcoes: [
          {
            en: "Sorry, I think there's been a mix-up — I'm allergic to peanuts.",
            pt: 'Desculpe, acho que houve uma confusão — sou alérgico a amendoim.',
            corta: 6, estrategia: 'Avisar com calma e ser claro sobre a alergia',
            resposta: "Oh goodness, I am so sorry. I'll take that straight back to the kitchen.",
            respostaPt: 'Nossa, me desculpe mesmo. Vou levar isso direto de volta para a cozinha.',
          },
          {
            en: 'This is wrong! I told you about the allergy!',
            pt: 'Isto está errado! Eu avisei da alergia!',
            corta: 0,
            resposta: "I... right. I'll see what I can do.",
            respostaPt: 'Eu... certo. Vou ver o que posso fazer.',
            melhor: "Sorry, I think there's been a mix-up — I'm allergic to peanuts.",
          },
          {
            en: 'Thank you.',
            pt: 'Obrigado.',
            corta: 0,
            /*
             * Ele mesmo percebe, e tem de ser assim: se o aluno agradece e
             * aceita o prato com amendoim, nada foi reclamado — e o turno
             * seguinte abria com "a cozinha disse que pode fazer outra
             * coisa", sem que ninguém tivesse pedido nada. A conversa
             * contradizia o que o aluno acabara de escolher.
             *
             * Quem não falou continua sem desconto (`corta: 0`) e vê no fim
             * como teria dito. Mas a alergia não vira piada: num restaurante
             * de verdade o pedido traz o aviso, e o garçom pega.
             */
            resposta: "Enjoy— oh, hang on. The order says 'peanut allergy'. I'm so sorry, I'll take it back.",
            respostaPt: 'Bom apet— ah, espera. O pedido diz "alergia a amendoim". Me desculpe mesmo, vou levar de volta.',
            melhor: "Sorry, I think there's been a mix-up — I'm allergic to peanuts.",
          },
        ],
      },
      {
        fala: 'The kitchen says they can do you something else. What would you like?',
        falaPt: 'A cozinha disse que pode fazer outra coisa. O que você gostaria?',
        opcoes: [
          {
            en: 'Could you check with the kitchen that it has no nuts at all?',
            pt: 'Pode confirmar com a cozinha que não tem castanha nenhuma?',
            corta: 5, estrategia: 'Pedir confirmação na cozinha',
            resposta: "Absolutely — I'll check it myself with the chef.",
            respostaPt: 'Com certeza — vou conferir eu mesmo com o chef.',
          },
          {
            en: 'Anything is fine.',
            pt: 'Qualquer coisa serve.',
            corta: 0,
            resposta: "I'll bring the fish, then.",
            respostaPt: 'Então trago o peixe.',
            melhor: 'Could you check with the kitchen that it has no nuts at all?',
          },
          {
            en: 'How long will it take? We have a show at eight.',
            pt: 'Quanto tempo leva? Temos um espetáculo às oito.',
            corta: 4, estrategia: 'Dizer que o tempo é curto',
            resposta: "I'll have them put it first. Ten minutes, I promise.",
            respostaPt: 'Vou pedir para fazerem na frente. Dez minutos, prometo.',
          },
        ],
      },
      {
        fala: 'Again, I am sorry about that. Here is your bill — forty-six pounds.',
        falaPt: 'De novo, desculpe por isso. Aqui está a sua conta — quarenta e seis libras.',
        opcoes: [
          {
            en: 'Sorry, I think there may be a mistake — the first dish is still on here.',
            pt: 'Desculpe, acho que tem um engano — o primeiro prato ainda está aqui.',
            corta: 12, estrategia: 'Conferir a conta antes de pagar', fecha: true,
            resposta: 'You are quite right. I will take that off, and the drinks are on us.',
            respostaPt: 'Você tem toda razão. Vou tirar isso, e as bebidas ficam por nossa conta.',
          },
          {
            en: 'Is service included?',
            pt: 'A taxa de serviço está incluída?',
            corta: 5, estrategia: 'Perguntar pela taxa de serviço', fecha: true,
            resposta: 'It is, yes — and given what happened, I have taken it off.',
            respostaPt: 'Está, sim — e pelo que aconteceu, eu já tirei.',
          },
          {
            en: 'Okay, here you are.',
            pt: 'Tá bom, aqui está.',
            corta: 0, fecha: true,
            resposta: 'Thank you very much. Have a good evening.',
            respostaPt: 'Muito obrigado. Tenha uma boa noite.',
            melhor: 'Sorry, I think there may be a mistake — the first dish is still on here.',
          },
        ],
      },
    ],
  },
  {
    id: 'aluguel-negociar',
    personagem: 'Fiona',
    papel: 'proprietária de um apartamento em Dublin, na visita',
    missao: 'Feche o aluguel por no máximo 780 por mês. Ela pede 850.',
    placar: 'preco',
    precoInicial: 850,
    precoMinimo: 760,
    meta: 780,
    moeda: 'euros',
    turnos: [
      {
        fala: "So, what do you think? It's 850 a month, deposit of one month.",
        falaPt: 'E então, o que achou? São 850 por mês, caução de um mês.',
        opcoes: [
          {
            en: 'Are bills included at that price?',
            pt: 'As contas estão incluídas nesse valor?',
            corta: 35, estrategia: 'Perguntar o que está incluído',
            resposta: "They're not, no. But look — I could do {preco} if you cover the bills.",
            respostaPt: 'Não estão. Mas olha — posso fazer {preco} se você cobrir as contas.',
          },
          {
            en: "It's a bit expensive.",
            pt: 'É um pouco caro.',
            corta: 0,
            resposta: "It's the going rate around here, to be honest.",
            respostaPt: 'É o preço da região, para ser honesta.',
            melhor: 'Are bills included at that price?',
          },
          {
            en: "I'll take it.",
            pt: 'Eu fico com ele.',
            corta: 0, fecha: true,
            resposta: 'Grand, I will send you the lease tonight.',
            respostaPt: 'Ótimo, mando o contrato hoje à noite.',
            melhor: 'Are bills included at that price?',
          },
        ],
      },
      {
        fala: 'Is that something you could work with?',
        falaPt: 'Dá para você trabalhar com isso?',
        opcoes: [
          {
            en: "I'm looking for a twelve-month let — would you consider 780?",
            pt: 'Estou procurando um contrato de doze meses — você consideraria 780?',
            corta: 30, estrategia: 'Oferecer contrato longo pelo preço',
            resposta: "A full year? That does help me. Let's see... {preco}.",
            respostaPt: 'Um ano inteiro? Isso me ajuda, sim. Deixa ver... {preco}.',
          },
          {
            en: 'The place down the road is 790 with bills.',
            pt: 'O apartamento da outra rua sai 790 com as contas.',
            corta: 20, estrategia: 'Comparar com outro imóvel',
            resposta: 'Is it now? Well, I would rather have a good tenant. {preco}.',
            respostaPt: 'Ah, é? Bom, prefiro um bom inquilino. {preco}.',
          },
          {
            en: 'I want a discount.',
            pt: 'Eu quero desconto.',
            corta: 0,
            resposta: 'I have three other viewings today, love.',
            respostaPt: 'Tenho outras três visitas hoje, querido.',
            melhor: "I'm looking for a twelve-month let — would you consider 780?",
          },
        ],
      },
      {
        fala: 'So where are we?',
        falaPt: 'Então, como ficamos?',
        opcoes: [
          {
            en: 'If we say 780, I can pay the deposit today.',
            pt: 'Se ficar 780, pago a caução hoje.',
            corta: 20, estrategia: 'Pagar a caução na hora', fecha: true,
            resposta: 'Today? Done. I will get the paperwork sorted.',
            respostaPt: 'Hoje? Fechado. Vou providenciar a papelada.',
          },
          {
            en: "Thanks for showing me — I'll have a think.",
            pt: 'Obrigado por mostrar — vou pensar.',
            corta: 0, estrategia: 'Ir embora com educação', saiEmbora: true,
            resposta: 'Hold on now — what would make it work for you today?',
            respostaPt: 'Espera aí — o que faria funcionar para você hoje?',
          },
          {
            en: 'Fine, I will pay what you asked.',
            pt: 'Tudo bem, pago o que você pediu.',
            corta: 0, fecha: true,
            resposta: 'Lovely. Welcome to the building.',
            respostaPt: 'Maravilha. Bem-vindo ao prédio.',
            melhor: 'If we say 780, I can pay the deposit today.',
          },
        ],
      },
    ],
  },

  {
    id: 'entrevista-cozinha',
    personagem: 'Chef Marco',
    papel: 'chef de um restaurante italiano, na entrevista',
    missao: 'Consiga o emprego: fale da sua experiência, mostre disponibilidade e pergunte o que importa.',
    placar: 'missao',
    precisaDe: 3,
    precoInicial: 0,
    precoMinimo: 0,
    meta: 0,
    moeda: '',
    turnos: [
      {
        fala: "Thanks for coming in. So, tell me about your experience.",
        falaPt: 'Obrigado por vir. Então, me fala da sua experiência.',
        opcoes: [
          {
            en: "I've been working in kitchens for five years. I started as a kitchen porter and worked my way up.",
            pt: 'Trabalho em cozinha há cinco anos. Comecei lavando prato e fui subindo.',
            corta: 0, estrategia: 'Contar a trajetória, não só o cargo',
            resposta: 'Worked your way up, did you? That tells me more than a CV.',
            respostaPt: 'Foi subindo, é? Isso me diz mais do que um currículo.',
          },
          {
            en: 'I work in kitchen since five years.',
            pt: 'Trabalho em cozinha desde cinco anos.',
            corta: 0,
            resposta: 'Right... five years. And what did you do there?',
            respostaPt: 'Certo... cinco anos. E o que você fazia lá?',
            melhor: "I've been working in kitchens for five years.",
          },
          {
            en: 'I can cook everything.',
            pt: 'Eu sei cozinhar de tudo.',
            corta: 0,
            resposta: 'Everything, eh? Nobody cooks everything. What section were you on?',
            respostaPt: 'De tudo, é? Ninguém cozinha de tudo. Em que praça você ficava?',
            melhor: "I started as a kitchen porter and worked my way up.",
          },
        ],
      },
      {
        fala: "It's a busy kitchen. Friday night we do two hundred covers. When could you start?",
        falaPt: 'É uma cozinha movimentada. Sexta à noite fazemos duzentas refeições. Quando poderia começar?',
        opcoes: [
          {
            en: "I'm available to start straight away, and I have full working rights here.",
            pt: 'Posso começar imediatamente, e tenho direito a trabalhar aqui.',
            corta: 0, estrategia: 'Disponibilidade imediata e documentação em ordem',
            resposta: 'Straight away and sorted for papers? You are ahead of most.',
            respostaPt: 'Imediatamente e com a documentação em ordem? Você está à frente da maioria.',
          },
          {
            en: 'Maybe next month, I think.',
            pt: 'Talvez no mês que vem, eu acho.',
            corta: 0,
            resposta: 'Hm. I need someone for this Friday, to be honest.',
            respostaPt: 'Hm. Preciso de alguém para esta sexta, para ser honesto.',
            melhor: "I'm available to start straight away.",
          },
          {
            en: 'Two hundred covers is a lot.',
            pt: 'Duzentas refeições é muita coisa.',
            corta: 0,
            resposta: 'It is. That is the job.',
            respostaPt: 'É mesmo. O trabalho é esse.',
            melhor: "I'm a fast learner and I don't mind hard work.",
          },
        ],
      },
      {
        fala: 'Any questions for me?',
        falaPt: 'Alguma pergunta para mim?',
        opcoes: [
          {
            en: "What's the hourly rate, and how many hours a week are guaranteed?",
            pt: 'Quanto é por hora, e quantas horas por semana são garantidas?',
            corta: 0, estrategia: 'Perguntar valor e horas garantidas', fecha: true,
            resposta: 'Thirteen fifty, and I can guarantee thirty hours. Trial shift Friday?',
            respostaPt: 'Treze e cinquenta, e garanto trinta horas. Turno de experiência na sexta?',
          },
          {
            en: 'Is there a trial shift?',
            pt: 'Tem turno de experiência?',
            corta: 0, estrategia: 'Perguntar pelo turno de experiência', fecha: true,
            resposta: 'There is — Friday night. Come at five.',
            respostaPt: 'Tem — sexta à noite. Venha às cinco.',
          },
          {
            en: 'No, nothing.',
            pt: 'Não, nada.',
            corta: 0, fecha: true,
            resposta: 'Alright. We will be in touch.',
            respostaPt: 'Certo. Entraremos em contato.',
            melhor: "What's the hourly rate, and how many hours a week are guaranteed?",
          },
        ],
      },
    ],
  },

  /*
   * ─── AS CINCO CONVERSAS DE 2026 ─────────────────────────────────────────
   *
   * As seis primeiras eram quase todas de viagem, e a trilha que mais precisa
   * de ensaio é a outra: quem muda de país perde dinheiro e semanas no
   * balcão, não na barganha do mercado. Estas quatro são de Morar Fora — o
   * banco sem comprovante, a caução na saída, o holerite com horas a menos e
   * a ligação para o clínico — e a quinta é a DEGUSTAÇÃO, no aeroporto, que
   * abre sem plano.
   *
   * Todas de missão, menos a da caução: ali há um número na mesa (o que o
   * senhorio quer descontar), e o número é o placar. Nas outras não há preço
   * nenhum, e inventar um seria fingir um placar que a conversa não tem.
   */

  {
    /*
     * A degustação da trilha Morar Fora.
     *
     * Ela é a conversa do módulo 1, que é a amostra — e é por isso que abre.
     * A auditoria pedia UMA degustação, no aeroporto, e aqui eu medi outra
     * coisa: as DUAS trilhas têm módulo 1 grátis, e uma conversa paga dentro
     * de um módulo grátis simplesmente desaparece da tela de quem não assina
     * (ver o filtro por bloco na página da lição). Seria trabalho escrito
     * para ninguém jogar, exatamente onde a pessoa está decidindo comprar.
     *
     * E as frases desta conversa — comprovante de endereço, tarifa mensal,
     * prazo do cartão — são as do módulo 1 de Morar Fora. Levá-la para um
     * módulo pago resolveria o portão e estragaria a aula: conversa em módulo
     * que não ensinou aquelas frases é conversa que a pessoa não tem como
     * jogar.
     *
     * Então são duas degustações, uma por trilha, e nove pagas.
     */
    id: 'banco-sem-comprovante',
    livre: true,
    personagem: 'Claire',
    papel: 'atendente do banco, no balcão de abertura de conta',
    missao: 'Abra a conta sem ter comprovante de endereço: descubra o que serve, ofereça o que você tem e saia com um prazo.',
    placar: 'missao',
    precisaDe: 3,
    precoInicial: 0,
    precoMinimo: 0,
    meta: 0,
    moeda: '',
    turnos: [
      {
        fala: "Right, I can open that for you today. I'll need photo ID and proof of address.",
        falaPt: 'Certo, posso abrir hoje mesmo. Vou precisar de documento com foto e comprovante de endereço.',
        opcoes: [
          {
            en: "I've just arrived — what counts as proof of address?",
            pt: 'Acabei de chegar — o que vale como comprovante de endereço?',
            corta: 0, estrategia: 'Perguntar o que serve antes de dizer que não tem',
            resposta: 'Fair question. A tenancy agreement, a utility bill, or a letter from your employer. Any of those?',
            respostaPt: 'Boa pergunta. Contrato de aluguel, conta de luz ou carta do empregador. Tem algum?',
          },
          {
            en: "I don't have proof of address.",
            pt: 'Eu não tenho comprovante de endereço.',
            corta: 0,
            resposta: "Then I'm afraid we can't open the account today.",
            respostaPt: 'Então infelizmente não conseguimos abrir a conta hoje.',
            melhor: "I've just arrived — what counts as proof of address?",
          },
          {
            en: 'My friend said I do not need it.',
            pt: 'Meu amigo disse que não precisa.',
            corta: 0,
            resposta: "Your friend doesn't work here, I'm afraid. It's on the checklist.",
            respostaPt: 'Seu amigo não trabalha aqui, infelizmente. Está na lista de exigências.',
            melhor: 'What counts as proof of address?',
          },
        ],
      },
      {
        fala: 'So — have you got any of those with you?',
        falaPt: 'Então: tem algum desses com você?',
        opcoes: [
          {
            en: 'I have a letter from my employer with my address on it. Would that do?',
            pt: 'Tenho uma carta do meu empregador com o meu endereço. Serve?',
            corta: 0, estrategia: 'Oferecer o documento que você tem, em vez de esperar',
            resposta: "Let me see... yes, that's fine, as long as it's dated this month.",
            respostaPt: 'Deixa eu ver... sim, está ótimo, desde que seja deste mês.',
          },
          {
            en: 'I can bring something next week.',
            pt: 'Posso trazer alguma coisa na semana que vem.',
            corta: 0,
            resposta: 'Then come back next week and we start again from the top.',
            respostaPt: 'Então volte na semana que vem e começamos tudo de novo.',
            melhor: 'I have a letter from my employer — would that do?',
          },
          {
            en: 'Can you make an exception for me?',
            pt: 'Você pode abrir uma exceção para mim?',
            corta: 0,
            resposta: "It's not mine to make, I'm afraid. Have you got anything with your name and address?",
            respostaPt: 'Não está na minha mão, infelizmente. Tem alguma coisa com seu nome e endereço?',
            melhor: 'Would a letter from my employer do?',
          },
        ],
      },
      {
        fala: 'Good. Anything you want to ask before I set this up?',
        falaPt: 'Ótimo. Quer perguntar alguma coisa antes de eu abrir?',
        opcoes: [
          {
            en: 'Is there a monthly fee, and how long will the card take to arrive?',
            pt: 'Tem tarifa mensal, e quanto tempo o cartão demora para chegar?',
            corta: 0, estrategia: 'Perguntar tarifa e prazo antes de assinar', fecha: true,
            resposta: 'No fee on this one, and the card takes five working days.',
            respostaPt: 'Nesta não tem tarifa, e o cartão leva cinco dias úteis.',
          },
          {
            en: 'When can my employer start paying into it?',
            pt: 'Quando meu empregador já pode depositar nela?',
            corta: 0, estrategia: 'Descobrir quando o salário já pode cair', fecha: true,
            resposta: "As soon as the account number comes through — I'll email it to you today.",
            respostaPt: 'Assim que o número da conta sair — eu te mando por e-mail hoje.',
          },
          {
            en: 'No, nothing.',
            pt: 'Não, nada.',
            corta: 0, fecha: true,
            resposta: "Right you are. You'll get a letter in the post.",
            respostaPt: 'Certo, então. Você vai receber uma carta pelo correio.',
            melhor: 'Is there a monthly fee, and how long will the card take to arrive?',
          },
        ],
      },
    ],
  },

  {
    id: 'caucao-na-saida',
    personagem: 'Mr. Hale',
    papel: 'senhorio, na vistoria do dia da mudança',
    missao: 'Ele quer descontar 300 libras da sua caução. Faça a dedução cair para no máximo 100.',
    precoInicial: 300,
    precoMinimo: 40,
    meta: 100,
    moeda: 'libras',
    turnos: [
      {
        fala: "Right, I've had a look round. I'll be keeping three hundred — the carpet and the walls.",
        falaPt: 'Certo, dei uma olhada. Vou ficar com trezentas — o carpete e as paredes.',
        opcoes: [
          {
            en: 'I took photos on the day I moved in. Could we compare them?',
            pt: 'Tirei fotos no dia em que entrei. Podemos comparar?',
            corta: 120, estrategia: 'Mostrar as fotos da entrada',
            resposta: "You took photos? ...Hm. Alright, that stain was there. {preco}, then.",
            respostaPt: 'Você tirou fotos? ...Hm. Tudo bem, essa mancha já estava. {preco}, então.',
          },
          {
            en: 'The carpet was already like that.',
            pt: 'O carpete já estava assim.',
            corta: 30,
            resposta: 'Says you. {preco}, and I am being generous.',
            respostaPt: 'Diz você. {preco}, e olha que estou sendo generoso.',
            melhor: 'I took photos on the day I moved in — could we compare them?',
          },
          {
            en: "That's not fair!",
            pt: 'Isso não é justo!',
            corta: 0,
            resposta: 'Fair or not, that is what it costs to put right.',
            respostaPt: 'Justo ou não, é o que custa para consertar.',
            melhor: 'I took photos on the day I moved in — could we compare them?',
          },
        ],
      },
      {
        fala: 'And the walls. They need repainting.',
        falaPt: 'E as paredes. Precisam de pintura.',
        opcoes: [
          {
            en: "Is that damage, or fair wear and tear? I understand wear and tear isn't deducted.",
            pt: 'Isso é estrago ou desgaste normal de uso? Pelo que entendo, desgaste normal não se desconta.',
            corta: 100, estrategia: 'Separar desgaste normal de estrago',
            resposta: '...Where did you learn that? Fine. {preco}.',
            respostaPt: '...Onde você aprendeu isso? Tá bom. {preco}.',
          },
          {
            en: "I'll repaint it myself this weekend, if you'd rather.",
            pt: 'Eu mesmo pinto neste fim de semana, se você preferir.',
            corta: 60, estrategia: 'Oferecer resolver você mesmo',
            resposta: 'If you do it properly and I can see it Monday — {preco}.',
            respostaPt: 'Se fizer direito e eu puder ver na segunda — {preco}.',
          },
          {
            en: 'Take whatever you want.',
            pt: 'Pode tirar o que você quiser.',
            corta: 0,
            resposta: 'Three hundred it was, then. Or whatever we are at.',
            respostaPt: 'Trezentas, então. Ou onde a gente parou.',
            melhor: "Is that damage, or fair wear and tear?",
          },
        ],
      },
      {
        fala: 'So. Shall we call it there?',
        falaPt: 'Então. Fechamos assim?',
        opcoes: [
          {
            en: 'Could I have the final figure in writing, with the receipts?',
            pt: 'Pode me passar o valor final por escrito, com os recibos?',
            corta: 60, estrategia: 'Pedir por escrito e com recibo', fecha: true,
            resposta: 'Receipts, is it... Let us say {preco} and be done.',
            respostaPt: 'Recibos, é... Vamos fazer {preco} e encerrar.',
          },
          {
            en: 'When will the rest be back in my account?',
            pt: 'Quando o resto volta para a minha conta?',
            corta: 40, estrategia: 'Marcar o prazo da devolução', fecha: true,
            resposta: 'Ten days. {preco} deducted, the rest to your account.',
            respostaPt: 'Dez dias. {preco} descontadas, o resto para a sua conta.',
          },
          {
            en: 'Fine, bye.',
            pt: 'Tá bom, tchau.',
            corta: 0, fecha: true,
            resposta: 'Cheers. Leave the keys on the side.',
            respostaPt: 'Valeu. Deixa as chaves em cima do balcão.',
            melhor: 'Could I have the final figure in writing, with the receipts?',
          },
        ],
      },
    ],
  },

  {
    id: 'holerite-com-horas-a-menos',
    personagem: 'Dave',
    papel: 'gerente do restaurante, no fim do turno',
    missao: 'O holerite veio com horas a menos: mostre a conta, peça a correção e combine quando o acerto sai.',
    placar: 'missao',
    precisaDe: 3,
    precoInicial: 0,
    precoMinimo: 0,
    meta: 0,
    moeda: '',
    turnos: [
      {
        fala: 'Payslips are in the office. Everything alright?',
        falaPt: 'Os holerites estão no escritório. Tudo certo?',
        opcoes: [
          {
            en: 'Not quite — I worked thirty-eight hours last week and the payslip shows thirty-two.',
            pt: 'Não exatamente — trabalhei trinta e oito horas na semana passada e o holerite mostra trinta e duas.',
            corta: 0, estrategia: 'Dizer o número, e não só que está errado',
            resposta: 'Thirty-eight, you reckon? Let me pull up the rota.',
            respostaPt: 'Trinta e oito, você acha? Deixa eu abrir a escala.',
          },
          {
            en: 'My payslip is wrong.',
            pt: 'Meu holerite está errado.',
            corta: 0,
            resposta: "Wrong how? The system does them, not me.",
            respostaPt: 'Errado como? Quem faz é o sistema, não eu.',
            melhor: 'I worked thirty-eight hours and the payslip shows thirty-two.',
          },
          {
            en: "You didn't pay me right.",
            pt: 'Você não me pagou direito.',
            corta: 0,
            resposta: "Steady on. Let's have a look before we start on that.",
            respostaPt: 'Calma aí. Vamos olhar antes de começar com isso.',
            melhor: 'I worked thirty-eight hours and the payslip shows thirty-two.',
          },
        ],
      },
      {
        fala: 'The rota says thirty-two.',
        falaPt: 'A escala diz trinta e duas.',
        opcoes: [
          {
            en: "I stayed late on Friday and Saturday — I've got the times written down here.",
            pt: 'Fiquei até mais tarde na sexta e no sábado — tenho os horários anotados aqui.',
            corta: 0, estrategia: 'Ter a anotação das horas na mão',
            resposta: "You wrote them down? Good lad. Let's see... yes, six hours missing.",
            respostaPt: 'Você anotou? Muito bem. Vamos ver... é, seis horas faltando.',
          },
          {
            en: 'Then the rota is wrong.',
            pt: 'Então a escala está errada.',
            corta: 0,
            resposta: "Maybe it is. But I can't pay what I can't see.",
            respostaPt: 'Pode ser que esteja. Mas não posso pagar o que não consigo ver.',
            melhor: "I've got the times written down here.",
          },
          {
            en: 'Forget it, never mind.',
            pt: 'Deixa pra lá.',
            corta: 0,
            resposta: 'If you say so.',
            respostaPt: 'Se você diz.',
            melhor: "I've got the times written down here.",
          },
        ],
      },
      {
        fala: "Alright. I'll put it through.",
        falaPt: 'Certo. Vou lançar.',
        opcoes: [
          {
            en: "Will it be in this week's pay, or the next one?",
            pt: 'Vai cair no pagamento desta semana ou no próximo?',
            corta: 0, estrategia: 'Combinar a data do acerto', fecha: true,
            resposta: "Next week's, with the rest. It'll show as an adjustment.",
            respostaPt: 'No da semana que vem, junto com o resto. Vai aparecer como ajuste.',
          },
          {
            en: 'Could I have that in writing?',
            pt: 'Pode me mandar isso por escrito?',
            corta: 0, estrategia: 'Pedir por escrito', fecha: true,
            resposta: "I'll email you tonight, so we've both got it.",
            respostaPt: 'Te mando um e-mail hoje à noite, para os dois terem.',
          },
          {
            en: 'Thanks.',
            pt: 'Obrigado.',
            corta: 0, fecha: true,
            resposta: 'No bother.',
            respostaPt: 'De nada.',
            melhor: "Will it be in this week's pay, or the next one?",
          },
        ],
      },
    ],
  },

  {
    id: 'clinico-ao-telefone',
    personagem: 'Sandra',
    papel: 'recepcionista do consultório médico, ao telefone',
    missao: 'Consiga ser atendido esta semana: diga o sintoma, peça vaga de desistência e confirme o que levar.',
    placar: 'missao',
    precisaDe: 3,
    precoInicial: 0,
    precoMinimo: 0,
    meta: 0,
    moeda: '',
    turnos: [
      {
        fala: 'Good morning, surgery. How can I help?',
        falaPt: 'Bom dia, consultório. Em que posso ajudar?',
        opcoes: [
          {
            en: "I'd like to book an appointment, please. I've had a sore throat and a fever for four days.",
            pt: 'Gostaria de marcar uma consulta, por favor. Estou com dor de garganta e febre há quatro dias.',
            corta: 0, estrategia: 'Dizer o sintoma e há quanto tempo',
            resposta: 'Four days with a fever — right. Let me see what we have.',
            respostaPt: 'Quatro dias com febre — certo. Deixa eu ver o que temos.',
          },
          {
            en: 'I am sick.',
            pt: 'Estou doente.',
            corta: 0,
            resposta: "I'm sorry to hear that. Sick how, exactly?",
            respostaPt: 'Sinto muito. Doente como, exatamente?',
            melhor: "I've had a sore throat and a fever for four days.",
          },
          {
            en: 'I need a doctor now.',
            pt: 'Preciso de um médico agora.',
            corta: 0,
            resposta: "If it's an emergency, you need to ring 999, not us.",
            respostaPt: 'Se for emergência, você tem de ligar para o 999, não para a gente.',
            melhor: "I'd like to book an appointment, please.",
          },
        ],
      },
      {
        fala: 'The first routine slot is a week on Thursday.',
        falaPt: 'A primeira vaga normal é na quinta da semana que vem.',
        opcoes: [
          {
            en: 'Is there anything sooner? I can take a cancellation at short notice.',
            pt: 'Tem alguma coisa antes? Posso pegar uma desistência em cima da hora.',
            corta: 0, estrategia: 'Pedir vaga de desistência',
            resposta: "Hold on... there's one at ten past four today, if you can get here.",
            respostaPt: 'Espera aí... tem uma às quatro e dez hoje, se você conseguir chegar.',
          },
          {
            en: 'A week is too long!',
            pt: 'Uma semana é muito tempo!',
            corta: 0,
            resposta: "I understand, but that's what's on the system.",
            respostaPt: 'Eu entendo, mas é o que está no sistema.',
            melhor: 'Is there anything sooner? I can take a cancellation.',
          },
          {
            en: 'Okay, book that one.',
            pt: 'Tá bom, marca essa.',
            corta: 0,
            resposta: "Done — Thursday the fourteenth, half nine.",
            respostaPt: 'Pronto — quinta, dia catorze, nove e meia.',
            melhor: 'Is there anything sooner? I can take a cancellation.',
          },
        ],
      },
      {
        fala: 'Anything else before I put the phone down?',
        falaPt: 'Mais alguma coisa antes de eu desligar?',
        opcoes: [
          {
            en: 'What do I need to bring?',
            pt: 'O que eu preciso levar?',
            corta: 0, estrategia: 'Perguntar o que levar', fecha: true,
            resposta: 'Just photo ID and your registration details. See you later.',
            respostaPt: 'Só documento com foto e os seus dados de cadastro. Até mais tarde.',
          },
          {
            en: 'Sorry, my English is still basic — could you repeat the time?',
            pt: 'Desculpe, meu inglês ainda é básico — pode repetir o horário?',
            corta: 0, estrategia: 'Pedir para repetir, em vez de adivinhar', fecha: true,
            resposta: 'Of course. Ten past four — that is four ten.',
            respostaPt: 'Claro. Dez para as quatro, não: quatro e dez.',
          },
          {
            en: 'No, thank you.',
            pt: 'Não, obrigado.',
            corta: 0, fecha: true,
            resposta: 'Right you are. Goodbye.',
            respostaPt: 'Certo, então. Até logo.',
            melhor: 'What do I need to bring?',
          },
        ],
      },
    ],
  },

  {
    /*
     * A degustação da trilha Viagem.
     *
     * Abre sem plano, como a do banco na outra trilha, e por isso está no
     * módulo 1 — que é a amostra. Quem cobra aqui é a regra (`livre` em
     * lib/plano.ts), e não a posição: antes as simulações eram pagas por
     * acidente de estarem em módulos 2, 4 e 6.
     *
     * É de missão e pede DUAS jogadas certas em três turnos, não as três. De
     * propósito: a primeira conversa da vida da pessoa em inglês não é hora
     * de levar uma estrela. Quem joga razoavelmente sai com duas e com
     * vontade de jogar a próxima — que é paga.
     */
    id: 'conexao-perdida',
    personagem: 'Marie',
    papel: 'atendente da companhia aérea, no balcão de conexões',
    missao: 'Você perdeu a conexão porque o primeiro voo atrasou. Consiga um voo hoje sem pagar outra passagem.',
    placar: 'missao',
    precisaDe: 2,
    livre: true,
    precoInicial: 0,
    precoMinimo: 0,
    meta: 0,
    moeda: '',
    turnos: [
      {
        fala: 'Next, please. How can I help?',
        falaPt: 'Próximo, por favor. Em que posso ajudar?',
        opcoes: [
          {
            en: "I've missed my connection to Lisbon — the first flight landed late.",
            pt: 'Perdi minha conexão para Lisboa — o primeiro voo pousou atrasado.',
            corta: 0, estrategia: 'Dizer o que houve e de quem foi o atraso',
            resposta: "Landed late with us? Then we'll sort it out. Let me have your boarding pass.",
            respostaPt: 'Pousou atrasado com a gente? Então a gente resolve. Me dá o seu cartão de embarque.',
          },
          {
            en: 'My flight is gone.',
            pt: 'Meu voo foi embora.',
            corta: 0,
            resposta: 'Gone? Which flight was it, sorry?',
            respostaPt: 'Foi embora? Qual voo era, desculpe?',
            melhor: "I've missed my connection to Lisbon — the first flight landed late.",
          },
          {
            en: 'I need to buy a new ticket.',
            pt: 'Preciso comprar uma passagem nova.',
            corta: 0,
            resposta: 'New tickets are at the sales desk over there. Was this a connection with us?',
            respostaPt: 'Passagens novas são no balcão de vendas ali. Isso era uma conexão com a gente?',
            melhor: "I've missed my connection — the first flight landed late.",
          },
        ],
      },
      {
        fala: "There's a seat at nine tonight, or tomorrow morning at seven.",
        falaPt: 'Tem um lugar às nove da noite, ou amanhã de manhã às sete.',
        opcoes: [
          {
            en: "Is there anything earlier? I'll take a standby seat.",
            pt: 'Tem alguma coisa mais cedo? Eu fico na lista de espera.',
            corta: 0, estrategia: 'Pedir lista de espera em vez de aceitar o primeiro horário',
            resposta: "There's one at six. I can put you on standby — be at the gate by half five.",
            respostaPt: 'Tem um às seis. Posso te pôr na lista de espera — esteja no portão até cinco e meia.',
          },
          {
            en: 'Nine tonight is fine.',
            pt: 'Nove da noite está bom.',
            corta: 0,
            resposta: 'Nine it is.',
            respostaPt: 'Nove, então.',
            melhor: "Is there anything earlier? I'll take a standby seat.",
          },
          {
            en: 'This is ridiculous.',
            pt: 'Isso é um absurdo.',
            corta: 0,
            resposta: "I understand you're frustrated. Shouting won't find a seat any faster, though.",
            respostaPt: 'Eu entendo a sua frustração. Mas gritar não acha um lugar mais rápido.',
            melhor: 'Is there anything earlier?',
          },
        ],
      },
      {
        fala: 'Anything else?',
        falaPt: 'Mais alguma coisa?',
        opcoes: [
          {
            en: 'What happens to my bag?',
            pt: 'E a minha mala, o que acontece?',
            corta: 0, estrategia: 'Perguntar pela mala antes de sair do balcão', fecha: true,
            resposta: "Good question — I'll re-tag it to the new flight. It'll be there when you land.",
            respostaPt: 'Boa pergunta — vou reetiquetar para o voo novo. Ela chega com você.',
          },
          {
            en: 'Could you write down the gate and the time for me?',
            pt: 'Pode anotar para mim o portão e o horário?',
            corta: 0, estrategia: 'Pedir por escrito para não errar o portão', fecha: true,
            resposta: 'Of course. Gate 22, six o’clock. Here you are.',
            respostaPt: 'Claro. Portão 22, seis horas. Aqui está.',
          },
          {
            en: 'No, thanks.',
            pt: 'Não, obrigado.',
            corta: 0, fecha: true,
            resposta: 'Safe travels.',
            respostaPt: 'Boa viagem.',
            melhor: 'What happens to my bag?',
          },
        ],
      },
    ],
  },
]

export function simulacaoPorId(id: string): Simulacao | undefined {
  return SIMULACOES.find(s => s.id === id)
}
