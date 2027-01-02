package io.github.igorpacheco1.guarda.orcamento;

import com.jayway.jsonpath.JsonPath;
import io.github.igorpacheco1.guarda.ComoUsuarioDeTeste;
import io.github.igorpacheco1.guarda.TestcontainersConfiguration;
import io.github.igorpacheco1.guarda.UsuarioDeTesteNoBanco;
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

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** O orçamento (#439) de ponta a ponta, com PostgreSQL real (Testcontainers). Hoje é 20/01/2027. */
@ComoUsuarioDeTeste
@Import({TestcontainersConfiguration.class, UsuarioDeTesteNoBanco.class})
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class OrcamentoApiTests {

    private static final String ORCAMENTO = "/api/v1/orcamento/";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbc;

    @TestBean
    private Clock clock;

    private UUID mercado;
    private UUID lazer;
    private UUID salario;

    static Clock clock() {
        return Clock.fixed(Instant.parse("2027-01-20T12:00:00Z"), ZoneOffset.UTC);
    }

    @BeforeEach
    void preparar() {
        mercado = doSistema("Mercado");
        lazer = doSistema("Lazer");
        salario = doSistema("Salário");
    }

    @Test
    void semLimiteOOrcamentoVemVazio() throws Exception {
        lancar(mercado, "498.00", "2027-01-10");

        buscar("2027-01").andExpect(status().isOk())
                .andExpect(jsonPath("$.limite").value(0.0))
                .andExpect(jsonPath("$.gasto").value(0.0))
                .andExpect(jsonPath("$.categorias", hasSize(0)));
    }

    /** O critério de aceite da #439: o gasto é o mesmo do resumo do Mês. */
    @Test
    void oGastoEOMesmoDoResumo_ComAParcelaDoCartaoNoMesDela() throws Exception {
        lancar(mercado, "300.00", "2027-01-01");
        lancar(mercado, "198.00", "2027-01-31");
        lancar(mercado, "50.00", "2026-12-31");
        lancar(salario, "3000.00", "2027-01-05");
        comprarEm3x(lazer, "540.00", "2027-01-15");
        definir("2027-01", lazer, "150.00").andExpect(status().isOk());

        definir("2027-01", mercado, "600.00").andExpect(status().isOk())
                .andExpect(jsonPath("$.categorias[*].nome", contains("Lazer", "Mercado")))
                .andExpect(jsonPath("$.categorias[*].gasto", contains(180.00, 498.00)))
                .andExpect(jsonPath("$.categorias[*].resta", contains(-30.00, 102.00)))
                .andExpect(jsonPath("$.categorias[*].situacao", contains("PASSOU", "PERTO_DO_LIMITE")))
                .andExpect(jsonPath("$.limite").value(750.00))
                .andExpect(jsonPath("$.gasto").value(678.00))
                .andExpect(jsonPath("$.resta").value(72.00));

        mockMvc.perform(get("/api/v1/resumo").param("de", "2027-01-01").param("ate", "2027-01-31"))
                .andExpect(jsonPath("$.despesas.categorias[*].nome", contains("Mercado", "Lazer")))
                .andExpect(jsonPath("$.despesas.categorias[*].total", contains(498.00, 180.00)));
        buscar("2027-02").andExpect(jsonPath("$.categorias[*].gasto", contains(180.00, 0.0)));
    }

    /** O outro critério de aceite: mudar o limite não altera os meses de antes. */
    @Test
    void mudarETirarOLimiteSoValeDoMesEmDiante() throws Exception {
        definir("2027-01", mercado, "600.00").andExpect(status().isOk());
        definir("2027-03", mercado, "500.00").andExpect(status().isOk());

        buscar("2026-12").andExpect(jsonPath("$.categorias", hasSize(0)));
        buscar("2027-02").andExpect(jsonPath("$.categorias[0].limite").value(600.00));
        buscar("2027-03").andExpect(jsonPath("$.categorias[0].limite").value(500.00));
        buscar("2027-09").andExpect(jsonPath("$.categorias[0].limite").value(500.00));

        tirar("2027-05", mercado).andExpect(status().isNoContent());
        buscar("2027-04").andExpect(jsonPath("$.categorias[0].limite").value(500.00));
        buscar("2027-05").andExpect(jsonPath("$.categorias", hasSize(0)));
        tirar("2027-06", mercado).andExpect(status().isNotFound());

        // E dá para voltar a ter.
        definir("2027-05", mercado, "450.00").andExpect(jsonPath("$.categorias[0].limite").value(450.00));
    }

    @Test
    void definirDeNovoNoMesmoMesTrocaOValor() throws Exception {
        definir("2027-01", mercado, "600.00").andExpect(status().isOk());

        definir("2027-01", mercado, "700.00").andExpect(status().isOk())
                .andExpect(jsonPath("$.categorias", hasSize(1)))
                .andExpect(jsonPath("$.categorias[0].limite").value(700.00));
    }

    @Test
    void recusaReceitaEMesPassado() throws Exception {
        definir("2027-01", salario, "600.00").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("categoriaId"));
        definir("2026-12", mercado, "600.00").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("mes"));
        buscar("2027-13").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("mes"));
        definir("2027-01", UUID.randomUUID(), "600.00").andExpect(status().isNotFound());
    }

    // ---------------------------------------------------------------- auxiliares

    private UUID doSistema(String nome) {
        return jdbc.queryForObject("SELECT id FROM categoria WHERE sistema AND nome = ?", UUID.class, nome);
    }

    private ResultActions buscar(String mes) throws Exception {
        return mockMvc.perform(get(ORCAMENTO + mes));
    }

    private ResultActions definir(String mes, UUID categoria, String valor) throws Exception {
        return mockMvc.perform(put(ORCAMENTO + mes + "/categorias/" + categoria)
                .contentType(MediaType.APPLICATION_JSON).content("{\"valor\": %s}".formatted(valor)));
    }

    private ResultActions tirar(String mes, UUID categoria) throws Exception {
        return mockMvc.perform(delete(ORCAMENTO + mes + "/categorias/" + categoria));
    }

    private void lancar(UUID categoria, String valor, String data) throws Exception {
        mockMvc.perform(post("/api/v1/transacoes").contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"valor": %s, "data": "%s", "categoriaId": "%s"}
                                """.formatted(valor, data, categoria)))
                .andExpect(status().isCreated());
    }

    private void comprarEm3x(UUID categoria, String valor, String data) throws Exception {
        String cartao = JsonPath.read(mockMvc.perform(post("/api/v1/cartoes")
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"apelido": "Roxinho", "cor": "roxo", "diaFechamento": 28, "diaVencimento": 5,
                                 "nasProximasContas": true}
                                """)).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(), "$.id");
        mockMvc.perform(post("/api/v1/cartoes/" + cartao + "/compras").contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"valor": %s, "data": "%s", "categoriaId": "%s", "parcelas": 3}
                        """.formatted(valor, data, categoria))).andExpect(status().isCreated());
    }
}
