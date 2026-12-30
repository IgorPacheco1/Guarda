package io.github.igorpacheco1.guarda;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Confere o resultado das migrations Flyway (V1 a V6) num PostgreSQL real (Testcontainers):
 * as categorias do sistema existem e as restrições do schema recusam dados inválidos.
 *
 * <p>Desde a V4 (#123) toda transação e toda categoria personalizada tem dono. Estes testes usam o
 * usuário de teste ({@code UsuarioDeTesteNoBanco}), criado ao subir o contexto.
 *
 * <p>Desde a V10 (#249) as tabelas de dados têm RLS: o teste começa logado como o usuário de teste
 * ({@link PessoaNoBanco}). Num INSERT, o PostgreSQL confere o RLS antes das restrições da tabela;
 * por isso os testes de linhas "sem dono" ou de dono inexistente usam o {@link AdministradorDoBanco},
 * que não passa pelo RLS. Só para comandos que o banco recusa: nada fica gravado.
 *
 * <p>{@code @Transactional} desfaz, ao fim de cada teste, o que ele gravou no banco,
 * para um teste não interferir no outro.
 */
@Import({TestcontainersConfiguration.class, UsuarioDeTesteNoBanco.class})
@SpringBootTest
@ActiveProfiles("test")
@Transactional
class MigrationsTests {

    private static final UUID DONO = UsuarioDeTeste.ID;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private AdministradorDoBanco administrador;

    @BeforeEach
    void entrarComoODono() {
        PessoaNoBanco.definir(jdbc, DONO);
    }

    @Test
    void categoriasDoSistemaExistemAposAsMigrations() {
        Integer despesas = jdbc.queryForObject(
                "SELECT count(*) FROM categoria WHERE sistema AND tipo = 'DESPESA'", Integer.class);
        Integer receitas = jdbc.queryForObject(
                "SELECT count(*) FROM categoria WHERE sistema AND tipo = 'RECEITA'", Integer.class);

        assertThat(despesas).isEqualTo(14);
        assertThat(receitas).isEqualTo(5);
    }

    @Test
    void categoriasDoSistemaIncluemAsCategoriasCuringa() {
        // "Outras despesas" e "Outras receitas" garantem que o usuário sempre tem onde lançar.
        Integer curingas = jdbc.queryForObject(
                "SELECT count(*) FROM categoria WHERE sistema AND nome IN ('Outras despesas', 'Outras receitas')",
                Integer.class);

        assertThat(curingas).isEqualTo(2);
    }

    @Test
    void recusaCategoriaComTipoInvalido() {
        // 'OUTRO' cabe nos 10 caracteres da coluna, então quem recusa é a regra CHECK do tipo.
        assertThatThrownBy(() -> jdbc.update(
                "INSERT INTO categoria (nome, tipo, usuario_id) VALUES ('Investimentos', 'OUTRO', ?)", DONO))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_categoria_tipo");
    }

    @Test
    void recusaCategoriaComNomeSoDeEspacos() {
        assertThatThrownBy(() -> jdbc.update(
                "INSERT INTO categoria (nome, tipo, usuario_id) VALUES ('   ', 'DESPESA', ?)", DONO))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_categoria_nome_nao_vazio");
    }

    @Test
    void recusaCategoriaDoSistemaComNomeRepetidoMesmoComOutrasMaiusculas() {
        // "Mercado" já existe (categoria do sistema). Entre as do sistema o nome é único.
        // Pelo app, o RLS já recusa criar categoria do sistema (RlsTests); aqui é a regra do schema.
        assertThatThrownBy(() -> administrador.jdbc().update(
                "INSERT INTO categoria (nome, tipo, sistema) VALUES ('MERCADO', 'DESPESA', TRUE)"))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("uk_categoria_nome_sistema");
    }

    @Test
    void recusaCategoriaDoMesmoUsuarioComNomeRepetidoMesmoComOutrasMaiusculas() {
        jdbc.update("INSERT INTO categoria (nome, tipo, usuario_id) VALUES ('Pets', 'DESPESA', ?)", DONO);

        assertThatThrownBy(() -> jdbc.update(
                "INSERT INTO categoria (nome, tipo, usuario_id) VALUES ('PETS', 'DESPESA', ?)", DONO))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("uk_categoria_nome_usuario");
    }

    @Test
    void usuariosDiferentesPodemTerCategoriasComOMesmoNome() {
        UUID outro = criarUsuario("outra.pessoa@email.com");
        jdbc.update("INSERT INTO categoria (nome, tipo, usuario_id) VALUES ('Pets', 'DESPESA', ?)", DONO);
        PessoaNoBanco.definir(jdbc, outro);
        jdbc.update("INSERT INTO categoria (nome, tipo, usuario_id) VALUES ('Pets', 'DESPESA', ?)", outro);

        // Cada pessoa vê só a sua (RLS); as duas gravações deram certo, então o nome pode repetir.
        assertThat(jdbc.queryForObject("SELECT count(*) FROM categoria WHERE nome = 'Pets'", Integer.class)).isEqualTo(1);
        PessoaNoBanco.definir(jdbc, DONO);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM categoria WHERE nome = 'Pets'", Integer.class)).isEqualTo(1);
    }

    @Test
    void recusaCategoriaPersonalizadaSemDono() {
        // sistema = false (padrão) e sem usuario_id: nem do sistema, nem de ninguém.
        assertThatThrownBy(() -> administrador.jdbc().update(
                "INSERT INTO categoria (nome, tipo) VALUES ('Pets', 'DESPESA')"))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_categoria_dono");
    }

    @Test
    void recusaCategoriaDoSistemaComDono() {
        assertThatThrownBy(() -> jdbc.update(
                "INSERT INTO categoria (nome, tipo, sistema, usuario_id) VALUES ('Pets', 'DESPESA', TRUE, ?)", DONO))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_categoria_dono");
    }

    @Test
    void categoriasDoSistemaNaoTemDono() {
        Integer comDono = jdbc.queryForObject(
                "SELECT count(*) FROM categoria WHERE sistema AND usuario_id IS NOT NULL", Integer.class);

        assertThat(comDono).isZero();
    }

    @Test
    void recusaTransacaoComValorZero() {
        UUID mercado = idDaCategoria("Mercado");

        assertThatThrownBy(() -> jdbc.update(
                "INSERT INTO transacao (usuario_id, categoria_id, valor, data) VALUES (?, ?, ?, ?)",
                DONO, mercado, BigDecimal.ZERO, LocalDate.of(2026, 10, 28)))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_transacao_valor_positivo");
    }

    @Test
    void recusaTransacaoComCategoriaInexistente() {
        assertThatThrownBy(() -> jdbc.update(
                "INSERT INTO transacao (usuario_id, categoria_id, valor, data) VALUES (?, ?, ?, ?)",
                DONO, UUID.randomUUID(), new BigDecimal("10.00"), LocalDate.of(2026, 10, 28)))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("fk_transacao_categoria");
    }

    @Test
    void naoApagaCategoriaQueTemTransacoes() {
        // Categoria própria: as do sistema nem podem ser apagadas pelo app (RLS, ver RlsTests).
        UUID pets = jdbc.queryForObject(
                "INSERT INTO categoria (nome, tipo, usuario_id) VALUES ('Pets', 'DESPESA', ?) RETURNING id", UUID.class, DONO);
        jdbc.update("INSERT INTO transacao (usuario_id, categoria_id, valor, data) VALUES (?, ?, ?, ?)",
                DONO, pets, new BigDecimal("52.90"), LocalDate.of(2026, 10, 28));

        assertThatThrownBy(() -> jdbc.update("DELETE FROM categoria WHERE id = ?", pets))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("fk_transacao_categoria");
    }

    @Test
    void guardaOValorExatoComDuasCasasDecimais() {
        UUID mercado = idDaCategoria("Mercado");
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO transacao (id, usuario_id, categoria_id, valor, data) VALUES (?, ?, ?, ?, ?)",
                id, DONO, mercado, new BigDecimal("0.10"), LocalDate.of(2026, 10, 28));

        BigDecimal gravado = jdbc.queryForObject(
                "SELECT valor FROM transacao WHERE id = ?", BigDecimal.class, id);

        assertThat(gravado).isEqualByComparingTo("0.10");
    }

    @Test
    void tabelaDeExcluidasRecusaOMesmoIdDuasVezes() {
        // V3 (#98): o id é a chave primária, então cada transação excluída aparece uma vez só.
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO transacao_excluida (id, usuario_id) VALUES (?, ?)", id, DONO);
        // Conferido antes do INSERT repetido: depois de um erro, o PostgreSQL recusa qualquer
        // outro comando na mesma transação (e o teste roda dentro de uma, por causa do @Transactional).
        assertThat(jdbc.queryForObject(
                "SELECT excluido_em IS NOT NULL FROM transacao_excluida WHERE id = ?", Boolean.class, id))
                .isTrue();

        assertThatThrownBy(() -> jdbc.update("INSERT INTO transacao_excluida (id, usuario_id) VALUES (?, ?)", id, DONO))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("pk_transacao_excluida");
    }

    // ---------------------------------------------------------------- usuário e dono dos dados (V4, #123)

    @Test
    void usuarioProvisorioExisteNosPerfisDeTeste() {
        Integer total = jdbc.queryForObject("SELECT count(*) FROM usuario WHERE id = ?", Integer.class, DONO);

        assertThat(total).isEqualTo(1);
    }

    @Test
    void recusaUsuarioComEmailRepetido() {
        criarUsuario("ana@email.com");

        assertThatThrownBy(() -> criarUsuario("ana@email.com"))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("uk_usuario_email");
    }

    @Test
    void recusaEmailComLetrasMaiusculas() {
        // A aplicação grava em minúsculas; o banco garante, para "Ana@x.com" e "ana@x.com" não virarem duas contas.
        assertThatThrownBy(() -> criarUsuario("Ana@Email.com"))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_usuario_email_minusculo");
    }

    @Test
    void recusaUsuarioComEmailVazio() {
        assertThatThrownBy(() -> criarUsuario("   "))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_usuario_email_nao_vazio");
    }

    @Test
    void recusaTransacaoSemDono() {
        UUID mercado = idDaCategoria("Mercado");

        assertThatThrownBy(() -> administrador.jdbc().update(
                "INSERT INTO transacao (categoria_id, valor, data) VALUES (?, ?, ?)",
                mercado, new BigDecimal("10.00"), LocalDate.of(2026, 10, 28)))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("usuario_id");
    }

    @Test
    void recusaTransacaoDeUsuarioInexistente() {
        UUID mercado = idDaCategoria("Mercado");

        assertThatThrownBy(() -> administrador.jdbc().update(
                "INSERT INTO transacao (usuario_id, categoria_id, valor, data) VALUES (?, ?, ?, ?)",
                UUID.randomUUID(), mercado, new BigDecimal("10.00"), LocalDate.of(2026, 10, 28)))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("fk_transacao_usuario");
    }

    @Test
    void recusaIdExcluidoSemDono() {
        assertThatThrownBy(() -> administrador.jdbc().update("INSERT INTO transacao_excluida (id) VALUES (?)", UUID.randomUUID()))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("usuario_id");
    }

    @Test
    void excluirOUsuarioApagaOsDadosDeleMasNaoOsDeOutraPessoaNemOsDoSistema() {
        // Base da "excluir minha conta" (LGPD): ON DELETE CASCADE leva tudo que é do usuário.
        UUID saindo = criarUsuario("vai.sair@email.com");
        UUID ficando = criarUsuario("vai.ficar@email.com");
        UUID mercado = idDaCategoria("Mercado");
        for (UUID dono : new UUID[]{saindo, ficando}) {
            PessoaNoBanco.definir(jdbc, dono);
            jdbc.update("INSERT INTO categoria (nome, tipo, usuario_id) VALUES ('Pets', 'DESPESA', ?)", dono);
            jdbc.update("INSERT INTO transacao (usuario_id, categoria_id, valor, data) VALUES (?, ?, ?, ?)",
                    dono, mercado, new BigDecimal("10.00"), LocalDate.of(2026, 10, 28));
            jdbc.update("INSERT INTO transacao_excluida (id, usuario_id) VALUES (?, ?)", UUID.randomUUID(), dono);
        }

        jdbc.update("DELETE FROM usuario WHERE id = ?", saindo);

        PessoaNoBanco.definir(jdbc, saindo);
        assertThat(contar("transacao", saindo)).isZero();
        assertThat(contar("transacao_excluida", saindo)).isZero();
        assertThat(contar("categoria", saindo)).isZero();
        PessoaNoBanco.definir(jdbc, ficando);
        assertThat(contar("transacao", ficando)).isEqualTo(1);
        assertThat(contar("transacao_excluida", ficando)).isEqualTo(1);
        assertThat(contar("categoria", ficando)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM categoria WHERE sistema", Integer.class)).isEqualTo(19);
    }

    private int contar(String tabela, UUID usuario) {
        // O nome da tabela vem sempre de um literal deste arquivo, nunca de entrada de alguém.
        return jdbc.queryForObject("SELECT count(*) FROM " + tabela + " WHERE usuario_id = ?", Integer.class, usuario);
    }

    // ---------------------------------------------------------------- id externo (V11, #272)

    private static final String HASH = "a".repeat(64);

    private void lancarImportado(UUID dono, String idExterno) {
        jdbc.update("INSERT INTO transacao (usuario_id, categoria_id, valor, data, id_externo) VALUES (?, ?, ?, ?, ?)",
                dono, idDaCategoria("Mercado"), new BigDecimal("10.00"), LocalDate.of(2026, 11, 3), idExterno);
    }

    @Test
    void recusaOMesmoIdExternoDuasVezesParaAMesmaPessoa() {
        lancarImportado(DONO, HASH);

        assertThatThrownBy(() -> lancarImportado(DONO, HASH))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("uk_transacao_id_externo");
    }

    @Test
    void pessoasDiferentesPodemTerOMesmoIdExterno() {
        UUID outra = criarUsuario("outra.pessoa@email.com");
        lancarImportado(DONO, HASH);
        PessoaNoBanco.definir(jdbc, outra);
        lancarImportado(outra, HASH);

        assertThat(jdbc.queryForObject("SELECT count(*) FROM transacao WHERE id_externo = ?", Integer.class, HASH))
                .isEqualTo(1);
    }

    @Test
    void lancamentosSemIdExternoPodemSerVarios() {
        lancarImportado(DONO, null);
        lancarImportado(DONO, null);

        assertThat(jdbc.queryForObject("SELECT count(*) FROM transacao WHERE id_externo IS NULL", Integer.class))
                .isEqualTo(2);
    }

    @Test
    void recusaIdExternoQueNaoEUmHash() {
        // Um número de conta ou um FITID em texto puro nunca pode ser gravado (só o hash, ADR-0038).
        assertThatThrownBy(() -> lancarImportado(DONO, "0260-12345-6-FIT1"))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_transacao_id_externo_hash");
    }

    // Um teste separado: depois de um erro, o PostgreSQL recusa tudo até o fim da transação do teste.
    @Test
    void recusaIdExternoEmMaiusculas() {
        assertThatThrownBy(() -> lancarImportado(DONO, "A".repeat(64)))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_transacao_id_externo_hash");
    }

    private UUID criarUsuario(String email) {
        return jdbc.queryForObject(
                "INSERT INTO usuario (email, senha_hash) VALUES (?, '!sem-login') RETURNING id", UUID.class, email);
    }

    private UUID idDaCategoria(String nome) {
        return jdbc.queryForObject("SELECT id FROM categoria WHERE nome = ?", UUID.class, nome);
    }

    // ---------------------------------------------------------------- sessão (V5, #125)

    @Test
    void asTabelasDaSessaoExistemAposAsMigrations() {
        Integer tabelas = jdbc.queryForObject(
                "SELECT count(*) FROM information_schema.tables WHERE table_name IN ('spring_session', 'spring_session_attributes')",
                Integer.class);

        assertThat(tabelas).isEqualTo(2);
    }

    // ---------------------------------------------------------------- tentativas de login (V6, #126)

    @Test
    void tentativaDeLoginAceitaEmailEIpERecusaOutroTipo() {
        String hash = "a".repeat(64);
        jdbc.update("INSERT INTO tentativa_login (tipo, chave_hash, criada_em) VALUES ('EMAIL', ?, now())", hash);
        jdbc.update("INSERT INTO tentativa_login (tipo, chave_hash, criada_em) VALUES ('IP', ?, now())", hash);

        assertThatThrownBy(() -> jdbc.update(
                "INSERT INTO tentativa_login (tipo, chave_hash, criada_em) VALUES ('OUTRO', ?, now())", hash))
                .hasMessageContaining("ck_tentativa_login_tipo");
    }

    // ---------------------------------------------------------------- contas e pagamentos (V12, #301)

    private UUID criarConta(UUID dono, String repeticao, Integer parcelas) {
        return jdbc.queryForObject("""
                INSERT INTO conta (usuario_id, categoria_id, descricao, valor, primeiro_vencimento, repeticao, parcelas)
                VALUES (?, ?, 'Aluguel', 1200.00, DATE '2026-12-05', ?, ?) RETURNING id
                """, UUID.class, dono, idDaCategoria("Moradia"), repeticao, parcelas);
    }

    private UUID lancar(UUID dono) {
        return jdbc.queryForObject("""
                INSERT INTO transacao (usuario_id, categoria_id, valor, data) VALUES (?, ?, 1200.00, DATE '2026-12-06')
                RETURNING id
                """, UUID.class, dono, idDaCategoria("Moradia"));
    }

    private void pagar(UUID dono, UUID conta, LocalDate vencimento, UUID lancamento) {
        jdbc.update("INSERT INTO conta_pagamento (usuario_id, conta_id, vencimento, transacao_id) VALUES (?, ?, ?, ?)",
                dono, conta, vencimento, lancamento);
    }

    @Test
    void aceitaAsQuatroRepeticoes() {
        criarConta(DONO, "NAO_REPETE", null);
        criarConta(DONO, "MENSAL", null);
        criarConta(DONO, "ANUAL", null);
        criarConta(DONO, "PARCELADA", 10);

        assertThat(contar("conta", DONO)).isEqualTo(4);
    }

    @Test
    void recusaRepeticaoDesconhecida() {
        assertThatThrownBy(() -> criarConta(DONO, "SEMANAL", null))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_conta_repeticao");
    }

    @Test
    void recusaParceladaSemParcelas() {
        // O CHECK confere o nulo de propósito: sem isso, "nulo entre 2 e 120" daria "desconhecido" e passaria.
        assertThatThrownBy(() -> criarConta(DONO, "PARCELADA", null))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_conta_parcelas");
    }

    @Test
    void recusaParceladaEmMaisDe120Vezes() {
        assertThatThrownBy(() -> criarConta(DONO, "PARCELADA", 121))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_conta_parcelas");
    }

    @Test
    void recusaParcelasEmContaQueNaoEParcelada() {
        assertThatThrownBy(() -> criarConta(DONO, "MENSAL", 3))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_conta_parcelas");
    }

    private UUID criarContaPorMeses(String repeticao, Integer parcelas, int meses) {
        UUID conta = criarConta(DONO, repeticao, parcelas);
        jdbc.update("UPDATE conta SET meses = ? WHERE id = ?", meses, conta);
        return conta;
    }

    /** O fim da conta de todo mês (V14, #400). */
    @Test
    void aceitaContaDeTodoMesDe2A120Meses() {
        criarContaPorMeses("MENSAL", null, 2);
        criarContaPorMeses("MENSAL", null, 120);

        assertThat(contar("conta", DONO)).isEqualTo(2);
    }

    @Test
    void recusaMesesForaDe2A120() {
        assertThatThrownBy(() -> criarContaPorMeses("MENSAL", null, 1))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_conta_meses");
    }

    @Test
    void recusaMesesEmContaQueNaoEDeTodoMes() {
        assertThatThrownBy(() -> criarContaPorMeses("PARCELADA", 10, 12))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_conta_meses");
    }

    @Test
    void recusaContaComValorZero() {
        assertThatThrownBy(() -> jdbc.update("""
                INSERT INTO conta (usuario_id, categoria_id, descricao, valor, primeiro_vencimento, repeticao)
                VALUES (?, ?, 'Aluguel', 0, DATE '2026-12-05', 'MENSAL')
                """, DONO, idDaCategoria("Moradia")))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_conta_valor_positivo");
    }

    @Test
    void recusaContaComDescricaoSoDeEspacos() {
        assertThatThrownBy(() -> jdbc.update("""
                INSERT INTO conta (usuario_id, categoria_id, descricao, valor, primeiro_vencimento, repeticao)
                VALUES (?, ?, '   ', 10.00, DATE '2026-12-05', 'MENSAL')
                """, DONO, idDaCategoria("Moradia")))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_conta_descricao_nao_vazia");
    }

    @Test
    void recusaPagarOMesmoVencimentoDuasVezes() {
        UUID conta = criarConta(DONO, "MENSAL", null);
        pagar(DONO, conta, LocalDate.of(2026, 12, 5), lancar(DONO));
        UUID outroLancamento = lancar(DONO);

        assertThatThrownBy(() -> pagar(DONO, conta, LocalDate.of(2026, 12, 5), outroLancamento))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("uk_conta_pagamento_vencimento");
    }

    @Test
    void recusaOMesmoLancamentoPagandoDoisVencimentos() {
        UUID conta = criarConta(DONO, "MENSAL", null);
        UUID lancamento = lancar(DONO);
        pagar(DONO, conta, LocalDate.of(2026, 12, 5), lancamento);

        assertThatThrownBy(() -> pagar(DONO, conta, LocalDate.of(2027, 1, 5), lancamento))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("uk_conta_pagamento_transacao");
    }

    @Test
    void recusaPagamentoQueApontaParaAContaDeOutraPessoa() {
        // A verificação da FK não passa pelo RLS: quem barra é a FK composta (conta e dona).
        UUID contaDaDona = criarConta(DONO, "MENSAL", null);
        UUID intrusa = criarUsuario("intrusa.conta@email.com");
        PessoaNoBanco.definir(jdbc, intrusa);
        UUID lancamentoDaIntrusa = lancar(intrusa);

        assertThatThrownBy(() -> pagar(intrusa, contaDaDona, LocalDate.of(2026, 12, 5), lancamentoDaIntrusa))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("fk_conta_pagamento_conta");
    }

    @Test
    void excluirOLancamentoLiberaOVencimento() {
        UUID conta = criarConta(DONO, "MENSAL", null);
        UUID lancamento = lancar(DONO);
        pagar(DONO, conta, LocalDate.of(2026, 12, 5), lancamento);

        jdbc.update("DELETE FROM transacao WHERE id = ?", lancamento);

        assertThat(contar("conta_pagamento", DONO)).isZero();
        assertThat(contar("conta", DONO)).isEqualTo(1);
    }

    @Test
    void excluirAContaApagaOsPagamentosMasNaoOsLancamentos() {
        UUID conta = criarConta(DONO, "MENSAL", null);
        pagar(DONO, conta, LocalDate.of(2026, 12, 5), lancar(DONO));
        int lancamentosAntes = contar("transacao", DONO);

        jdbc.update("DELETE FROM conta WHERE id = ?", conta);

        assertThat(contar("conta_pagamento", DONO)).isZero();
        assertThat(contar("transacao", DONO)).isEqualTo(lancamentosAntes);
    }

    @Test
    void naoApagaCategoriaQueTemContas() {
        UUID pets = jdbc.queryForObject(
                "INSERT INTO categoria (nome, tipo, usuario_id) VALUES ('Pets', 'DESPESA', ?) RETURNING id", UUID.class, DONO);
        jdbc.update("""
                INSERT INTO conta (usuario_id, categoria_id, descricao, valor, primeiro_vencimento, repeticao)
                VALUES (?, ?, 'Ração', 150.00, DATE '2026-12-10', 'MENSAL')
                """, DONO, pets);

        assertThatThrownBy(() -> jdbc.update("DELETE FROM categoria WHERE id = ?", pets))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("fk_conta_categoria");
    }

    @Test
    void excluirOUsuarioApagaAsContasEOsPagamentosDele() {
        UUID saindo = criarUsuario("vai.sair.contas@email.com");
        PessoaNoBanco.definir(jdbc, saindo);
        UUID conta = criarConta(saindo, "MENSAL", null);
        pagar(saindo, conta, LocalDate.of(2026, 12, 5), lancar(saindo));

        jdbc.update("DELETE FROM usuario WHERE id = ?", saindo);

        assertThat(contar("conta", saindo)).isZero();
        assertThat(contar("conta_pagamento", saindo)).isZero();
    }
}
