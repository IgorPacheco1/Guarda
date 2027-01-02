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

    // ---------------------------------------------------------------- cartão de crédito (V15, #402)

    private UUID criarCartao(UUID dono, String apelido) {
        return jdbc.queryForObject("""
                INSERT INTO cartao (usuario_id, apelido, cor, dia_fechamento, dia_vencimento)
                VALUES (?, ?, 'roxo', 28, 5) RETURNING id
                """, UUID.class, dono, apelido);
    }

    private void porNoCartao(UUID dono, UUID cartao, UUID lancamento, UUID compra, int parcela, int total, LocalDate mes) {
        jdbc.update("""
                INSERT INTO cartao_lancamento (usuario_id, cartao_id, transacao_id, compra_id, parcela, total_parcelas,
                                               mes_da_fatura)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """, dono, cartao, lancamento, compra, parcela, total, mes);
    }

    private void compraAVista(UUID dono, UUID cartao, UUID lancamento) {
        porNoCartao(dono, cartao, lancamento, UUID.randomUUID(), 1, 1, LocalDate.of(2027, 1, 1));
    }

    private void marcarComoPaga(UUID dono, UUID cartao, LocalDate mes) {
        jdbc.update("INSERT INTO cartao_fatura_paga (usuario_id, cartao_id, mes_da_fatura, paga_em, total) "
                        + "VALUES (?, ?, ?, ?, 100.00)",
                dono, cartao, mes, LocalDate.of(2027, 1, 5));
    }

    /**
     * O Guardá não guarda número, validade nem código do cartão (ADR-0045). A lista é fechada de
     * propósito: uma coluna nova no cartão faz este teste falhar, e alguém precisa olhar o que ela guarda.
     */
    @Test
    void oCartaoSoTemAsColunasCombinadasENenhumaParaONumero() {
        assertThat(jdbc.queryForList(
                "SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'cartao'",
                String.class))
                .containsExactlyInAnyOrder("id", "usuario_id", "apelido", "cor", "dia_fechamento", "dia_vencimento",
                        "limite", "nas_proximas_contas", "arquivado", "criado_em", "atualizado_em");
    }

    @Test
    void recusaApelidoComNumeroDeCartao() {
        criarCartao(DONO, "Roxinho 2026"); // alguns números podem

        assertThatThrownBy(() -> criarCartao(DONO, "Meu 4111 1111-1111 1111"))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_cartao_apelido_sem_numero");
    }

    @Test
    void recusaApelidoSoDeEspacos() {
        assertThatThrownBy(() -> criarCartao(DONO, "   "))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_cartao_apelido_nao_vazio");
    }

    @Test
    void recusaDiaForaDe1A31() {
        UUID cartao = criarCartao(DONO, "Roxinho");

        assertThatThrownBy(() -> jdbc.update("UPDATE cartao SET dia_fechamento = 0 WHERE id = ?", cartao))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_cartao_dia_fechamento");
    }

    @Test
    void recusaLimiteZero() {
        UUID cartao = criarCartao(DONO, "Roxinho");

        assertThatThrownBy(() -> jdbc.update("UPDATE cartao SET limite = 0 WHERE id = ?", cartao))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_cartao_limite_positivo");
    }

    @Test
    void recusaOMesmoLancamentoEmDuasCompras() {
        UUID cartao = criarCartao(DONO, "Roxinho");
        UUID lancamento = lancar(DONO);
        compraAVista(DONO, cartao, lancamento);

        assertThatThrownBy(() -> compraAVista(DONO, cartao, lancamento))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("uk_cartao_lancamento_transacao");
    }

    @Test
    void recusaAMesmaParcelaDuasVezes() {
        UUID cartao = criarCartao(DONO, "Roxinho");
        UUID compra = UUID.randomUUID();
        LocalDate janeiro = LocalDate.of(2027, 1, 1);
        porNoCartao(DONO, cartao, lancar(DONO), compra, 1, 3, janeiro);
        porNoCartao(DONO, cartao, lancar(DONO), compra, 2, 3, janeiro.plusMonths(1));
        UUID outroLancamento = lancar(DONO);

        assertThatThrownBy(() -> porNoCartao(DONO, cartao, outroLancamento, compra, 2, 3, janeiro.plusMonths(1)))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("uk_cartao_lancamento_parcela");
    }

    @Test
    void recusaParcelaMaiorQueOTotal() {
        UUID cartao = criarCartao(DONO, "Roxinho");
        UUID lancamento = lancar(DONO);

        assertThatThrownBy(() -> porNoCartao(DONO, cartao, lancamento, UUID.randomUUID(), 4, 3, LocalDate.of(2027, 1, 1)))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_cartao_lancamento_parcelas");
    }

    @Test
    void recusaMaisDe24Parcelas() {
        UUID cartao = criarCartao(DONO, "Roxinho");
        UUID lancamento = lancar(DONO);

        assertThatThrownBy(() -> porNoCartao(DONO, cartao, lancamento, UUID.randomUUID(), 1, 25, LocalDate.of(2027, 1, 1)))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_cartao_lancamento_parcelas");
    }

    @Test
    void oMesDaFaturaESempreODia1() {
        UUID cartao = criarCartao(DONO, "Roxinho");
        UUID lancamento = lancar(DONO);

        assertThatThrownBy(() -> porNoCartao(DONO, cartao, lancamento, UUID.randomUUID(), 1, 1, LocalDate.of(2027, 1, 5)))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_cartao_lancamento_mes_da_fatura");
    }

    /** O critério de aceite da #402. A FK não passa pelo RLS: quem barra é a chave composta. */
    @Test
    void recusaLigarUmLancamentoAoCartaoDeOutraPessoa() {
        UUID cartaoDaDona = criarCartao(DONO, "Roxinho");
        UUID intrusa = criarUsuario("intrusa.cartao@email.com");
        PessoaNoBanco.definir(jdbc, intrusa);
        UUID lancamentoDaIntrusa = lancar(intrusa);

        assertThatThrownBy(() -> compraAVista(intrusa, cartaoDaDona, lancamentoDaIntrusa))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("fk_cartao_lancamento_cartao");
    }

    @Test
    void recusaPorNoCartaoOLancamentoDeOutraPessoa() {
        UUID lancamentoDaDona = lancar(DONO);
        UUID intrusa = criarUsuario("intrusa.lancamento@email.com");
        PessoaNoBanco.definir(jdbc, intrusa);
        UUID cartaoDaIntrusa = criarCartao(intrusa, "Azulzinho");

        assertThatThrownBy(() -> compraAVista(intrusa, cartaoDaIntrusa, lancamentoDaDona))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("fk_cartao_lancamento_transacao");
    }

    @Test
    void recusaMarcarComoPagaAFaturaDoCartaoDeOutraPessoa() {
        UUID cartaoDaDona = criarCartao(DONO, "Roxinho");
        UUID intrusa = criarUsuario("intrusa.fatura@email.com");
        PessoaNoBanco.definir(jdbc, intrusa);

        assertThatThrownBy(() -> marcarComoPaga(intrusa, cartaoDaDona, LocalDate.of(2027, 1, 1)))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("fk_cartao_fatura_paga_cartao");
    }

    @Test
    void recusaPagarAMesmaFaturaDuasVezes() {
        UUID cartao = criarCartao(DONO, "Roxinho");
        marcarComoPaga(DONO, cartao, LocalDate.of(2027, 1, 1));

        assertThatThrownBy(() -> marcarComoPaga(DONO, cartao, LocalDate.of(2027, 1, 1)))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("uk_cartao_fatura_paga_fatura");
    }

    @Test
    void naoApagaCartaoQueTemCompras() {
        UUID cartao = criarCartao(DONO, "Roxinho");
        compraAVista(DONO, cartao, lancar(DONO));

        assertThatThrownBy(() -> jdbc.update("DELETE FROM cartao WHERE id = ?", cartao))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("fk_cartao_lancamento_cartao");
    }

    @Test
    void excluirOLancamentoTiraEleDaFaturaEOCartaoVazioPodeSair() {
        UUID cartao = criarCartao(DONO, "Roxinho");
        UUID lancamento = lancar(DONO);
        compraAVista(DONO, cartao, lancamento);
        marcarComoPaga(DONO, cartao, LocalDate.of(2027, 1, 1));

        jdbc.update("DELETE FROM transacao WHERE id = ?", lancamento);
        assertThat(contar("cartao_lancamento", DONO)).isZero();

        jdbc.update("DELETE FROM cartao WHERE id = ?", cartao);
        assertThat(contar("cartao", DONO)).isZero();
        assertThat(contar("cartao_fatura_paga", DONO)).isZero();
    }

    @Test
    void excluirOUsuarioApagaOsCartoesAsComprasEAsFaturasDele() {
        UUID saindo = criarUsuario("vai.sair.cartao@email.com");
        PessoaNoBanco.definir(jdbc, saindo);
        UUID cartao = criarCartao(saindo, "Roxinho");
        compraAVista(saindo, cartao, lancar(saindo));
        marcarComoPaga(saindo, cartao, LocalDate.of(2027, 1, 1));

        jdbc.update("DELETE FROM usuario WHERE id = ?", saindo);

        assertThat(contar("cartao", saindo)).isZero();
        assertThat(contar("cartao_lancamento", saindo)).isZero();
        assertThat(contar("cartao_fatura_paga", saindo)).isZero();
    }

    // ---------------------------------------------------------------- orçamento por categoria (V17, #438)

    private static final LocalDate JANEIRO = LocalDate.of(2027, 1, 1);

    private void definirLimite(UUID dono, UUID categoria, LocalDate mes, String valor) {
        jdbc.update("""
                INSERT INTO orcamento_limite (usuario_id, categoria_id, mes_inicio, valor)
                VALUES (?, ?, ?, CAST(? AS NUMERIC))
                """, dono, categoria, mes, valor);
    }

    private UUID criarCategoria(UUID dono, String nome) {
        return jdbc.queryForObject(
                "INSERT INTO categoria (nome, tipo, usuario_id) VALUES (?, 'DESPESA', ?) RETURNING id",
                UUID.class, nome, dono);
    }

    /** O limite em vigor: o mais recente que começou até o mês (ADR-0046). */
    private BigDecimal limiteEmVigor(UUID categoria, LocalDate mes) {
        return jdbc.queryForObject("""
                SELECT valor FROM orcamento_limite
                WHERE usuario_id = ? AND categoria_id = ? AND mes_inicio <= ?
                ORDER BY mes_inicio DESC LIMIT 1
                """, BigDecimal.class, DONO, categoria, mes);
    }

    @Test
    void recusaLimiteDeOrcamentoZero() {
        UUID mercado = idDaCategoria("Mercado");
        definirLimite(DONO, mercado, JANEIRO, "600.00");

        assertThatThrownBy(() -> jdbc.update("UPDATE orcamento_limite SET valor = 0 WHERE categoria_id = ?", mercado))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_orcamento_limite_valor_positivo");
    }

    @Test
    void recusaLimiteDeOrcamentoNegativo() {
        UUID mercado = idDaCategoria("Mercado");

        assertThatThrownBy(() -> definirLimite(DONO, mercado, JANEIRO, "-10.00"))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_orcamento_limite_valor_positivo");
    }

    @Test
    void oOrcamentoComecaSempreNoDia1() {
        UUID mercado = idDaCategoria("Mercado");

        assertThatThrownBy(() -> definirLimite(DONO, mercado, LocalDate.of(2027, 1, 15), "600.00"))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_orcamento_limite_mes_inicio");
    }

    @Test
    void recusaDoisLimitesDaMesmaCategoriaNoMesmoMes() {
        UUID mercado = idDaCategoria("Mercado");
        definirLimite(DONO, mercado, JANEIRO, "600.00");

        assertThatThrownBy(() -> definirLimite(DONO, mercado, JANEIRO, "700.00"))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("uk_orcamento_limite_mes");
    }

    /** Mudar ou tirar o limite vale de um mês em diante: o que valia antes continua no banco. */
    @Test
    void mudarETirarOLimiteNaoAlteraOsMesesPassados() {
        UUID mercado = idDaCategoria("Mercado");
        definirLimite(DONO, mercado, JANEIRO, "600.00");
        definirLimite(DONO, mercado, JANEIRO.plusMonths(2), "500.00");
        definirLimite(DONO, mercado, JANEIRO.plusMonths(4), null);

        assertThat(limiteEmVigor(mercado, JANEIRO.plusMonths(1))).isEqualByComparingTo("600.00");
        assertThat(limiteEmVigor(mercado, JANEIRO.plusMonths(3))).isEqualByComparingTo("500.00");
        assertThat(limiteEmVigor(mercado, JANEIRO.plusMonths(6))).isNull();
    }

    @Test
    void excluirACategoriaApagaOsLimitesDela() {
        UUID pets = criarCategoria(DONO, "Pets do orçamento");
        definirLimite(DONO, pets, JANEIRO, "150.00");
        definirLimite(DONO, idDaCategoria("Mercado"), JANEIRO, "600.00");

        jdbc.update("DELETE FROM categoria WHERE id = ?", pets);

        assertThat(contar("orcamento_limite", DONO)).isEqualTo(1);
    }

    @Test
    void excluirOUsuarioApagaOsLimitesDele() {
        UUID saindo = criarUsuario("vai.sair.orcamento@email.com");
        PessoaNoBanco.definir(jdbc, saindo);
        definirLimite(saindo, idDaCategoria("Mercado"), JANEIRO, "600.00");
        definirLimite(saindo, criarCategoria(saindo, "Pets"), JANEIRO, "150.00");

        jdbc.update("DELETE FROM usuario WHERE id = ?", saindo);

        assertThat(contar("orcamento_limite", saindo)).isZero();
    }

    // ---------------------------------------------------------------- metas de economia (V18, #442)

    private UUID criarMeta(UUID dono, String nome, String valor) {
        return jdbc.queryForObject("""
                INSERT INTO meta (usuario_id, nome, valor, icone, cor)
                VALUES (?, ?, CAST(? AS NUMERIC), 'plane', 'azul') RETURNING id
                """, UUID.class, dono, nome, valor);
    }

    private UUID movimentar(UUID dono, UUID meta, String tipo, String valor) {
        return jdbc.queryForObject("""
                INSERT INTO meta_movimento (usuario_id, meta_id, tipo, valor, data)
                VALUES (?, ?, ?, CAST(? AS NUMERIC), DATE '2027-01-10') RETURNING id
                """, UUID.class, dono, meta, tipo, valor);
    }

    @Test
    void metaNasceEmUsoESemPrazo() {
        UUID meta = criarMeta(DONO, "Viagem", "3000.00");

        assertThat(jdbc.queryForMap("SELECT arquivada, mes_do_prazo FROM meta WHERE id = ?", meta))
                .containsEntry("arquivada", false)
                .containsEntry("mes_do_prazo", null);
    }

    @Test
    void recusaMetaSemValor() {
        assertThatThrownBy(() -> criarMeta(DONO, "Viagem", "0"))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_meta_valor_positivo");
    }

    @Test
    void recusaMetaComNomeSoDeEspacos() {
        assertThatThrownBy(() -> criarMeta(DONO, "   ", "3000.00"))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_meta_nome_nao_vazio");
    }

    @Test
    void oPrazoDaMetaESempreODia1() {
        UUID meta = criarMeta(DONO, "Viagem", "3000.00");
        jdbc.update("UPDATE meta SET mes_do_prazo = DATE '2027-07-01' WHERE id = ?", meta);

        assertThatThrownBy(() -> jdbc.update("UPDATE meta SET mes_do_prazo = DATE '2027-07-15' WHERE id = ?", meta))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_meta_mes_do_prazo");
    }

    @Test
    void recusaMovimentoNegativo() {
        UUID meta = criarMeta(DONO, "Viagem", "3000.00");

        assertThatThrownBy(() -> movimentar(DONO, meta, "GUARDAR", "-10.00"))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_meta_movimento_valor_positivo");
    }

    @Test
    void recusaMovimentoDeOutroTipo() {
        UUID meta = criarMeta(DONO, "Viagem", "3000.00");

        assertThatThrownBy(() -> movimentar(DONO, meta, "RENDER", "10.00"))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_meta_movimento_tipo");
    }

    /** O critério de aceite da #442. A FK não passa pelo RLS: quem barra é a chave composta. */
    @Test
    void recusaMovimentoNaMetaDeOutraPessoa() {
        UUID metaDaDona = criarMeta(DONO, "Viagem", "3000.00");
        UUID intrusa = criarUsuario("intrusa.meta@email.com");
        PessoaNoBanco.definir(jdbc, intrusa);

        assertThatThrownBy(() -> movimentar(intrusa, metaDaDona, "RETIRAR", "10.00"))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("fk_meta_movimento_meta");
    }

    @Test
    void excluirAMetaApagaSoOsMovimentosDela() {
        UUID viagem = criarMeta(DONO, "Viagem", "3000.00");
        UUID reserva = criarMeta(DONO, "Reserva", "5000.00");
        movimentar(DONO, viagem, "GUARDAR", "300.00");
        movimentar(DONO, viagem, "RETIRAR", "100.00");
        movimentar(DONO, reserva, "GUARDAR", "750.00");

        jdbc.update("DELETE FROM meta WHERE id = ?", viagem);

        assertThat(contar("meta", DONO)).isEqualTo(1);
        assertThat(contar("meta_movimento", DONO)).isEqualTo(1);
    }

    @Test
    void excluirOUsuarioApagaAsMetasEOsMovimentosDele() {
        UUID saindo = criarUsuario("vai.sair.meta@email.com");
        PessoaNoBanco.definir(jdbc, saindo);
        movimentar(saindo, criarMeta(saindo, "Viagem", "3000.00"), "GUARDAR", "300.00");

        jdbc.update("DELETE FROM usuario WHERE id = ?", saindo);

        assertThat(contar("meta", saindo)).isZero();
        assertThat(contar("meta_movimento", saindo)).isZero();
    }
}
