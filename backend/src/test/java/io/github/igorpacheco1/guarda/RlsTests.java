package io.github.igorpacheco1.guarda;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

/**
 * A segunda camada de isolamento, dentro do banco (RLS, ADR-0034, #249).
 *
 * <p>Todas as consultas daqui são de propósito SEM o filtro por {@code usuario_id}, como uma
 * consulta nova que alguém esqueceu de filtrar. Quem esconde os dados das outras pessoas é o
 * PostgreSQL. O {@link JdbcTemplate} usa a conexão do app ({@code guarda_app}).
 *
 * <p>{@code @Transactional} desfaz, ao fim de cada teste, o que ele gravou.
 */
@Import(TestcontainersConfiguration.class)
@SpringBootTest
@ActiveProfiles("test")
@Transactional
class RlsTests {

    @Autowired
    private JdbcTemplate jdbc;

    private UUID ana;
    private UUID bia;
    private UUID mercado;

    @BeforeEach
    void prepararDuasPessoasComUmaTransacaoCada() {
        ana = criarUsuario("ana.rls@email.com");
        bia = criarUsuario("bia.rls@email.com");
        mercado = jdbc.queryForObject("SELECT id FROM categoria WHERE sistema AND nome = 'Mercado'", UUID.class);

        PessoaNoBanco.definir(jdbc, ana);
        inserirTransacao(ana, "10.00");
        PessoaNoBanco.definir(jdbc, bia);
        inserirTransacao(bia, "20.00");
        inserirTransacao(bia, "30.00");
    }

    @Test
    void consultaSemFiltroSoVeAsTransacoesDaPessoaLogada() {
        PessoaNoBanco.definir(jdbc, ana);
        assertThat(contar("SELECT count(*) FROM transacao")).isEqualTo(1);

        PessoaNoBanco.definir(jdbc, bia);
        assertThat(contar("SELECT count(*) FROM transacao")).isEqualTo(2);
    }

    @Test
    void semPessoaLogadaNaoVeNenhumaTransacao() {
        PessoaNoBanco.nenhuma(jdbc);

        assertThat(contar("SELECT count(*) FROM transacao")).isZero();
        assertThat(contar("SELECT count(*) FROM transacao_excluida")).isZero();
    }

    @Test
    void alterarSemFiltroSoAlteraAsTransacoesDaPessoaLogada() {
        PessoaNoBanco.definir(jdbc, ana);
        int alteradas = jdbc.update("UPDATE transacao SET descricao = 'alterada'");
        int apagadas = jdbc.update("DELETE FROM transacao");

        assertThat(alteradas).isEqualTo(1);
        assertThat(apagadas).isEqualTo(1);
        PessoaNoBanco.definir(jdbc, bia);
        assertThat(contar("SELECT count(*) FROM transacao WHERE descricao IS NULL")).isEqualTo(2);
    }

    @Test
    void naoGravaTransacaoEmNomeDeOutraPessoa() {
        PessoaNoBanco.definir(jdbc, ana);

        assertThatThrownBy(() -> inserirTransacao(bia, "99.00"))
                .isInstanceOf(DataAccessException.class)
                .rootCause()
                .hasMessageContaining("row-level security");
    }

    @Test
    void naoRegistraExclusaoEmNomeDeOutraPessoa() {
        PessoaNoBanco.definir(jdbc, ana);

        assertThatThrownBy(() -> jdbc.update(
                "INSERT INTO transacao_excluida (id, usuario_id) VALUES (?, ?)", UUID.randomUUID(), bia))
                .isInstanceOf(DataAccessException.class)
                .rootCause()
                .hasMessageContaining("row-level security");
    }

    @Test
    void categoriaPropriaSoApareceParaADona() {
        PessoaNoBanco.definir(jdbc, ana);
        jdbc.update("INSERT INTO categoria (nome, tipo, usuario_id) VALUES ('Pets', 'DESPESA', ?)", ana);

        assertThat(contar("SELECT count(*) FROM categoria WHERE nome = 'Pets'")).isEqualTo(1);
        PessoaNoBanco.definir(jdbc, bia);
        assertThat(contar("SELECT count(*) FROM categoria WHERE nome = 'Pets'")).isZero();
    }

    @Test
    void categoriasDoSistemaAparecemParaTodosMesmoSemPessoaLogada() {
        PessoaNoBanco.nenhuma(jdbc);

        assertThat(contar("SELECT count(*) FROM categoria WHERE sistema")).isPositive();
        assertThat(contar("SELECT count(*) FROM categoria WHERE NOT sistema")).isZero();
    }

    @Test
    void categoriasDoSistemaNaoMudamPeloApp() {
        PessoaNoBanco.definir(jdbc, ana);

        int alteradas = jdbc.update("UPDATE categoria SET nome = nome || '!' WHERE sistema");
        int apagadas = jdbc.update("DELETE FROM categoria WHERE sistema");

        assertThat(alteradas).isZero();
        assertThat(apagadas).isZero();
    }

    @Test
    void naoCriaCategoriaDoSistemaPeloApp() {
        PessoaNoBanco.definir(jdbc, ana);

        assertThatThrownBy(() -> jdbc.update(
                "INSERT INTO categoria (nome, tipo, sistema) VALUES ('Intrusa', 'DESPESA', TRUE)"))
                .isInstanceOf(DataAccessException.class)
                .rootCause()
                .hasMessageContaining("row-level security");
    }

    @Test
    void contasEPagamentosSoAparecemParaADona() {
        // V12 (#301): as contas e os pagamentos seguem as mesmas políticas da transacao.
        PessoaNoBanco.definir(jdbc, ana);
        UUID conta = jdbc.queryForObject("""
                INSERT INTO conta (usuario_id, categoria_id, descricao, valor, primeiro_vencimento, repeticao)
                VALUES (?, ?, 'Aluguel', 1200.00, CURRENT_DATE, 'MENSAL') RETURNING id
                """, UUID.class, ana, mercado);
        UUID lancamento = jdbc.queryForObject("SELECT id FROM transacao", UUID.class);
        jdbc.update("INSERT INTO conta_pagamento (usuario_id, conta_id, vencimento, transacao_id) VALUES (?, ?, CURRENT_DATE, ?)",
                ana, conta, lancamento);

        assertThat(contar("SELECT count(*) FROM conta")).isEqualTo(1);
        assertThat(contar("SELECT count(*) FROM conta_pagamento")).isEqualTo(1);
        PessoaNoBanco.definir(jdbc, bia);
        assertThat(contar("SELECT count(*) FROM conta")).isZero();
        assertThat(contar("SELECT count(*) FROM conta_pagamento")).isZero();
        assertThat(jdbc.update("DELETE FROM conta")).isZero();
    }

    @Test
    void naoGravaContaEmNomeDeOutraPessoa() {
        PessoaNoBanco.definir(jdbc, ana);

        assertThatThrownBy(() -> jdbc.update("""
                INSERT INTO conta (usuario_id, categoria_id, descricao, valor, primeiro_vencimento, repeticao)
                VALUES (?, ?, 'Aluguel', 1200.00, CURRENT_DATE, 'MENSAL')
                """, bia, mercado))
                .isInstanceOf(DataAccessException.class)
                .rootCause()
                .hasMessageContaining("row-level security");
    }

    @Test
    void cartoesComprasEFaturasSoAparecemParaADona() {
        // V15 (#402).
        PessoaNoBanco.definir(jdbc, ana);
        UUID cartao = jdbc.queryForObject("""
                INSERT INTO cartao (usuario_id, apelido, cor, dia_fechamento, dia_vencimento)
                VALUES (?, 'Roxinho', 'roxo', 28, 5) RETURNING id
                """, UUID.class, ana);
        UUID lancamento = jdbc.queryForObject("SELECT id FROM transacao", UUID.class);
        jdbc.update("""
                INSERT INTO cartao_lancamento (usuario_id, cartao_id, transacao_id, compra_id, parcela, total_parcelas,
                                               mes_da_fatura)
                VALUES (?, ?, ?, ?, 1, 1, DATE '2027-01-01')
                """, ana, cartao, lancamento, UUID.randomUUID());
        jdbc.update("""
                INSERT INTO cartao_fatura_paga (usuario_id, cartao_id, mes_da_fatura, paga_em, total)
                VALUES (?, ?, DATE '2027-01-01', CURRENT_DATE, 100.00)
                """, ana, cartao);

        for (String tabela : new String[]{"cartao", "cartao_lancamento", "cartao_fatura_paga"}) {
            PessoaNoBanco.definir(jdbc, ana);
            assertThat(contar("SELECT count(*) FROM " + tabela)).as(tabela).isEqualTo(1);
            PessoaNoBanco.definir(jdbc, bia);
            assertThat(contar("SELECT count(*) FROM " + tabela)).as(tabela).isZero();
            assertThat(jdbc.update("DELETE FROM " + tabela)).as(tabela).isZero();
        }
    }

    @Test
    void naoGravaCartaoEmNomeDeOutraPessoa() {
        PessoaNoBanco.definir(jdbc, ana);

        assertThatThrownBy(() -> jdbc.update("""
                INSERT INTO cartao (usuario_id, apelido, cor, dia_fechamento, dia_vencimento)
                VALUES (?, 'Roxinho', 'roxo', 28, 5)
                """, bia))
                .isInstanceOf(DataAccessException.class)
                .rootCause()
                .hasMessageContaining("row-level security");
    }

    private void definirLimite(UUID dono, UUID categoria) {
        jdbc.update("""
                INSERT INTO orcamento_limite (usuario_id, categoria_id, mes_inicio, valor)
                VALUES (?, ?, DATE '2027-01-01', 600.00)
                """, dono, categoria);
    }

    @Test
    void oLimiteDoOrcamentoSoApareceESoMudaParaADona() {
        // V17 (#438). As duas usam a mesma categoria do sistema, cada uma com o seu limite.
        PessoaNoBanco.definir(jdbc, ana);
        definirLimite(ana, mercado);
        PessoaNoBanco.definir(jdbc, bia);

        assertThat(contar("SELECT count(*) FROM orcamento_limite")).isZero();
        assertThat(jdbc.update("UPDATE orcamento_limite SET valor = 1")).isZero();
        assertThat(jdbc.update("DELETE FROM orcamento_limite")).isZero();
        definirLimite(bia, mercado);

        PessoaNoBanco.definir(jdbc, ana);
        assertThat(contar("SELECT count(*) FROM orcamento_limite WHERE valor = 600.00")).isEqualTo(1);
    }

    @Test
    void naoGravaLimiteEmNomeDeOutraPessoa() {
        PessoaNoBanco.definir(jdbc, ana);

        assertThatThrownBy(() -> definirLimite(bia, mercado))
                .isInstanceOf(DataAccessException.class)
                .rootCause()
                .hasMessageContaining("row-level security");
    }

    /** As categorias do sistema não têm dono, então não há chave composta: quem barra é a política. */
    @Test
    void naoGravaLimiteNaCategoriaDeOutraPessoa() {
        PessoaNoBanco.definir(jdbc, bia);
        UUID petsDaBia = jdbc.queryForObject(
                "INSERT INTO categoria (nome, tipo, usuario_id) VALUES ('Pets', 'DESPESA', ?) RETURNING id",
                UUID.class, bia);
        definirLimite(bia, petsDaBia);
        PessoaNoBanco.definir(jdbc, ana);

        assertThatThrownBy(() -> definirLimite(ana, petsDaBia))
                .isInstanceOf(DataAccessException.class)
                .rootCause()
                .hasMessageContaining("row-level security");
    }

    @Test
    void naoGravaLimiteEmCategoriaDeReceita() {
        PessoaNoBanco.definir(jdbc, ana);
        UUID salario = jdbc.queryForObject("SELECT id FROM categoria WHERE sistema AND nome = 'Salário'", UUID.class);

        assertThatThrownBy(() -> definirLimite(ana, salario))
                .isInstanceOf(DataAccessException.class)
                .rootCause()
                .hasMessageContaining("row-level security");
    }

    @Test
    void metasEMovimentosSoAparecemParaADona() {
        // V18 (#442).
        PessoaNoBanco.definir(jdbc, ana);
        UUID meta = jdbc.queryForObject("""
                INSERT INTO meta (usuario_id, nome, valor, icone, cor)
                VALUES (?, 'Viagem', 3000.00, 'plane', 'azul') RETURNING id
                """, UUID.class, ana);
        jdbc.update("""
                INSERT INTO meta_movimento (usuario_id, meta_id, tipo, valor, data)
                VALUES (?, ?, 'GUARDAR', 300.00, CURRENT_DATE)
                """, ana, meta);

        for (String tabela : new String[]{"meta", "meta_movimento"}) {
            PessoaNoBanco.definir(jdbc, ana);
            assertThat(contar("SELECT count(*) FROM " + tabela)).as(tabela).isEqualTo(1);
            PessoaNoBanco.definir(jdbc, bia);
            assertThat(contar("SELECT count(*) FROM " + tabela)).as(tabela).isZero();
            assertThat(jdbc.update("DELETE FROM " + tabela)).as(tabela).isZero();
        }
    }

    @Test
    void naoGravaMetaEmNomeDeOutraPessoa() {
        PessoaNoBanco.definir(jdbc, ana);

        assertThatThrownBy(() -> jdbc.update("""
                INSERT INTO meta (usuario_id, nome, valor, icone, cor) VALUES (?, 'Viagem', 3000.00, 'plane', 'azul')
                """, bia))
                .isInstanceOf(DataAccessException.class)
                .rootCause()
                .hasMessageContaining("row-level security");
    }

    @Test
    void oTokenDoEmailSoApareceParaADonaOuParaQuemJaTemOHash() {
        // V13 (#364): quem abre o link não está logado. A função acha pelo hash, e só por ele.
        PessoaNoBanco.definir(jdbc, ana);
        jdbc.update("""
                INSERT INTO token_de_email (usuario_id, tipo, token_hash, criado_em, expira_em)
                VALUES (?, 'CONFIRMAR_EMAIL', 'hash-da-ana', now(), now() + interval '1 day')
                """, ana);
        assertThat(contar("SELECT count(*) FROM token_de_email")).isEqualTo(1);

        PessoaNoBanco.nenhuma(jdbc);

        assertThat(contar("SELECT count(*) FROM token_de_email")).isZero();
        assertThat(jdbc.queryForObject("SELECT dono FROM achar_token_de_email('hash-da-ana', 'CONFIRMAR_EMAIL')", UUID.class))
                .isEqualTo(ana);
        assertThat(contar("SELECT count(*) FROM achar_token_de_email('outro-hash', 'CONFIRMAR_EMAIL')")).isZero();
        assertThat(contar("SELECT count(*) FROM achar_token_de_email('hash-da-ana', 'TROCAR_SENHA')")).isZero();
    }

    /**
     * Guarda para as tabelas novas (revisão do M7, #253): toda tabela com {@code usuario_id} guarda
     * dados de uma pessoa e precisa do RLS ligado e de políticas. Se uma migration futura criar uma
     * tabela assim e esquecer o RLS, este teste falha no CI.
     */
    @Test
    void todaTabelaComDadosDeUsuarioTemORlsLigadoEPoliticas() {
        String tabelasDeUsuario = """
                SELECT c.relname FROM pg_class c
                JOIN pg_namespace n ON n.oid = c.relnamespace
                WHERE n.nspname = 'public' AND c.relkind = 'r'
                  AND EXISTS (SELECT 1 FROM pg_attribute a
                              WHERE a.attrelid = c.oid AND a.attname = 'usuario_id' AND NOT a.attisdropped)
                """;

        assertThat(jdbc.queryForList(tabelasDeUsuario + " AND NOT c.relrowsecurity", String.class))
                .as("tabelas com usuario_id e sem RLS")
                .isEmpty();
        assertThat(jdbc.queryForList(tabelasDeUsuario
                        + " AND NOT EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = c.relname)",
                String.class))
                .as("tabelas com usuario_id e sem políticas")
                .isEmpty();
        // E a consulta acha as tabelas que conhecemos (não está passando por estar vazia).
        assertThat(jdbc.queryForList(tabelasDeUsuario, String.class))
                .contains("categoria", "transacao", "transacao_excluida", "conta", "conta_pagamento",
                        "token_de_email", "cartao", "cartao_lancamento", "cartao_fatura_paga",
                        "orcamento_limite", "meta", "meta_movimento");
    }

    private UUID criarUsuario(String email) {
        return jdbc.queryForObject(
                "INSERT INTO usuario (email, senha_hash) VALUES (?, '!sem-login') RETURNING id", UUID.class, email);
    }

    private void inserirTransacao(UUID dono, String valor) {
        jdbc.update("INSERT INTO transacao (usuario_id, categoria_id, valor, data) VALUES (?, ?, CAST(? AS NUMERIC), CURRENT_DATE)",
                dono, mercado, valor);
    }

    private int contar(String sql) {
        Integer total = jdbc.queryForObject(sql, Integer.class);
        return total == null ? 0 : total;
    }
}
