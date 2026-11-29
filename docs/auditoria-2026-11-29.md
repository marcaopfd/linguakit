# Auditoria do LinguaKit — 29/11/2026

Leitura completa do produto: o código, as 30 questões de cada teste de
nivelamento, as 100 unidades dos dois currículos (799 exercícios de
múltipla escolha e 1.333 de resposta digitada), as 39 lições das trilhas, as
6 simulações e as 40 músicas.

O que segue está em ordem de impacto, não de descoberta. Cada item diz onde
está, por que importa e o que eu faria.

**Linha de base antes de mexer:** `npx tsc --noEmit` limpo, `npx vitest run`
424/424. Depois das correções desta sessão: **466/466**.

---

## 1. O que eu já consertei

### 1.1 O teste de nivelamento podia ser gabaritado sem saber a língua

Este é o achado principal, e é grave.

No banco do teste de português a alternativa certa era a **segunda** em 22
das 30 questões. A escada de `calculateResult` sobe um nível a cada 60% de
acerto, e 22 acertos distribuídos como estavam davam 3/5 ou mais em todos os
seis níveis. Resultado medido:

| chute fixo | nível que o teste dava (antes) |
| --- | --- |
| sempre a 1ª alternativa | A1 (6 acertos) |
| **sempre a 2ª alternativa** | **C2 (22 acertos)** |
| sempre a 3ª | A1 (2) |
| sempre a 4ª | A1 (0) |

Quem nunca viu uma palavra de português clicava trinta vezes na segunda
opção e saía classificado como **proficiente**. No teste de inglês o mesmo
chute dava 19 acertos — não promovia, mas pela mesma razão de sorte, não de
desenho. A quarta alternativa quase nunca era a certa: 0 de 30 no português
e 28 de 500 nos exercícios do curso de inglês.

**O conserto** não mexe no banco. `ans` continua apontando para a resposta
verdadeira e quem escrever uma questão nova não precisa pensar em posição; a
tela é que gira as alternativas por um deslocamento determinístico. Volta à
mesma seção encontra as alternativas onde as deixou.

Depois do conserto, **nenhum** dos quatro chutes fixos passa do A1, e a
resposta certa cai 7/9/6/8 vezes em cada posição no português e 8/10/9/3 no
inglês.

- `lib/placement-test.ts` — `giroDasOpcoes()` e `opcoesNaTela()`
- `app/test/page.tsx` — a tela desenha pelo giro e manda o índice original
- `tests/placement-test.test.ts` — quatro testes novos. Desliguei o giro de
  propósito para conferir que eles quebram: quebram com
  `expected 'C2' to be 'A1'` e `0.733 to be less than 0.45`.

### 1.2 O teste agora mostra o que a pessoa errou

Era o que você pediu. A tela de resultado dizia "B1, 18 de 30" e nada mais —
a pessoa fechava a aba sem saber uma única resposta.

Agora, abaixo de "Áreas para focar", vem **Questão por questão**:

- os erros vêm abertos; os acertos ficam atrás de "Ver todas as 30"
  (trinta questões abertas de uma vez é a maneira mais rápida de ninguém ler
  nenhuma);
- cada cartão traz o número, o nível, a seção, a pergunta, a **resposta
  certa** em verde e, quando errou, **o que ela marcou** em vermelho;
- "deixou em branco" é dito como tal, e não como uma escolha errada — em
  branco sempre contou como erro na nota, e a tela tratava os dois casos
  igual;
- e, no pé de cada cartão, **a unidade do curso que ensina aquilo**, lida do
  campo `ensina` que o banco já guardava. É isso que faz o erro deixar de
  ser um ponto perdido e virar um endereço dentro do curso.

`lib/placement-test.ts` → `revisar()`; `app/test/page.tsx` →
`<RevisaoDoTeste>`; cinco testes novos. Conferido no navegador nos dois
cursos, com acerto, erro e branco na mesma tela, e sem erro de console.

> Nada disso foi commitado nem publicado.

---

## 2. O mesmo viés estava no curso inteiro — e agora está consertado

O defeito não era só do teste. Medido antes:

| onde | itens | onde caía a resposta certa |
| --- | --- | --- |
| **Músicas** | 80 perguntas | **índice 0 em 80 de 80** |
| **Trilhas** (prática) | 85 itens | índice 0 em 75, índice 1 em 10, nunca 2 nem 3 |
| Currículo EN | 500 itens | 33% / 36% / 25% / **6%** |
| Currículo PT | 299 itens | 22% / 23% / 38% / **17%** |

As 40 aulas de música são **conteúdo pago** em que clicar sempre na primeira
opção dava 100%. Nas trilhas, 88% dos itens tinham a resposta na primeira.
E havia **20 blocos** de múltipla escolha no currículo com as cinco respostas
no mesmo índice — em `a1/u1 ex[1]` do inglês, as cinco na primeira.

Isso não era só "dá para colar". Contaminava **tudo o que se mede**: a
porcentagem de acerto do aluno, os "Pontos fracos" do painel do professor e a
fila de revisão espaçada, que só enfileira o que foi errado.

### O conserto

Um módulo só, `lib/girar.ts`. O conteúdo não muda: quem escreve uma questão
nova continua pondo a resposta onde quiser, e cada alternativa viaja até a
tela carregando o índice que tinha na origem — que é o índice com que a
correção compara. `expected` continua sendo **texto**, então o registro de
tentativas e a revisão não enxergam giro nenhum.

Duas tentativas foram descartadas pelo caminho, e as duas caíram no mesmo
buraco: **ressonância**.

1. A primeira girava por `(bloco + passo × item)`. O bloco `b2/u5 x1` do
   português tem as respostas em 0, 2, 0, 2, 0 — exatamente o passo `+2` — e
   o giro mandava as cinco para a mesma posição, recriando o defeito que
   existe para desfazer. Um passo triangular resolveu aquele caso.
2. O triangular caiu assim que **uma resposta foi corrigida**: o bloco
   `a1/u12` entrou em ressonância sozinho. Uma fórmula posicional é frágil a
   edição de conteúdo, que é exatamente o que ia acontecer a seguir.

O que vale hoje, e que não tem esse problema:

- **a semente inclui o texto da pergunta**, e não só a posição. Corrigir uma
  questão não arrasta as vizinhas, e duas questões nunca giram igual por
  coincidência de posição;
- **o bloco gira junto** (`girosDoBloco`). O hash escolhe o ponto de partida
  e o giro só anda para a frente quando a posição já encheu, com teto de
  `ceil(itens / alternativas)` por posição. Assim "nenhum bloco inteiro com a
  resposta no mesmo lugar" vale **por construção**, e não por sorte — o que
  importa porque o hash sozinho erra uma vez em dezesseis num bloco de três
  itens, e errou, duas vezes, enquanto eu corrigia os gabaritos.

Quatro telas passaram a girar:

| arquivo | o que cobre |
| --- | --- |
| `lib/drill.ts` (`fromBlocks`) | os 799 itens autorais dos dois currículos, na tela de prática |
| `components/LessonPageView.tsx` | os mesmos itens na tela da lição, com as mesmas sementes — o mesmo item não aparece em duas ordens |
| `lib/musicas/index.ts` (`opcoesDaMusica`) | as 80 perguntas das músicas, as duas de cada música em posições diferentes |
| `lib/drill.ts` (`girarPratica`) | os 85 itens das trilhas, e as perguntas de cena, que ainda não existem mas já nascem sem o vício |

### Medido depois

| onde | distribuição | pior posição |
| --- | --- | --- |
| currículo PT | 75/69/87/68 | 29% |
| currículo EN | 117/129/132/122 | 26% |
| músicas (3 alternativas) | 24/29/27 | 36% — o piso é 33% |
| trilhas (3+ alternativas) | 23/22/22/9 | 30% |
| nivelamento PT / EN | 7/9/6/8 · 8/10/9/3 | nenhum chute fixo passa do A1 |

### O que guarda isso

`tests/girar.test.ts`, 17 testes. Os que importam:

- **a resposta não desencontra do texto dela** — em todo item de múltipla
  escolha dos dois currículos, das músicas e das trilhas,
  `options[answerIndex] === expected`. É a garantia de que girar não move o
  gabarito;
- nenhuma posição concentra mais de 40%;
- nenhum bloco de três ou mais itens acaba com todas as respostas no mesmo
  lugar, e as duas perguntas de uma música nunca caem na mesma posição;
- as três telas **não percorrem as alternativas direto do conteúdo** — lê o
  código, no estilo de `route-guards`, porque o defeito volta por descuido:
  alguém escreve `.opcoes.map` numa tela nova e o viés reaparece sem quebrar
  teste nenhum.

Desliguei o giro de propósito para conferir que os testes quebram. Os seis
quebram, nomeando o defeito original: `músicas: 80` (as oitenta na primeira),
`trilhas: 74/2`, e `expected 'C2' to be 'A1'`.

Conferido também no navegador, com conta de aluno: o bloco `a1/u1 ex[1]` do
inglês (era 1,1,1,1,1 e virou 2,2,1,4,1 na tela, com "meet" marcando verde),
a música *Shape of You* (as duas perguntas em posições diferentes), a
primeira prática da trilha de Viagem (verde na certa, vermelho na minha) e a
primeira seção do teste de nivelamento (era tudo na segunda, virou 4,2,2,1,2).
Sem erro de console.

## 3. Erros de conteúdo — corrigidos

Mais de cem correções nos dois currículos — 36 de gabarito e conteúdo, 17 do mais-que-perfeito duplo e 68 da variedade do inglês. Todas conferidas uma a uma; o
diff mostra cada uma com o comentário do porquê.

### 3.1 Curso de português — o gabarito estava errado

| onde | o que era | o que ficou |
| --- | --- | --- |
| `a1/u8` | **ser/estar com preço**: "The price is R$30 → O preço ___" dava «está R$30» como certa e marcava «é R$30» como errada. A raiz era a regra da unidade: *"Use estar (not ser) for prices"*. | A regra passa a dizer a verdade — o preço em si é com `ser` ("O preço é R$30", "São R$50"), e `estar` entra para como o preço **está** ("o tomate está caro esta semana"). O gabarito virou «é R$30»; o segundo item, que era "A bolsa é/está cara" (ambíguo), virou "Eu ___ cansado", que só aceita `estar`. O exemplo "Está R$50." saiu. |
| `a2/u11` | *"I studied at university **for** 4 years"* tinha como certa "Estudei na universidade **há** 4 anos", que significa *4 anos atrás*. | Gabarito corrigido para "por 4 anos". As outras duas continuam como distratores — cada uma diz outra coisa. |
| `a2/u4` | *"A Amazônia é a floresta **mais grande** do mundo"*, dois exercícios depois de a unidade ensinar que "mais grande" não existe. | "A Amazônia é a **maior** floresta do mundo." |
| `a1/u9` | "It is very windy outside" → "Está **muito ventando** lá fora." | "Está ventando muito lá fora." |
| `c2/u1` | "Os soldados ___ (partir)" com gabarito **«partira»** — singular com sujeito plural. | «partiram». |
| `c1/u4` | "Se eu soubesse que o sarcasmo **fosse ofendê-la**…" | "…que o sarcasmo **a ofenderia**…" |
| `b2/u3` | alternativa **"embasarão ter"** — texto corrompido. | "embasarão". |
| `a1/u3` | "Minha mãe é ___" com professor/médico/**dentista**/enfermeira: "dentista" é comum de dois gêneros, então havia duas respostas certas. | "dentista" virou "engenheiro". |
| `a1/u4` e `b1/u4` | cinco itens com **duas lacunas** na mesma frase ("A bolsa é ___ (red). → A bolsa é ___."). O áudio lia a resposta duas vezes, porque `spokenAnswer` troca todas as lacunas. | Uma lacuna só: "A bolsa é ___. (red)", "O prato ___ pelo chef." |
| `a1/u12` | "Where is the bank?" marcava "Onde é o banco?" como errada — é correto, e o próprio `placement-test.ts` já registrava essa armadilha. | Virou "The bank is on the corner", onde só uma opção serve. |
| `a1/u11` | "Eles estão com ___ depois de viajar de carro" → «enjoo», mas "sede" também cabia. | "Eles estão com ___ e não conseguem olhar para o celular no carro." |
| `b2/u5` | "Qual frase usa a colocação pronominal correta?" marcava **"Disseram-me"** como errada. É a forma padrão. | A pergunta passou a ser o que de fato testa — qual soa natural na fala do dia a dia — e diz que as duas primeiras estão corretas. |
| `c2/u1` | "Caso precise de ajuda, **avisar-te-ei** imediatamente" — quem avisaria seria o aluno. | "Caso **haja qualquer novidade**, avisar-te-ei imediatamente." |
| `c2/u2` | a explicação de gramática do C2 contrastava **«"Eu fui" vs "eu fui"»** — duas strings idênticas. | Virou a variável sociolinguística de verdade: *"Os menino chegou"* × *"Os meninos chegaram"*, e por que o estigma é social e não linguístico. |
| `a1/u3` | três itens de múltipla escolha com **duas** alternativas (meu/minha): cara ou coroa, e a estatística do professor acreditava. | Quatro alternativas (meu/minha/meus/minhas), com um item no plural. |
| `a1/u9` | "Ela ___ com frio porque **está** ventando" — a forma pedida estava na própria frase. | "…porque o vento não para." |

### 3.2 Curso de inglês — o gabarito estava errado

| onde | o que era | o que ficou |
| --- | --- | --- |
| `b2/u4` | **"Seldom ___ the old lighthouse keeper left his post"** com gabarito «did» — com "left" o auxiliar é "had", e a frase do gabarito era agramatical. Numa unidade B2 **sobre inversão**. | «had». |
| `b2/u8` | "___ I received the email, I would have replied" com gabarito **"Had I known"**, que não encaixa. | A frase virou "___ I **known about** the email…" e o gabarito, "Had" — que é o que o banco de palavras oferece. |
| `a1/u9` | **"This shoes are very…"** numa unidade A1. | "These shoes". |
| `b1/u5` | a instrução oferecia *should / ought to / must / have to / shouldn't* e o gabarito era **"must not"**, que não estava na lista. | A lista passou a incluir "must not" e "ought". |
| `a2/u6` | item com `can` / `can't` / «have to» / `cannot` — **"can't" e "cannot" são a mesma alternativa**. | "cannot" virou "has to". |
| `a2/u7` | erro comum registrado como **"She is always late. / She always is late."** — o campo do *errado* começava com a frase certa, que é o gabarito. | Só "She always is late.", e a nota ganhou o contraste completo. |
| `c1/u1` | o banco oferecia *"beat around the bush"* e o gabarito exigia **"beating"**. Quem copiava do banco errava, porque a comparação é exata. | O banco traz "beating around the bush" e a instrução avisa que a forma depende da frase. |
| `c2/u2` | "Which spelling is correct in British English?" descartava **"realize"** — o Oxford prefere `-ize`. | Virou "Which spelling is **NOT** used in British English?", com "center" como resposta. |
| quatro itens | `a1/u2`, `a1/u3`, `a1/u6` e `a2/u9` tinham a **resposta em português** num curso de inglês. Além de inverter o exercício, `drill.ts` manda a resposta para o áudio e a voz é `en-US`: saía um sintetizador inglês tentando ler português. | Reescritos com alternativas em inglês, mantendo o que cada um testava. |
| `a1/u1` | "Good ___ ! How are you? **(said in the morning)**" — o parêntese dava a resposta. | "(said at 8 a.m.)" |

### 3.3 "Erro comum" que não era erro

`commonMistakes` alimenta a atividade *"qual está certa?"*, e as alternativas
erradas de um item saem dos ✗ dos outros da mesma unidade. Quando o ✗ está
correto, o aluno que sabe a língua é marcado como errado — e a frase correta
circula como opção errada nas questões vizinhas.

Nove entradas do curso de português foram trocadas por erros que alunos
cometem de verdade, mantendo na nota o que cada uma ensinava de útil:

| unidade | o ✗ que não era erro | virou |
| --- | --- | --- |
| `a1/u4` | "O vestido é rosa." — **✗ e ✓ eram a mesma frase**, e a nota dizia que estava certa | "Os sapatos são **rosas**." → "são rosa" |
| `a1/u7` | "fica próximo ao hospital" | "fica **perto o** hospital" → "perto do" |
| `a1/u11` | "Eu tenho febre." (é o que um médico escreve) | "Eu **sou** com febre." → "estou com" |
| `a2/u3` | "Acho que não gosto." | "Acho **de que** é bom." → "Acho que" |
| `a2/u8` | "Pode me dar o **menu**?" | "Pode me dar **a** cardápio?" → "o cardápio" |
| `a2/u11` | "30 anos **de idade**" | "30 anos **velho**" |
| `b1/u5` | "Eu devo ir ao médico." | "Você deveria **de** descansar." |
| `a2/u9` | ✗ e ✓ eram frases sem relação | "Eu vou **viajei** para o Brasil." → "vou viajar" |
| `a1/u10` | os três erros eram invenções com hífen ("trabalha-mos", "trabalho-o", "trabalham-am") que ninguém comete — a atividade virava "escolha a que não é gibberish" | três erros reais: infinitivo não conjugado, `-a` com "eu", `-a` com "nós" |

### 3.4 O curso de inglês agora é britânico, e só

Dezesseis pares conviviam no curso: colour/color, centre/center,
organise/organize, cancelled/canceled, football/soccer, flat/apartment,
mum/mom, travelling/traveling… Como a resposta digitada é comparada letra a
letra, isso já mordia dentro de uma mesma unidade: `a2/u5` ensinava
"apartment" e "neighbor" no vocabulário e exigia "flat" e "neighbour" na
tradução. Escrevesse como escrevesse, o aluno errava um dos dois.

**68 trocas**, todas para a forma britânica, mais os efeitos colaterais que
elas criaram: dois "an flat" (artigo que ficou errado depois da troca),
quatro "downtown" (que é americano e virou "in the city centre"), um
"roommate" na fala de um diálogo (virou "flatmate"), e a nota de cultura de
`a1/u4`, que **contrasta** mom e mum e por isso teve o 'mom' devolvido.

Duas unidades ficaram intactas de propósito, porque a diferença é o assunto
delas: **Sociolinguistics** (`c2/u2`), que ensina lift/elevator e
flat/apartment, e **American Culture & Slang** (`b2/u6`), que ensina gonna,
wanna e o inglês falado nos Estados Unidos.

De quebra, "Water with gas is ___ water" e "Water without gas" — decalque do
português, não inglês de variedade nenhuma — viraram "Water with bubbles in
it" e "Water with no bubbles".

**O que guarda isso:** `tests/ingles-britanico.test.ts` varre tudo o que
está em inglês no currículo — título, vocabulário, exemplos, diálogo,
exercícios e erros comuns — procurando trinta e uma formas americanas, e
pula as duas unidades que são sobre elas. Conferi que ele quebra: devolvi
"neighbor" a uma tradução e a falha veio nomeando a unidade, a palavra, a
forma certa e a frase.

### 3.5 "tivera + particípio" virou "tinha + particípio"

`b2/u4` usava o duplo mais-que-perfeito em catorze lugares — "O cavaleiro
**tivera jurado** lealdade" —, inclusive na linha de gramática e na dica do
professor. "Tivera" já É o mais-que-perfeito de ter, então empilhar um
particípio dobra o tempo. Tudo passou para `tinha + particípio`, e a
explicação agora separa as duas formas que existem de verdade: a composta,
que é o que esta unidade treina e o que brasileiro escreve, e a sintética de
uma palavra só — jurara, partira, saíra —, que é assunto do C2 e continua
lá, correta. A alternativa "tivera" de um item de escolha virou "tinha",
porque deixou de ser uma opção plausível.

### 3.6 O que ficou de propósito

- 94 entradas de `extraVocab` que repetem palavras do `vocabulary` da mesma
  unidade (em `a1/u1` do inglês, todas as cinco). Não é erro, é curadoria.
- Seis perguntas duplicadas e doze perguntas sem contexto ("Which is
  correct?"). As últimas são um problema de **código**, não de conteúdo — ver
  §4, revisão espaçada.
- As afirmações das notas culturais que eu não publicaria sem checar (§3.7).

### 3.7 Fatos nas notas culturais que eu conferiria

Não são erros confirmados; são as afirmações que eu não publicaria sem
checar:

- *"as telenovelas da Globo alcançam 100 milhões de espectadores por noite"*
  — a população é ~215 milhões; as líderes fazem 30–40 milhões.
- *"Rede Globo é a quarta maior rede comercial do mundo"* — costuma ser
  citada como segunda.
- *"português é a 6ª língua mais falada, com 260+ milhões de falantes
  nativos"* — 260 milhões é o total; nativos são ~236 milhões.
- *"Brasil é o segundo maior mercado de produtos de beleza"* — costuma
  aparecer em quarto (segundo em cirurgia plástica).
- *"as Kombis amarelas do Rio"* — as vans do Rio não são amarelas.

As notas do curso de inglês (gorjeta 15–20% nos EUA, VAT embutido no Reino
Unido) estão corretas.

## 4. Código

### 4.1 Consertados

**A revisão mandava cartões em branco.** `activities.ts` gera "montar a
frase" e "qual está certo" com `question: ''` — por bom motivo, porque na
tela a pergunta são as fichas ou as opções. Mas errar um desses copia o item
para `ReviewItem`, e `/learn/<id>/revisar` é um flashcard que imprime
`question` e depois revela `expected`: o aluno via um cartão **vazio** e
depois uma resposta. Eram **594 itens**, e justamente os de produção, os
mais errados. O ditado era pior de outro jeito: `question` e `expected` eram
a mesma frase, então o cartão mostrava a resposta e depois a revelava.

O conserto é um campo novo, `recall` em `DrillItem` — o enunciado para
quando o item volta fora de contexto — e as telas que gravam a tentativa
mandam `recall ?? question`:

| item | o cartão agora diz |
| --- | --- |
| montar a frase | *Montar a frase: Sarah · Eu · sou* |
| qual está certo | *Corrija: Eu sou um médico.* |
| ditado | *Escreva em português: Good afternoon, teacher!* |

Para o ditado isso exigiu guardar o par (frase e tradução) em vez de só a
frase. E os **12 itens do currículo** que perguntavam "Which is correct?"
foram reescritos com contexto próprio — "How do you say 'eu concordo'?",
"Put in order: house / a / big" —, o que também os melhora como exercício,
porque agora pedem produção.

Dois detalhes que apareceram no caminho: um cognato cujo significado é a
própria palavra ("nuance" = "nuance") virava um cartão que mostrava a
resposta e a revelava, e passou a ser pulado; e a tela de revisão ganhou um
recuo para as linhas **que já estão no banco** com a pergunta vazia, porque
nenhum deploy conserta o passado.

`tests/revisao.test.ts` guarda os três: nenhum cartão sem enunciado, nenhum
que já mostre a resposta, nenhum enunciado que não diga nada. Desligando o
`recall`, o teste acusa 594.

**Resposta digitada comparada letra a letra.** 232 das 583 respostas
digitadas do curso de português têm acento, e quem estuda num teclado
americano não as digita. Mas perdoar acento em silêncio ensinaria errado:
"esta" e "está" são palavras diferentes, como "avo", "avó" e "avô".

Então `conferirTexto` devolve três coisas e não duas — `exato`,
`sem-acento`, `errado`. Sem acento **vale**, e a tela mostra a grafia
("escreve-se: você"). Pontuação e caixa saem da conta de vez: o ponto final
de uma tradução nunca foi o que o exercício mede.

E para as respostas que têm mais de uma forma boa existe agora
`tambemAceita`, um campo do item. Oito já usam: a forma feminina de
profissão e nacionalidade — o curso é para quem aprende português e a
persona dele é a Sarah, então recusar "Eu sou médica" reprovava a própria
aluna —, o artigo opcional antes do nome ("Eu sou a Maria" / "Eu sou
Maria"), "a gente" ao lado de "nós", "assistir televisão" ao lado de
"assistir à televisão", e "I have two brothers" ao lado de "I have got".

**`/api/results` confiava no cliente.** A rota recebia nível, porcentagem e
pontos fortes já prontos do navegador e gravava sem olhar: um POST à mão
punha um C2 no painel do professor, com um nome de qualquer tamanho. Agora
vão as **respostas**, e `calculateResult` — que é pura — fecha a nota no
servidor. O nome do nível saiu da tela para `lib/placement-test.ts`, porque
quem grava é o servidor. O nome do aluno é cortado em 80 caracteres, como
`/api/attempts` já fazia com os seus campos.

Conferido com `curl`: o POST antigo (com `level: "C2"` e sem respostas) volta
**400**; um nome de 500 caracteres é gravado com 80; e um teste respondido
de verdade no navegador gravou exatamente o que a tela mostrou — A1, 1 de
30, 3%. `tests/placement-test.test.ts` guarda a rota: ela tem de chamar
`calculateResult` e não pode ler `body.level`, `body.pct` nem os outros.

### 4.2 O que fica

**Áudio lê a resposta duas vezes.** `spokenAnswer()` em `lib/drill.ts` faz
`replace(/_{2,}/g, expected)` — global, então um item com duas lacunas sai
com a resposta repetida. Os cinco itens assim foram corrigidos no conteúdo
(§3.1), mas a função continua global: o próximo item de duas lacunas que
alguém escrever volta a falar errado. Vale trocar por substituir só a
primeira.

**`podeAgirComo` é usado em 4 rotas, não em todas.** Nome, dúvidas e tarefas
de música exigem sessão para quem tem senha; progresso, tentativas, revisão,
sotaque e pagamento aceitam só o `studentId`. Está documentado e é
defensável, mas é uma régua para duas coisas parecidas.

**`{ tipo: 'simulacao' }` em `podeAbrir()` nunca é consultado.** Nenhuma tela
pergunta por ele — as simulações são alcançadas por dentro de um módulo de
trilha, e o portão é o número do módulo. Hoje funciona; se um dia alguém puser
uma simulação no módulo 1, ela abre de graça sem ninguém perceber.

**Bloco `cena` sem conteúdo.** `lib/trilhas/tipos.ts` define `Cena` e
`PerguntaCena`, a view sabe desenhar com `SceneClip` — e **nenhuma das 39
lições tem um bloco `cena`**. O recurso está construído e vazio.

**Nove itens de prática das trilhas têm só 2 alternativas** (cara ou coroa).
Os três do `a1/u3` do português foram para quatro (§3.1); os das trilhas
ficaram.

**Detalhes:** `___  do you read books?` com espaço duplo; `ESTRUTURA` de `b2/u7` (PT) repete "-ção";
"critica" sem acento na explicação de `c2/u3` (EN); `levelName: ''` sai de
`calculateResult` e é sempre sobrescrito na tela.

---

## 5. Produto — o que eu faria nas próximas fases

**A conversa é o diferencial e está toda atrás da trava.** As 6 simulações
vivem em módulos 2+ das trilhas, e `podeAbrir` libera só o módulo 1. Ou seja:
ninguém experimenta aquilo que mais distingue o LinguaKit antes de pagar.
Botaria **uma** simulação curta no módulo 1 de Viagem. É a melhor página de
vendas que o produto já tem.

**O teste termina e não volta nunca mais.** Agora ele diz o que a pessoa
errou e em que unidade aquilo está. O passo seguinte é óbvio e pequeno:
transformar cada "O curso ensina isto em: *Food & Eating*" num **link para a
unidade**, e guardar os erros do teste como fila de revisão inicial. A pessoa
entra no curso já com cinco cartas para revisar, em vez de uma tela vazia que
só enche depois de errar.

**Nada avisa que ficaram questões em branco.** "Próxima seção" avança com
tudo em branco e o branco derruba o nível. Um "você deixou 4 sem responder —
seguir assim?" custa pouco.

**O selo de nível ao lado de cada questão (A1…C2) entrega o jogo.** Quem
quiser inflar o resultado sabe exatamente onde chutar. Eu tiraria da tela do
teste e deixaria só na revisão do fim, onde ele ajuda.

**Unidade cujo exercício não bate com o título.** `a2/u5` do português chama-se
"Home & Living — Describing your home and neighbourhood" e os quatro blocos
treinam "há + tempo". Vocabulário de casa não é exercitado em lugar nenhum.

**Promessa não cumprida na explicação.** `b2/u4` (PT) diz que literatura usa
"o futuro do subjuntivo extensivamente" e a unidade não traz um exemplo
sequer dele.

**Duas coisas que eu construiria, em ordem de retorno:**

1. **Terminar o teste de conteúdo.** Metade do que está neste relatório foi
   encontrada por script em dois minutos. Três classes já viraram teste e
   não voltam: o viés de posição (`tests/girar.test.ts`), a mistura de
   variedades do inglês (`tests/ingles-britanico.test.ts`) e o cartão de
   revisão impossível (`tests/revisao.test.ts`). Faltam as outras, que cabem
   no mesmo molde: resposta fora do range, opção repetida, lacuna faltando,
   resposta já dentro da pergunta, `wrong === correct`.
2. **Revisão que fecha o ciclo com o teste.** O produto já tem Leitner, já
   tem registro de tentativa e agora tem o gabarito do teste. Ligar os três é
   a diferença entre "fiz um teste" e "tenho um plano".

**Limpeza:** a conta de teste *teste.visual@exemplo.test*
(`cmx0yv4qr000251lgsjn4r5tk`) continua na branch `dev` do Neon.

---

## Apêndice — como medi

Scripts ad-hoc sobre os módulos importados: contagem de distribuição de
índice por banco, varredura estrutural dos dois currículos (181 achados),
varredura das trilhas/simulações/músicas, comparação britânico×americano nas
respostas digitadas, e busca da fórmula de giro — sete candidatas medidas
contra `calculateResult` e contra os blocos do currículo, que foi como a
ressonância do passo `+2` apareceu.

O que desses scripts valia guardar virou `tests/girar.test.ts`; o resto ficou
fora do repo.
