-- A chave de cada entrega do webhook, para o mesmo aviso não contar duas vezes.
--
-- A doc da Kiwify diz, com estas palavras, que o mesmo evento PODE chegar mais
-- de uma vez: entrega falha é reenviada "algumas vezes" com intervalos de 1 a
-- 10 minutos, existe reenvio manual no painel, e a assinatura não carrega
-- carimbo de tempo nem id de entrega — então ela não protege contra repetição.
-- A recomendação da própria doc é deduplicar por order_id + evento, e por
-- subscription_id + evento nos eventos sem pedido (período de teste).
--
-- Até agora cada reenvio criava um aviso NOVO. O estrago maior não é a linha
-- repetida: é que um `order_approved` reentregue DEPOIS de um reembolso
-- devolveria o acesso a quem já recebeu o dinheiro de volta.
--
-- ÚNICO NO BANCO, e não um `if` no código: duas entregas simultâneas passariam
-- as duas por um `findFirst` antes de qualquer uma gravar. Quem tem de recusar
-- a segunda é o Postgres.
--
-- Nulo quando o aviso não traz nenhum dos dois ids. O Postgres considera nulos
-- distintos entre si, então esses continuam entrando — é o caso estranho, e
-- barrá-lo perderia dinheiro que já foi registrado.
ALTER TABLE "PaymentNotice" ADD COLUMN "orderId"     TEXT;
ALTER TABLE "PaymentNotice" ADD COLUMN "deliveryKey" TEXT;
ALTER TABLE "PaymentNotice" ADD COLUMN "productId"   TEXT;

CREATE UNIQUE INDEX "PaymentNotice_deliveryKey_key" ON "PaymentNotice"("deliveryKey");
