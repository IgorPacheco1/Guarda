package io.github.igorpacheco1.guarda.cartao;

import com.jayway.jsonpath.JsonPath;
import io.github.igorpacheco1.guarda.ComoUsuarioDeTeste;
import io.github.igorpacheco1.guarda.PessoaNoBanco;
import io.github.igorpacheco1.guarda.TestcontainersConfiguration;
import io.github.igorpacheco1.guarda.UsuarioDeTeste;
import io.github.igorpacheco1.guarda.UsuarioDeTesteNoBanco;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.convention.TestBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.endsWith;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * As compras no cartão (#404) de ponta a ponta, com PostgreSQL real (Testcontainers).
 *
 * <p>Hoje é 31/12/2026 (relógio parado). O cartão fecha dia 28 e vence dia 5: a compra de hoje é da fatura
 * que vence em fevereiro. {@code @Transactional} desfaz o que cada teste gravou.
 */
@ComoUsuarioDeTeste
@Import({TestcontainersConfiguration.class, UsuarioDeTesteNoBanco.class})
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class CompraNoCartaoApiTests {

    private static final String CARTOES = "/api/v1/cartoes";
    private static final String COMPRAS = CARTOES + "/compras/";
    private static final String TRANSACOES = "/api/v1/transacoes";
    private static final String HOJE = "2026-12-31";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private EntityManager entityManager;

    @TestBean
    private Clock clock;

    private String cartao;
    private UUID mercado;
    private UUID moradia;
    private UUID salario;

    static Clock clock() {
        return Clock.fixed(Instant.parse("2026-12-31T12:00:00Z"), ZoneOffset.UTC);
    }

    @BeforeEach
    void preparar() throws Exception {
        mercado = categoria("Mercado");
        moradia = categoria("Moradia");
        salario = categoria("Salário");
        cartao = novoCartao("Roxinho", 28, 5);
    }

    // ---------------------------------------------------------------- lançar

    /** O critério de aceite da #404. */
    @Test
    void cemReaisEm3xDaTresParcelasECadaMesContaSoADele() throws Exception {
        lancar(null, "100.00", HOJE, mercado, 3, null)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.valor").value(100.00))
                .andExpect(jsonPath("$.data").value(HOJE))
                .andExpect(jsonPath("$.descricao").value("Compra"))
                .andExpect(jsonPath("$.categoria.nome").value("Mercado"))
                .andExpect(jsonPath("$.totalDeParcelas").value(3))
                .andExpect(jsonPath("$.fatura").value("2027-02"))
                .andExpect(jsonPath("$.parcelas[*].numero", contains(1, 2, 3)))
                .andExpect(jsonPath("$.parcelas[*].valor", contains(33.34, 33.33, 33.33)))
                // Dia 31, com a virada do ano e o mês curto.
                .andExpect(jsonPath("$.parcelas[*].data", contains("2026-12-31", "2027-01-31", "2027-02-28")))
                .andExpect(jsonPath("$.parcelas[*].fatura", contains("2027-02", "2027-03", "2027-04")));

        gastoDoMes("2026-12-01", "2026-12-31", 33.34);
        gastoDoMes("2027-01-01", "2027-01-31", 33.33);
        gastoDoMes("2027-02-01", "2027-02-28", 33.33);
        gastoDoMes("2027-03-01", "2027-03-31", 0.0);
    }

    @Test
    void aVistaEUmLancamentoSoComOIdDaCompra() throws Exception {
        UUID id = UUID.randomUUID();
        lancar(id, "52.90", "2026-12-27", mercado, 1, null)
                .andExpect(status().isCreated())
                .andExpect(header().string("Location", endsWith(COMPRAS + id)))
                .andExpect(jsonPath("$.fatura").value("2027-01")) // véspera do fechamento
                .andExpect(jsonPath("$.parcelas", hasSize(1)))
                .andExpect(jsonPath("$.parcelas[0].lancamentoId").value(id.toString()));

        mockMvc.perform(get(TRANSACOES + "/" + id)).andExpect(status().isOk())
                .andExpect(jsonPath("$.valor").value(52.90));
        mockMvc.perform(get(COMPRAS + id)).andExpect(status().isOk())
                .andExpect(jsonPath("$.cartaoId").value(cartao));
    }

    @Test
    void aPessoaPodeEscolherAFaturaAnteriorOuAProxima() throws Exception {
        lancar(null, "30.00", HOJE, mercado, 2, "2027-01").andExpect(status().isCreated())
                .andExpect(jsonPath("$.parcelas[*].fatura", contains("2027-01", "2027-02")));
        lancar(null, "30.00", HOJE, mercado, 1, "2027-03").andExpect(status().isCreated());
        lancar(null, "30.00", HOJE, mercado, 1, "2027-04").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("fatura"));
        lancar(null, "30.00", HOJE, mercado, 1, "2027-13").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("fatura"));
    }

    @Test
    void oLimiteDeUmAnoValeParaACompraENaoParaAsParcelas() throws Exception {
        lancar(null, "240.00", "2027-12-31", mercado, 24, null).andExpect(status().isCreated())
                .andExpect(jsonPath("$.parcelas", hasSize(24)))
                .andExpect(jsonPath("$.parcelas[23].data").value("2029-11-30"));
        lancar(null, "240.00", "2028-01-01", mercado, 1, null).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("data"));
        lancar(null, "250.00", HOJE, mercado, 25, null).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("parcelas"));
    }

    @Test
    void estornoEUmaReceitaAVistaNoCartao() throws Exception {
        lancar(null, "20.00", HOJE, salario, 1, null).andExpect(status().isCreated())
                .andExpect(jsonPath("$.categoria.tipo").value("RECEITA"));

        mockMvc.perform(get("/api/v1/saldo").param("de", "2026-12-01").param("ate", "2026-12-31"))
                .andExpect(jsonPath("$.receitas").value(20.00))
                .andExpect(jsonPath("$.despesas").value(0.0));
    }

    /** A lista do Mês, a Busca e a edição dizem o cartão, a parcela e a fatura (#407). */
    @Test
    void oLancamentoDizOCartaoEAParcelaEABuscaFiltraPeloCartao() throws Exception {
        UUID id = UUID.randomUUID();
        lancar(id, "100.00", HOJE, mercado, 3, null).andExpect(status().isCreated());
        mockMvc.perform(post(TRANSACOES).contentType(MediaType.APPLICATION_JSON)
                .content(lancamento("9.00", HOJE, mercado))).andExpect(status().isCreated())
                .andExpect(jsonPath("$.cartao").value(nullValue()));
        reler();

        mockMvc.perform(get(TRANSACOES)).andExpect(status().isOk())
                .andExpect(jsonPath("$.itens", hasSize(4)))
                .andExpect(jsonPath("$.itens[0].cartao.id").value(cartao))
                .andExpect(jsonPath("$.itens[0].cartao.apelido").value("Roxinho"))
                .andExpect(jsonPath("$.itens[0].cartao.cor").value("roxo"))
                .andExpect(jsonPath("$.itens[0].cartao.compraId").value(id.toString()))
                .andExpect(jsonPath("$.itens[0].cartao.parcela").value(3))
                .andExpect(jsonPath("$.itens[0].cartao.totalDeParcelas").value(3))
                .andExpect(jsonPath("$.itens[0].cartao.fatura").value("2027-04"));
        mockMvc.perform(get(TRANSACOES).param("cartaoId", cartao)).andExpect(jsonPath("$.itens", hasSize(3)));
        mockMvc.perform(get(TRANSACOES).param("cartaoId", UUID.randomUUID().toString())).andExpect(status().isOk())
                .andExpect(jsonPath("$.itens", hasSize(0)));
        mockMvc.perform(get(TRANSACOES + "/" + id)).andExpect(jsonPath("$.cartao.parcela").value(1));

        // Editar só a parcela não tira ela do cartão.
        mockMvc.perform(put(TRANSACOES + "/" + id).contentType(MediaType.APPLICATION_JSON)
                        .content(lancamento("40.00", HOJE, moradia)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cartao.apelido").value("Roxinho"));
        mockMvc.perform(get("/api/v1/eu/copia-offline")).andExpect(status().isOk())
                .andExpect(jsonPath("$.transacoes[?(@.cartao != null)]", hasSize(1)));
    }

    // ---------------------------------------------------------------- reenvio

    @Test
    void reenviarNaoDuplicaEComDadosDiferentesDa409() throws Exception {
        UUID id = UUID.randomUUID();
        lancar(id, "100.00", HOJE, mercado, 3, null).andExpect(status().isCreated());

        lancar(id, "100.0", HOJE, mercado, 3, null).andExpect(status().isOk())
                .andExpect(jsonPath("$.parcelas", hasSize(3)));
        assertThat(contar("transacao")).isEqualTo(3);

        lancar(id, "100.00", HOJE, mercado, 2, null).andExpect(status().isConflict());
        lancar(id, "100.00", HOJE, mercado, 3, "2027-01").andExpect(status().isConflict());
        assertThat(contar("transacao")).isEqualTo(3);
    }

    @Test
    void compraExcluidaPelaTelaDoLancamentoNaoVoltaNoReenvio() throws Exception {
        UUID id = UUID.randomUUID();
        lancar(id, "52.90", HOJE, mercado, 1, null).andExpect(status().isCreated());
        reler();

        mockMvc.perform(delete(TRANSACOES + "/" + id)).andExpect(status().isNoContent());
        reler();

        assertThat(contar("cartao_lancamento")).isZero();
        lancar(id, "52.90", HOJE, mercado, 1, null).andExpect(status().isGone());
    }

    // ---------------------------------------------------------------- a compra inteira

    @Test
    void excluirACompraTiraTodasAsParcelas() throws Exception {
        UUID id = UUID.randomUUID();
        lancar(id, "100.00", HOJE, mercado, 3, null).andExpect(status().isCreated());
        reler();

        mockMvc.perform(delete(COMPRAS + id)).andExpect(status().isNoContent());
        reler();

        assertThat(contar("transacao")).isZero();
        assertThat(contar("cartao_lancamento")).isZero();
        assertThat(contar("transacao_excluida")).isEqualTo(3);
        mockMvc.perform(get(COMPRAS + id)).andExpect(status().isNotFound());
        lancar(id, "100.00", HOJE, mercado, 3, null).andExpect(status().isGone());
    }

    @Test
    void mudarOValorEAsParcelasDivideDeNovo() throws Exception {
        UUID id = UUID.randomUUID();
        lancar(id, "100.00", HOJE, mercado, 3, null).andExpect(status().isCreated());
        reler();

        editar(id, cartao, "90.01", HOJE, moradia, 2, null).andExpect(status().isOk())
                .andExpect(jsonPath("$.categoria.nome").value("Moradia"))
                .andExpect(jsonPath("$.parcelas[*].valor", contains(45.01, 45.00)));
        reler();
        assertThat(contar("transacao")).isEqualTo(2);

        editar(id, cartao, "90.00", HOJE, moradia, 4, null).andExpect(status().isOk())
                .andExpect(jsonPath("$.totalDeParcelas").value(4))
                .andExpect(jsonPath("$.parcelas[*].valor", contains(22.50, 22.50, 22.50, 22.50)))
                .andExpect(jsonPath("$.parcelas[*].fatura", contains("2027-02", "2027-03", "2027-04", "2027-05")));
        reler();
        assertThat(contar("transacao")).isEqualTo(4);
    }

    @Test
    void mudarSoACategoriaMantemUmaParcelaMudadaOuExcluidaSozinha() throws Exception {
        UUID id = UUID.randomUUID();
        String json = lancar(id, "90.00", HOJE, mercado, 3, null).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String segunda = JsonPath.read(json, "$.parcelas[1].lancamentoId");
        String terceira = JsonPath.read(json, "$.parcelas[2].lancamentoId");
        reler();
        mockMvc.perform(put(TRANSACOES + "/" + segunda).contentType(MediaType.APPLICATION_JSON)
                .content(lancamento("25.00", "2027-01-31", mercado))).andExpect(status().isOk());
        mockMvc.perform(delete(TRANSACOES + "/" + terceira)).andExpect(status().isNoContent());
        reler();
        mockMvc.perform(get(COMPRAS + id)).andExpect(jsonPath("$.valor").value(55.00))
                .andExpect(jsonPath("$.totalDeParcelas").value(3));

        editar(id, cartao, "55.00", HOJE, moradia, 3, null).andExpect(status().isOk())
                .andExpect(jsonPath("$.categoria.nome").value("Moradia"))
                .andExpect(jsonPath("$.parcelas[*].numero", contains(1, 2)))
                .andExpect(jsonPath("$.parcelas[*].valor", contains(30.00, 25.00)));
    }

    @Test
    void mudarADataOuOCartaoRecalculaAFaturaEMudarODiaDoFechamentoNao() throws Exception {
        UUID id = UUID.randomUUID();
        lancar(id, "60.00", HOJE, mercado, 2, null).andExpect(status().isCreated());
        // O cartão passa a fechar no dia 10 e vencer no 17.
        mockMvc.perform(put(CARTOES + "/" + cartao).contentType(MediaType.APPLICATION_JSON)
                .content(corpoDoCartao("Roxinho", 10, 17))).andExpect(status().isOk());
        editar(id, cartao, "60.00", HOJE, moradia, 2, null).andExpect(status().isOk())
                .andExpect(jsonPath("$.parcelas[*].fatura", contains("2027-02", "2027-03")));

        editar(id, cartao, "60.00", "2026-12-05", moradia, 2, null).andExpect(status().isOk())
                .andExpect(jsonPath("$.parcelas[*].data", contains("2026-12-05", "2027-01-05")))
                .andExpect(jsonPath("$.parcelas[*].fatura", contains("2026-12", "2027-01")));

        String loja = novoCartao("Loja", 1, 8);
        editar(id, loja, "60.00", "2026-12-05", moradia, 2, null).andExpect(status().isOk())
                .andExpect(jsonPath("$.cartaoId").value(loja))
                .andExpect(jsonPath("$.parcelas[*].fatura", contains("2027-01", "2027-02")));
        editar(id, loja, "60.00", "2026-12-05", moradia, 2, "2026-12").andExpect(status().isOk())
                .andExpect(jsonPath("$.parcelas[*].fatura", contains("2026-12", "2027-01")));
    }

    @Test
    void umaParcelaNaoViraReceitaSozinha() throws Exception {
        UUID id = UUID.randomUUID();
        lancar(id, "60.00", HOJE, mercado, 2, null).andExpect(status().isCreated());

        mockMvc.perform(put(TRANSACOES + "/" + id).contentType(MediaType.APPLICATION_JSON)
                        .content(lancamento("30.00", HOJE, salario)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("categoriaId"));
    }

    // ---------------------------------------------------------------- apoio

    private void gastoDoMes(String de, String ate, double despesas) throws Exception {
        mockMvc.perform(get("/api/v1/saldo").param("de", de).param("ate", ate))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.despesas").value(despesas));
    }

    private ResultActions lancar(UUID id, String valor, String data, UUID categoria, int parcelas, String fatura)
            throws Exception {
        String idJson = id == null ? "" : "\"id\": \"%s\", ".formatted(id);
        return mockMvc.perform(post(CARTOES + "/" + cartao + "/compras").contentType(MediaType.APPLICATION_JSON)
                .content("{" + idJson + campos(valor, data, categoria, parcelas, fatura) + "}"));
    }

    private ResultActions editar(UUID id, String cartaoId, String valor, String data, UUID categoria, int parcelas,
                                 String fatura) throws Exception {
        return mockMvc.perform(put(COMPRAS + id).contentType(MediaType.APPLICATION_JSON)
                .content("{\"cartaoId\": \"%s\", ".formatted(cartaoId)
                        + campos(valor, data, categoria, parcelas, fatura) + "}"));
    }

    private static String campos(String valor, String data, UUID categoria, int parcelas, String fatura) {
        return """
                "valor": %s, "data": "%s", "descricao": " Compra ", "categoriaId": "%s", "parcelas": %d, "fatura": %s
                """.formatted(valor, data, categoria, parcelas, fatura == null ? "null" : "\"" + fatura + "\"");
    }

    private static String lancamento(String valor, String data, UUID categoria) {
        return """
                {"valor": %s, "data": "%s", "descricao": "Compra", "categoriaId": "%s"}
                """.formatted(valor, data, categoria);
    }

    private String novoCartao(String apelido, int fechamento, int vencimento) throws Exception {
        String json = mockMvc.perform(post(CARTOES).contentType(MediaType.APPLICATION_JSON)
                        .content(corpoDoCartao(apelido, fechamento, vencimento)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(json, "$.id");
    }

    private static String corpoDoCartao(String apelido, int fechamento, int vencimento) {
        return """
                {"apelido": "%s", "cor": "roxo", "diaFechamento": %d, "diaVencimento": %d, "nasProximasContas": true}
                """.formatted(apelido, fechamento, vencimento);
    }

    /** Grava o que está pendente e esquece a memória, como acontece entre dois pedidos de verdade. */
    private void reler() {
        entityManager.flush();
        entityManager.clear();
        PessoaNoBanco.definir(jdbc, UsuarioDeTeste.ID);
    }

    private int contar(String tabela) {
        Integer total = jdbc.queryForObject("SELECT count(*) FROM " + tabela, Integer.class);
        return total == null ? 0 : total;
    }

    private UUID categoria(String nome) {
        return jdbc.queryForObject("SELECT id FROM categoria WHERE sistema AND nome = ?", UUID.class, nome);
    }
}
