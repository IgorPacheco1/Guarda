-- =============================================================================
-- V11: identificador externo dos lançamentos importados (M8, #272, ADR-0038).
--
-- Ao importar o extrato do banco, cada lançamento traz um identificador do banco (o FITID do
-- OFX, o "Identificador" do CSV da conta do Nubank). Guardar esse identificador permite
-- reconhecer o mesmo lançamento quando o mesmo extrato (ou um extrato que se sobrepõe) é
-- importado de novo, para ele não entrar duas vezes.
--
-- O valor guardado é um hash SHA-256 (64 caracteres hexadecimais), calculado pelo backend
-- (importacao/IdExterno), e nunca o identificador do banco em si: o número da conta entra no
-- cálculo e não pode ficar gravado em lugar nenhum.
--
-- A transacao já tem RLS (V10): a coluna nova fica protegida pelas mesmas políticas.
-- =============================================================================

-- Opcional: lançamentos feitos à mão (e os importados de CSV sem identificador) não têm.
ALTER TABLE transacao ADD COLUMN id_externo VARCHAR(64);

-- Só aceita o formato do hash. Se um bug tentasse gravar o identificador do banco em texto puro,
-- o banco recusaria.
ALTER TABLE transacao ADD CONSTRAINT ck_transacao_id_externo_hash
    CHECK (id_externo ~ '^[0-9a-f]{64}$');

-- Único por pessoa: a mesma pessoa não importa o mesmo lançamento duas vezes. Pessoas diferentes
-- podem ter o mesmo valor. Índice parcial (WHERE): as linhas sem id_externo, que são a maioria,
-- nem entram no índice.
CREATE UNIQUE INDEX uk_transacao_id_externo ON transacao (usuario_id, id_externo)
    WHERE id_externo IS NOT NULL;
