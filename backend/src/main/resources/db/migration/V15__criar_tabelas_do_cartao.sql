-- =============================================================================
-- V15: cartão de crédito (M12, #402, ADR-0045).
--
-- Cada parcela de uma compra é um lançamento normal na "transacao": o saldo, a Busca, o PDF e a
-- exportação não mudam. Estas tabelas guardam só o que é do cartão:
--
--   - cartao: apelido, cor, dias de fechamento e de vencimento, e o limite (opcional).
--   - cartao_lancamento: de que cartão, compra, parcela e fatura é um lançamento.
--   - cartao_fatura_paga: a marca de "paga". Não cria lançamento: a compra é o gasto.
--
-- O número, a validade e o código do cartão NÃO são guardados: não existe coluna para eles, e não se
-- cria uma. O que não é guardado não vaza.
--
-- Fonte: docs/architecture/domain-model.md e docs/architecture/schema.dbml.
-- Regra do Flyway: depois de aplicada, esta migration NUNCA é editada.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- cartao: um cartão de crédito da pessoa.
-- -----------------------------------------------------------------------------
CREATE TABLE cartao (
    id                   UUID           NOT NULL DEFAULT gen_random_uuid(),
    usuario_id           UUID           NOT NULL,
    -- Como a pessoa chama o cartão ("Roxinho").
    apelido              VARCHAR(50)    NOT NULL,
    -- Uma cor da mesma lista das categorias, conferida no Java (V7): cor nova não pede migration.
    cor                  VARCHAR(20)    NOT NULL,
    -- De 1 a 31. Num mês mais curto, vale o último dia.
    dia_fechamento       INTEGER        NOT NULL,
    dia_vencimento       INTEGER        NOT NULL,
    -- Opcional e só informativo.
    limite               NUMERIC(19, 2),
    -- Se a fatura aparece junto das próximas contas do Mês.
    nas_proximas_contas  BOOLEAN        NOT NULL DEFAULT TRUE,
    -- Fora de uso: some das escolhas, e as compras antigas continuam no histórico.
    arquivado            BOOLEAN        NOT NULL DEFAULT FALSE,
    criado_em            TIMESTAMPTZ    NOT NULL DEFAULT now(),
    atualizado_em        TIMESTAMPTZ    NOT NULL DEFAULT now(),

    CONSTRAINT pk_cartao PRIMARY KEY (id),
    -- Alvo das chaves estrangeiras compostas abaixo.
    CONSTRAINT uk_cartao_id_usuario UNIQUE (id, usuario_id),
    CONSTRAINT ck_cartao_apelido_nao_vazio CHECK (char_length(trim(apelido)) > 0),
    -- Um número de cartão tem de 13 a 19 dígitos. A API já recusa, com uma explicação; esta é a última
    -- barreira, para nenhum erro no código deixar um número de cartão chegar ao banco.
    CONSTRAINT ck_cartao_apelido_sem_numero CHECK (char_length(regexp_replace(apelido, '[^0-9]', '', 'g')) < 13),
    CONSTRAINT ck_cartao_dia_fechamento CHECK (dia_fechamento BETWEEN 1 AND 31),
    CONSTRAINT ck_cartao_dia_vencimento CHECK (dia_vencimento BETWEEN 1 AND 31),
    CONSTRAINT ck_cartao_limite_positivo CHECK (limite > 0),
    -- Excluir a conta da pessoa (LGPD) leva os cartões junto.
    CONSTRAINT fk_cartao_usuario FOREIGN KEY (usuario_id)
        REFERENCES usuario (id) ON DELETE CASCADE
);

-- As telas listam os cartões de uma pessoa. O PostgreSQL não indexa FK sozinho.
CREATE INDEX idx_cartao_usuario ON cartao (usuario_id);


-- -----------------------------------------------------------------------------
-- cartao_lancamento: a parte do lançamento que só o cartão precisa.
-- -----------------------------------------------------------------------------

-- Alvo da chave estrangeira composta: o id já é único, mas o PostgreSQL só aceita uma FK que aponte
-- para um UNIQUE do par.
ALTER TABLE transacao ADD CONSTRAINT uk_transacao_id_usuario UNIQUE (id, usuario_id);

CREATE TABLE cartao_lancamento (
    id              UUID         NOT NULL DEFAULT gen_random_uuid(),
    usuario_id      UUID         NOT NULL,
    transacao_id    UUID         NOT NULL,
    cartao_id       UUID         NOT NULL,
    -- O mesmo em todas as parcelas da compra. Vem do aparelho, para um reenvio não duplicar (#19).
    compra_id       UUID         NOT NULL,
    -- "3 de 10". À vista é 1 de 1.
    parcela         INTEGER      NOT NULL,
    total_parcelas  INTEGER      NOT NULL,
    -- A fatura, pelo mês do VENCIMENTO, sempre no dia 1. É gravada na hora da compra: mudar o dia de
    -- fechamento do cartão depois não mexe nas faturas que já existem.
    mes_da_fatura   DATE         NOT NULL,
    criado_em       TIMESTAMPTZ  NOT NULL DEFAULT now(),

    CONSTRAINT pk_cartao_lancamento PRIMARY KEY (id),
    -- Um lançamento é de uma compra só.
    CONSTRAINT uk_cartao_lancamento_transacao UNIQUE (transacao_id),
    -- Cada parcela entra uma vez. Com a pessoa junto: o id da compra vem do aparelho, e o de uma
    -- pessoa não pode atrapalhar (nem revelar) o de outra.
    CONSTRAINT uk_cartao_lancamento_parcela UNIQUE (usuario_id, compra_id, parcela),
    CONSTRAINT ck_cartao_lancamento_parcelas CHECK (
        total_parcelas BETWEEN 1 AND 24 AND parcela BETWEEN 1 AND total_parcelas),
    CONSTRAINT ck_cartao_lancamento_mes_da_fatura CHECK (EXTRACT(DAY FROM mes_da_fatura) = 1),
    -- Compostas: o lançamento e o cartão são da MESMA pessoa. A verificação da FK não passa pelo RLS,
    -- então sem isto um id de outra pessoa seria aceito.
    -- Excluir o lançamento, por qualquer tela, tira ele da fatura.
    CONSTRAINT fk_cartao_lancamento_transacao FOREIGN KEY (transacao_id, usuario_id)
        REFERENCES transacao (id, usuario_id) ON DELETE CASCADE,
    -- Um cartão com compras não pode ser excluído, só arquivado.
    CONSTRAINT fk_cartao_lancamento_cartao FOREIGN KEY (cartao_id, usuario_id)
        REFERENCES cartao (id, usuario_id) ON DELETE RESTRICT,
    CONSTRAINT fk_cartao_lancamento_usuario FOREIGN KEY (usuario_id)
        REFERENCES usuario (id) ON DELETE CASCADE
);

-- A fatura soma as compras de um cartão num mês. Também serve à FK do cartão.
CREATE INDEX idx_cartao_lancamento_fatura ON cartao_lancamento (cartao_id, mes_da_fatura);


-- -----------------------------------------------------------------------------
-- cartao_fatura_paga: uma linha por fatura marcada como paga. Desfazer apaga a linha.
-- -----------------------------------------------------------------------------
CREATE TABLE cartao_fatura_paga (
    id             UUID         NOT NULL DEFAULT gen_random_uuid(),
    usuario_id     UUID         NOT NULL,
    cartao_id      UUID         NOT NULL,
    mes_da_fatura  DATE         NOT NULL,
    -- O dia em que a pessoa pagou.
    paga_em        DATE         NOT NULL,
    criado_em      TIMESTAMPTZ  NOT NULL DEFAULT now(),

    CONSTRAINT pk_cartao_fatura_paga PRIMARY KEY (id),
    -- Uma fatura é paga uma vez só. Também serve de índice para a FK do cartão.
    CONSTRAINT uk_cartao_fatura_paga_fatura UNIQUE (cartao_id, mes_da_fatura),
    CONSTRAINT ck_cartao_fatura_paga_mes_da_fatura CHECK (EXTRACT(DAY FROM mes_da_fatura) = 1),
    CONSTRAINT fk_cartao_fatura_paga_cartao FOREIGN KEY (cartao_id, usuario_id)
        REFERENCES cartao (id, usuario_id) ON DELETE CASCADE,
    CONSTRAINT fk_cartao_fatura_paga_usuario FOREIGN KEY (usuario_id)
        REFERENCES usuario (id) ON DELETE CASCADE
);

CREATE INDEX idx_cartao_fatura_paga_usuario ON cartao_fatura_paga (usuario_id);


-- -----------------------------------------------------------------------------
-- RLS (ADR-0034): cada pessoa só lê e grava as próprias linhas. As permissões do guarda_app vêm
-- sozinhas, pelos privilégios padrão da V9.
-- -----------------------------------------------------------------------------
ALTER TABLE cartao ENABLE ROW LEVEL SECURITY;
CREATE POLICY cartao_da_pessoa ON cartao
    USING (usuario_id = usuario_logado())
    WITH CHECK (usuario_id = usuario_logado());

ALTER TABLE cartao_lancamento ENABLE ROW LEVEL SECURITY;
CREATE POLICY cartao_lancamento_da_pessoa ON cartao_lancamento
    USING (usuario_id = usuario_logado())
    WITH CHECK (usuario_id = usuario_logado());

ALTER TABLE cartao_fatura_paga ENABLE ROW LEVEL SECURITY;
CREATE POLICY cartao_fatura_paga_da_pessoa ON cartao_fatura_paga
    USING (usuario_id = usuario_logado())
    WITH CHECK (usuario_id = usuario_logado());
