-- Apagar um aluno passa a apagar o que é dele, pelo banco.
--
-- Como era: as seis chaves estrangeiras eram RESTRICT, então `DELETE /api/
-- students/<id>` tinha de limpar as seis tabelas na ordem certa, à mão, antes
-- de apagar a pessoa. Funcionava — e é uma armadilha com data marcada: no dia
-- em que o schema ganhar a sétima tabela ligada a Student e ninguém lembrar de
-- acrescentar a linha, apagar um aluno começa a falhar com erro de chave
-- estrangeira. Pior, falha NO MEIO: as tabelas anteriores já foram limpas e a
-- pessoa continua existindo, pela metade.
--
-- Com CASCADE a regra mora onde estão os dados, vale para qualquer caminho
-- (rota, script, console do Neon) e não tem como esquecer uma tabela nova.
--
-- O que NÃO entra no cascade: PaymentNotice. Ele não tem chave estrangeira de
-- propósito — é o registro do que a Kiwify disse, e precisa existir mesmo
-- quando ainda não há aluno nenhum com aquele e-mail. A rota continua
-- apagando os avisos pelo id E pelo e-mail.

ALTER TABLE "TestResult"      DROP CONSTRAINT "TestResult_studentId_fkey";
ALTER TABLE "ReviewItem"      DROP CONSTRAINT "ReviewItem_studentId_fkey";
ALTER TABLE "ExerciseAttempt" DROP CONSTRAINT "ExerciseAttempt_studentId_fkey";
ALTER TABLE "StudentLesson"   DROP CONSTRAINT "StudentLesson_studentId_fkey";
ALTER TABLE "MusicNote"       DROP CONSTRAINT "MusicNote_studentId_fkey";
ALTER TABLE "Question"        DROP CONSTRAINT "Question_studentId_fkey";

ALTER TABLE "TestResult" ADD CONSTRAINT "TestResult_studentId_fkey"
  FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ReviewItem" ADD CONSTRAINT "ReviewItem_studentId_fkey"
  FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ExerciseAttempt" ADD CONSTRAINT "ExerciseAttempt_studentId_fkey"
  FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StudentLesson" ADD CONSTRAINT "StudentLesson_studentId_fkey"
  FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MusicNote" ADD CONSTRAINT "MusicNote_studentId_fkey"
  FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Question" ADD CONSTRAINT "Question_studentId_fkey"
  FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Os índices, um por consulta que existe de verdade no código.
--
-- Nenhum destes é adivinhação: cada um casa, na mesma ordem de colunas, com
-- uma consulta que já está escrita. Índice que ninguém usa não é grátis — ele
-- custa em cada escrita e em cada backup.

-- app/api/attempts GET: um aluno, do mais recente para o mais antigo. É a
-- tabela que cresce mais rápido do banco (uma linha por item respondido).
CREATE INDEX "ExerciseAttempt_studentId_answeredAt_idx"
  ON "ExerciseAttempt"("studentId", "answeredAt");

-- app/students/[id]: as aulas de UM aluno ordenadas por quando foram feitas. O
-- índice único (studentId, moduleId, unitIndex) serve ao filtro, não à ordem.
CREATE INDEX "StudentLesson_studentId_completedAt_idx"
  ON "StudentLesson"("studentId", "completedAt");

-- app/painel/duvidas: a fila de trabalho do professor, `ORDER BY answeredAt,
-- createdAt`, sem filtro nenhum — sem índice é ler a tabela toda e ordenar.
CREATE INDEX "Question_answeredAt_createdAt_idx"
  ON "Question"("answeredAt", "createdAt");

-- lib/pagamento aplicarPagamentoPendente: por e-mail, só os pendentes, mais
-- recente primeiro. É o caminho de quem acabou de pagar e está esperando o
-- acesso abrir, então é o que não pode ficar lento.
CREATE INDEX "PaymentNotice_email_appliedAt_createdAt_idx"
  ON "PaymentNotice"("email", "appliedAt", "createdAt");

-- lib/pagamento pagamentosSemDono: a lista do painel.
CREATE INDEX "PaymentNotice_studentId_createdAt_idx"
  ON "PaymentNotice"("studentId", "createdAt");

-- E os dois antigos saem: cada um é PREFIXO de um dos compostos acima, então o
-- Postgres já os atende por ali. Manter os dois seria pagar escrita duas vezes
-- pela mesma leitura.
DROP INDEX "PaymentNotice_email_idx";
DROP INDEX "PaymentNotice_studentId_idx";
