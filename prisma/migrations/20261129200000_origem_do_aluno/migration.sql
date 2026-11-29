-- De onde cada aluno veio, no banco do próprio LinguaKit.
--
-- Atribuição de primeira parte. Responde "esta venda veio de qual anúncio"
-- sem depender do painel de plataforma nenhuma — que só conta o que ela
-- mesma vê, que some quando o visitante usa bloqueador, e que deixa de
-- existir no dia em que a conta de anúncios for suspensa.
--
-- Tudo nulo: todo aluno que já existe continua existindo sem origem, e
-- "sem origem" é uma resposta honesta — essas pessoas chegaram antes de
-- haver campanha.
--
-- Valores já chegam limpos de lib/origem.ts (minúsculas, sem espaço, 64
-- caracteres). O limite está lá e não aqui porque é regra de produto, não
-- de armazenamento; o banco não precisa recusar um nome de campanha longo,
-- precisa é não receber um.
ALTER TABLE "Student" ADD COLUMN "origem"   TEXT;
ALTER TABLE "Student" ADD COLUMN "campanha" TEXT;
ALTER TABLE "Student" ADD COLUMN "conteudo" TEXT;

-- O painel agrupa por origem para dizer quanto cada anúncio trouxe, e isso
-- passa a ser a consulta mais frequente da tela de alunos.
CREATE INDEX "Student_origem_idx" ON "Student"("origem");
