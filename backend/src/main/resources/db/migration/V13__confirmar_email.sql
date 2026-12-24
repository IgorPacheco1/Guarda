-- =============================================================================
-- V13: confirmação de e-mail e links de uso único (M11, #364, ADR-0043).
--
--   - usuario.email_confirmado_em: quando a pessoa provou que o e-mail é dela. Vazio = ainda não, e a
--     conta não entra no app.
--   - token_de_email: os links mandados por e-mail. Guarda só o SHA-256 do token: quem lê o banco (ou
--     um backup) não consegue montar um link que funcione.
--
-- Fonte: docs/architecture/domain-model.md e docs/architecture/schema.dbml.
-- Regra do Flyway: depois de aplicada, esta migration NUNCA é editada.
-- =============================================================================

ALTER TABLE usuario ADD COLUMN email_confirmado_em TIMESTAMPTZ;

-- Quem já tinha conta (só bancos de desenvolvimento: ainda não há produção) continua entrando.
UPDATE usuario SET email_confirmado_em = criado_em;


CREATE TABLE token_de_email (
    id          UUID         NOT NULL DEFAULT gen_random_uuid(),
    usuario_id  UUID         NOT NULL,
    -- Para que serve o link. TROCAR_SENHA é do "esqueci a senha" (#365).
    tipo        VARCHAR(20)  NOT NULL,
    -- SHA-256 em hexadecimal; nunca o token.
    token_hash  VARCHAR(64)  NOT NULL,
    criado_em   TIMESTAMPTZ  NOT NULL,
    expira_em   TIMESTAMPTZ  NOT NULL,
    -- O link usado fica guardado, para o app dizer "já confirmado" em vez de "inválido".
    usado_em    TIMESTAMPTZ,

    CONSTRAINT pk_token_de_email PRIMARY KEY (id),
    CONSTRAINT uk_token_de_email_hash UNIQUE (token_hash),
    -- Um link de cada tipo por pessoa: pedir outro substitui o anterior, que deixa de valer.
    CONSTRAINT uk_token_de_email_usuario_tipo UNIQUE (usuario_id, tipo),
    CONSTRAINT ck_token_de_email_tipo CHECK (tipo IN ('CONFIRMAR_EMAIL', 'TROCAR_SENHA')),
    CONSTRAINT ck_token_de_email_validade CHECK (expira_em > criado_em),
    CONSTRAINT fk_token_de_email_usuario FOREIGN KEY (usuario_id)
        REFERENCES usuario (id) ON DELETE CASCADE
);

-- RLS (ADR-0034), como em toda tabela com dados de uma pessoa.
ALTER TABLE token_de_email ENABLE ROW LEVEL SECURITY;
CREATE POLICY token_de_email_da_pessoa ON token_de_email
    USING (usuario_id = usuario_logado())
    WITH CHECK (usuario_id = usuario_logado());

-- Quem abre o link não está logado: é o token que diz quem é a pessoa, e o RLS esconderia a linha.
-- Esta função roda com as permissões do dono da tabela (SECURITY DEFINER) e é a única passagem: só
-- devolve a linha de quem já tem o token. O search_path fixo impede que ela use uma tabela falsa.
CREATE FUNCTION achar_token_de_email(p_hash TEXT, p_tipo TEXT)
    RETURNS TABLE (dono UUID, vence_em TIMESTAMPTZ, foi_usado_em TIMESTAMPTZ)
    LANGUAGE sql
    STABLE
    SECURITY DEFINER
    SET search_path = public, pg_temp
AS $$
    SELECT t.usuario_id, t.expira_em, t.usado_em
    FROM token_de_email t
    WHERE t.token_hash = p_hash AND t.tipo = p_tipo
$$;

REVOKE ALL ON FUNCTION achar_token_de_email(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION achar_token_de_email(TEXT, TEXT) TO guarda_app;
