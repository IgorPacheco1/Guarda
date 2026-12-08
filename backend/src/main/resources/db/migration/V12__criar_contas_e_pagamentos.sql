-- =============================================================================
-- V12: contas a pagar e a receber, e os pagamentos (M9, #301, ADR-0039).
--
-- A conta guarda o que a pessoa combinou (descrição, valor previsto, categoria, primeiro
-- vencimento e a repetição). Os vencimentos de uma conta que se repete NÃO são gravados: o
-- backend calcula pela regra. Só o pagamento de um vencimento é gravado, ligado ao lançamento
-- (transacao) que ele gerou.
--
-- Pagar ou receber depende da categoria, como nos lançamentos: a conta não tem coluna tipo.
--
-- Fonte: docs/architecture/domain-model.md e docs/architecture/schema.dbml.
-- Regra do Flyway: depois de aplicada, esta migration NUNCA é editada.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- conta: uma conta a pagar ou a receber, com ou sem repetição.
-- -----------------------------------------------------------------------------
CREATE TABLE conta (
    id                   UUID           NOT NULL DEFAULT gen_random_uuid(),
    usuario_id           UUID           NOT NULL,
    categoria_id         UUID           NOT NULL,
    -- Obrigatória, ao contrário do lançamento: é o que identifica a conta na lista ("Aluguel").
    descricao            VARCHAR(255)   NOT NULL,
    -- O valor previsto. Ao pagar, a pessoa confirma o valor de verdade (a conta de luz muda).
    valor                NUMERIC(19, 2) NOT NULL,
    -- O primeiro vencimento; os próximos saem da repetição.
    primeiro_vencimento  DATE           NOT NULL,
    repeticao            VARCHAR(10)    NOT NULL,
    -- Só na parcelada: em quantas vezes.
    parcelas             INTEGER,
    criado_em            TIMESTAMPTZ    NOT NULL DEFAULT now(),
    atualizado_em        TIMESTAMPTZ    NOT NULL DEFAULT now(),

    CONSTRAINT pk_conta PRIMARY KEY (id),
    -- Alvo da chave estrangeira composta do pagamento (abaixo): o id já é único, e o par
    -- (id, usuario_id) também, mas o PostgreSQL só aceita uma FK que aponte para um UNIQUE.
    CONSTRAINT uk_conta_id_usuario UNIQUE (id, usuario_id),
    CONSTRAINT ck_conta_valor_positivo CHECK (valor > 0),
    CONSTRAINT ck_conta_descricao_nao_vazia CHECK (char_length(trim(descricao)) > 0),
    CONSTRAINT ck_conta_repeticao CHECK (repeticao IN ('NAO_REPETE', 'MENSAL', 'ANUAL', 'PARCELADA')),
    -- Parcelas só na parcelada, e então de 2 a 120 (10 anos todo mês). Nas outras, vazia.
    -- O "IS NOT NULL" é necessário: num CHECK, uma comparação com nulo não reprova a linha
    -- (dá "desconhecido", que o PostgreSQL aceita), e uma parcelada sem parcelas passaria.
    CONSTRAINT ck_conta_parcelas CHECK (
        (repeticao = 'PARCELADA' AND parcelas IS NOT NULL AND parcelas BETWEEN 2 AND 120)
        OR (repeticao <> 'PARCELADA' AND parcelas IS NULL)),
    -- Excluir a conta da pessoa (LGPD) leva as contas junto.
    CONSTRAINT fk_conta_usuario FOREIGN KEY (usuario_id)
        REFERENCES usuario (id) ON DELETE CASCADE,
    -- Como na transacao: não dá para apagar uma categoria que ainda tem contas.
    CONSTRAINT fk_conta_categoria FOREIGN KEY (categoria_id)
        REFERENCES categoria (id) ON DELETE RESTRICT
);

-- A tela Contas e o Mês listam as contas de uma pessoa. O PostgreSQL não indexa FK sozinho.
CREATE INDEX idx_conta_usuario ON conta (usuario_id);
CREATE INDEX idx_conta_categoria ON conta (categoria_id);


-- -----------------------------------------------------------------------------
-- conta_pagamento: um vencimento pago (ou recebido) e o lançamento que ele gerou.
-- -----------------------------------------------------------------------------
CREATE TABLE conta_pagamento (
    id            UUID         NOT NULL DEFAULT gen_random_uuid(),
    usuario_id    UUID         NOT NULL,
    conta_id      UUID         NOT NULL,
    -- Qual vencimento foi pago (a data calculada pela regra), e não a data do pagamento: essa
    -- fica no lançamento, e pode ser outra (pagou atrasado ou adiantado).
    vencimento    DATE         NOT NULL,
    transacao_id  UUID         NOT NULL,
    criado_em     TIMESTAMPTZ  NOT NULL DEFAULT now(),

    CONSTRAINT pk_conta_pagamento PRIMARY KEY (id),
    -- Um vencimento é pago uma vez só. Também serve de índice para a FK da conta.
    CONSTRAINT uk_conta_pagamento_vencimento UNIQUE (conta_id, vencimento),
    -- Um lançamento paga um vencimento só.
    CONSTRAINT uk_conta_pagamento_transacao UNIQUE (transacao_id),
    -- Composta: o pagamento só aponta para uma conta da MESMA pessoa. A verificação da FK não
    -- passa pelo RLS, então sem isto um id de conta de outra pessoa seria aceito. Excluir a conta
    -- apaga os pagamentos (e não os lançamentos, que continuam no Mês).
    CONSTRAINT fk_conta_pagamento_conta FOREIGN KEY (conta_id, usuario_id)
        REFERENCES conta (id, usuario_id) ON DELETE CASCADE,
    -- Excluir o lançamento pela tela dele libera o vencimento: o pagamento some junto.
    CONSTRAINT fk_conta_pagamento_transacao FOREIGN KEY (transacao_id)
        REFERENCES transacao (id) ON DELETE CASCADE,
    CONSTRAINT fk_conta_pagamento_usuario FOREIGN KEY (usuario_id)
        REFERENCES usuario (id) ON DELETE CASCADE
);

CREATE INDEX idx_conta_pagamento_usuario ON conta_pagamento (usuario_id);


-- -----------------------------------------------------------------------------
-- RLS (ADR-0034): como na transacao, cada pessoa só lê e grava as próprias linhas. As
-- permissões do guarda_app vêm sozinhas, pelos privilégios padrão da V9.
-- -----------------------------------------------------------------------------
ALTER TABLE conta ENABLE ROW LEVEL SECURITY;
CREATE POLICY conta_da_pessoa ON conta
    USING (usuario_id = usuario_logado())
    WITH CHECK (usuario_id = usuario_logado());

ALTER TABLE conta_pagamento ENABLE ROW LEVEL SECURITY;
CREATE POLICY conta_pagamento_da_pessoa ON conta_pagamento
    USING (usuario_id = usuario_logado())
    WITH CHECK (usuario_id = usuario_logado());
