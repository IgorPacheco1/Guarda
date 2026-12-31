-- =============================================================================
-- V14: a conta de todo mês pode ter um fim (M12, #400, nota no ADR-0039).
--
-- Em quantos meses a conta acaba (12 meses de academia). Vazio = sem fim, como até agora: as contas
-- que já existem não mudam.
--
-- É uma coluna própria, e não a "parcelas": a parcelada divide uma compra ("parcela 3 de 10"), e a de
-- todo mês é um compromisso que acaba. Assim o CHECK de cada uma continua simples.
--
-- Fonte: docs/architecture/domain-model.md e docs/architecture/schema.dbml.
-- Regra do Flyway: depois de aplicada, esta migration NUNCA é editada.
-- =============================================================================

ALTER TABLE conta
    ADD COLUMN meses INTEGER,
    ADD CONSTRAINT ck_conta_meses CHECK (
        meses IS NULL OR (repeticao = 'MENSAL' AND meses BETWEEN 2 AND 120));
