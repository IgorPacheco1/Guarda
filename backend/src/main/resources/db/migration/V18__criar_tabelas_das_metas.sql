-- =============================================================================
-- V18: metas de economia (M13, #442, ADR-0047).
--
--   - meta: o que a pessoa quer juntar, com prazo opcional.
--   - meta_movimento: cada vez que ela guardou ou retirou.
--
-- Guardar não é gasto: os movimentos ficam FORA da "transacao", e por isso o saldo, a Busca, o PDF e todas
-- as somas que já existem nem sabem deles. O total guardado também não é uma coluna: é sempre a soma dos
-- movimentos, e não há como os dois ficarem diferentes.
--
-- Fonte: docs/architecture/domain-model.md e docs/architecture/schema.dbml.
-- Regra do Flyway: depois de aplicada, esta migration NUNCA é editada.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- meta: um objetivo ("Viagem para a praia", R$ 3.000,00).
-- -----------------------------------------------------------------------------
CREATE TABLE meta (
    id             UUID           NOT NULL DEFAULT gen_random_uuid(),
    usuario_id     UUID           NOT NULL,
    nome           VARCHAR(50)    NOT NULL,
    valor          NUMERIC(19, 2) NOT NULL,
    -- Das mesmas listas das categorias, conferidas no Java (V7): um ícone novo não pede migration.
    icone          VARCHAR(30)    NOT NULL,
    cor            VARCHAR(20)    NOT NULL,
    -- O mês em que a pessoa quer chegar lá, sempre no dia 1. Nulo = sem prazo.
    mes_do_prazo   DATE,
    -- Fora da lista. Os movimentos continuam.
    arquivada      BOOLEAN        NOT NULL DEFAULT FALSE,
    criado_em      TIMESTAMPTZ    NOT NULL DEFAULT now(),
    atualizado_em  TIMESTAMPTZ    NOT NULL DEFAULT now(),

    CONSTRAINT pk_meta PRIMARY KEY (id),
    -- Alvo da chave estrangeira composta do movimento.
    CONSTRAINT uk_meta_id_usuario UNIQUE (id, usuario_id),
    CONSTRAINT ck_meta_nome_nao_vazio CHECK (char_length(trim(nome)) > 0),
    CONSTRAINT ck_meta_valor_positivo CHECK (valor > 0),
    CONSTRAINT ck_meta_mes_do_prazo CHECK (EXTRACT(DAY FROM mes_do_prazo) = 1),
    -- Excluir a conta da pessoa (LGPD) leva as metas junto.
    CONSTRAINT fk_meta_usuario FOREIGN KEY (usuario_id)
        REFERENCES usuario (id) ON DELETE CASCADE
);

-- As telas listam as metas de uma pessoa. O PostgreSQL não indexa FK sozinho.
CREATE INDEX idx_meta_usuario ON meta (usuario_id);


-- -----------------------------------------------------------------------------
-- meta_movimento: guardar ou retirar. Desfazer apaga a linha.
-- -----------------------------------------------------------------------------
CREATE TABLE meta_movimento (
    -- Vem do aparelho, como o da transacao (#19): reenviar o mesmo movimento não guarda duas vezes.
    id          UUID           NOT NULL DEFAULT gen_random_uuid(),
    usuario_id  UUID           NOT NULL,
    meta_id     UUID           NOT NULL,
    tipo        VARCHAR(10)    NOT NULL,
    -- Sempre positivo: quem diz se entrou ou saiu é o tipo.
    valor       NUMERIC(19, 2) NOT NULL,
    data        DATE           NOT NULL,
    criado_em   TIMESTAMPTZ    NOT NULL DEFAULT now(),

    CONSTRAINT pk_meta_movimento PRIMARY KEY (id),
    CONSTRAINT ck_meta_movimento_tipo CHECK (tipo IN ('GUARDAR', 'RETIRAR')),
    CONSTRAINT ck_meta_movimento_valor_positivo CHECK (valor > 0),
    -- Composta: o movimento só se liga a uma meta da MESMA pessoa. A verificação da FK não passa pelo RLS,
    -- então sem isto o id da meta de outra pessoa seria aceito. Excluir a meta apaga os movimentos.
    CONSTRAINT fk_meta_movimento_meta FOREIGN KEY (meta_id, usuario_id)
        REFERENCES meta (id, usuario_id) ON DELETE CASCADE,
    CONSTRAINT fk_meta_movimento_usuario FOREIGN KEY (usuario_id)
        REFERENCES usuario (id) ON DELETE CASCADE
);

-- A tela da meta lista os movimentos dela por data. Também serve à FK da meta.
CREATE INDEX idx_meta_movimento_meta ON meta_movimento (meta_id, data);
-- O Mês soma o que a pessoa guardou num período, em todas as metas. Também serve à FK da pessoa.
CREATE INDEX idx_meta_movimento_usuario_data ON meta_movimento (usuario_id, data);


-- -----------------------------------------------------------------------------
-- RLS (ADR-0034): cada pessoa só lê e grava as próprias linhas. As permissões do guarda_app vêm
-- sozinhas, pelos privilégios padrão da V9.
-- -----------------------------------------------------------------------------
ALTER TABLE meta ENABLE ROW LEVEL SECURITY;
CREATE POLICY meta_da_pessoa ON meta
    USING (usuario_id = usuario_logado())
    WITH CHECK (usuario_id = usuario_logado());

ALTER TABLE meta_movimento ENABLE ROW LEVEL SECURITY;
CREATE POLICY meta_movimento_da_pessoa ON meta_movimento
    USING (usuario_id = usuario_logado())
    WITH CHECK (usuario_id = usuario_logado());
