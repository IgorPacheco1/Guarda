-- =============================================================================
-- V16: o total da fatura quando ela foi marcada como paga (M12, #405, ADR-0045).
--
-- O total da fatura continua sendo calculado, somando as compras. Este é outro dado: quanto a pessoa
-- pagou. Com ele, uma fatura paga que recebe uma compra depois continua paga, e o app avisa que o
-- total mudou.
--
-- Pode ser negativo: uma fatura só com estornos é um crédito. Sem valor padrão, porque nenhuma versão
-- publicada grava nesta tabela ainda.
--
-- Fonte: docs/architecture/domain-model.md e docs/architecture/schema.dbml.
-- Regra do Flyway: depois de aplicada, esta migration NUNCA é editada.
-- =============================================================================

ALTER TABLE cartao_fatura_paga
    ADD COLUMN total NUMERIC(19, 2) NOT NULL;
