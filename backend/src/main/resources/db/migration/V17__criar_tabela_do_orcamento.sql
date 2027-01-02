-- =============================================================================
-- V17: orçamento por categoria (M13, #438, ADR-0046).
--
-- Cada linha é uma decisão da pessoa: "a partir deste mês, o limite desta categoria é este". O limite de
-- um mês é o mais recente que começou até ele, então não é preciso uma linha nova a cada virada, e mudar
-- o limite não altera os meses que já passaram.
--
-- O gasto NÃO fica aqui: é a mesma soma dos lançamentos que o resumo do Mês já faz.
--
-- Fonte: docs/architecture/domain-model.md e docs/architecture/schema.dbml.
-- Regra do Flyway: depois de aplicada, esta migration NUNCA é editada.
-- =============================================================================

CREATE TABLE orcamento_limite (
    id             UUID           NOT NULL DEFAULT gen_random_uuid(),
    usuario_id     UUID           NOT NULL,
    categoria_id   UUID           NOT NULL,
    -- O primeiro mês em que vale, sempre no dia 1.
    mes_inicio     DATE           NOT NULL,
    -- Nulo = sem limite a partir deste mês. Assim, tirar o limite não apaga o que valia antes.
    valor          NUMERIC(19, 2),
    criado_em      TIMESTAMPTZ    NOT NULL DEFAULT now(),
    atualizado_em  TIMESTAMPTZ    NOT NULL DEFAULT now(),

    CONSTRAINT pk_orcamento_limite PRIMARY KEY (id),
    -- Mudar duas vezes no mesmo mês troca o valor daquela linha. Também é o índice da consulta "qual é o
    -- limite em vigor neste mês?" e da FK da pessoa.
    CONSTRAINT uk_orcamento_limite_mes UNIQUE (usuario_id, categoria_id, mes_inicio),
    -- Com nulo, a comparação dá "desconhecido", e o CHECK aceita: é o "sem limite".
    CONSTRAINT ck_orcamento_limite_valor_positivo CHECK (valor > 0),
    CONSTRAINT ck_orcamento_limite_mes_inicio CHECK (EXTRACT(DAY FROM mes_inicio) = 1),
    -- Excluir a conta da pessoa (LGPD) leva os limites junto.
    CONSTRAINT fk_orcamento_limite_usuario FOREIGN KEY (usuario_id)
        REFERENCES usuario (id) ON DELETE CASCADE,
    -- Diferente dos lançamentos (RESTRICT): sem a categoria, o limite dela não serve para nada.
    CONSTRAINT fk_orcamento_limite_categoria FOREIGN KEY (categoria_id)
        REFERENCES categoria (id) ON DELETE CASCADE
);

-- O PostgreSQL não indexa FK sozinho. Sem este, excluir uma categoria leria a tabela inteira.
CREATE INDEX idx_orcamento_limite_categoria ON orcamento_limite (categoria_id);


-- -----------------------------------------------------------------------------
-- RLS (ADR-0034): cada pessoa só lê e grava as próprias linhas. As permissões do guarda_app vêm
-- sozinhas, pelos privilégios padrão da V9.
--
-- Ao gravar, a política também confere a categoria. A chave composta (id, usuario_id) das outras tabelas
-- não serve aqui: as categorias do sistema não têm dono, e a pessoa pode pôr limite nelas. A consulta
-- abaixo passa pelo RLS da própria categoria, que só mostra as do sistema e as da pessoa logada; a
-- categoria de outra pessoa "não existe", e a gravação é recusada. Categoria de receita também é.
-- -----------------------------------------------------------------------------
ALTER TABLE orcamento_limite ENABLE ROW LEVEL SECURITY;
CREATE POLICY orcamento_limite_da_pessoa ON orcamento_limite
    USING (usuario_id = usuario_logado())
    WITH CHECK (
        usuario_id = usuario_logado()
        AND EXISTS (SELECT 1 FROM categoria c
                    WHERE c.id = orcamento_limite.categoria_id AND c.tipo = 'DESPESA'));
