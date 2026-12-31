package io.github.igorpacheco1.guarda.transacao;

import io.github.igorpacheco1.guarda.ComoUsuarioDeTeste;
import io.github.igorpacheco1.guarda.UsuarioDeTesteNoBanco;
import io.github.igorpacheco1.guarda.TestcontainersConfiguration;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.UUID;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Testa o {@code GET /api/v1/resumo} (#95) com PostgreSQL real: a soma e o agrupamento são
 * feitos pelo banco, então é aqui que eles são conferidos de verdade.
 *
 * <p>As transações entram direto no banco (JdbcTemplate), como no {@link SaldoApiTests}.
 */
@ComoUsuarioDeTeste
@Import({TestcontainersConfiguration.class, UsuarioDeTesteNoBanco.class})
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class ResumoApiTests {

    private static final String URL = "/api/v1/resumo";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbc;

    private UUID salario;
    private UUID rendaExtra;
    private UUID mercado;
    private UUID transporte;

    @BeforeEach
    void buscarCategoriasDoSistema() {
        salario = idDaCategoria("Salário");
        rendaExtra = idDaCategoria("Renda extra");
        mercado = idDaCategoria("Mercado");
        transporte = idDaCategoria("Transporte");
    }

    @Test
    void periodoSemLancamentosDaListasVaziasETotaisZero() throws Exception {
        resumo("2026-11-01", "2026-11-30")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.de").value("2026-11-01"))
                .andExpect(jsonPath("$.receitas.total").value(0.0))
                .andExpect(jsonPath("$.receitas.categorias", hasSize(0)))
                .andExpect(jsonPath("$.despesas.total").value(0.0))
                .andExpect(jsonPath("$.despesas.categorias", hasSize(0)));
    }

    @Test
    void somaPorCategoriaDaMaiorParaAMenor() throws Exception {
        inserir(mercado, "500.00", "2026-11-03");
        inserir(mercado, "300.00", "2026-11-10");
        inserir(transporte, "23.50", "2026-11-04");
        inserir(transporte, "476.50", "2026-11-20");
        inserir(transporte, "100.00", "2026-11-21");
        inserir(salario, "3000.00", "2026-11-05");
        inserir(rendaExtra, "200.00", "2026-11-15");

        resumo("2026-11-01", "2026-11-30")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.despesas.total").value(1400.00))
                .andExpect(jsonPath("$.despesas.categorias[*].nome", contains("Mercado", "Transporte")))
                .andExpect(jsonPath("$.despesas.categorias[*].total", contains(800.00, 600.00)))
                .andExpect(jsonPath("$.despesas.categorias[*].quantidade", contains(2, 3)))
                // #186: o ícone e a cor vêm da categoria (V7).
                .andExpect(jsonPath("$.despesas.categorias[*].icone", contains("shopping-cart", "car")))
                .andExpect(jsonPath("$.despesas.categorias[*].cor", contains("verde", "azul")))
                .andExpect(jsonPath("$.despesas.categorias[*].percentual", contains(57.1, 42.9)))
                .andExpect(jsonPath("$.receitas.total").value(3200.00))
                .andExpect(jsonPath("$.receitas.categorias[*].nome", contains("Salário", "Renda extra")))
                .andExpect(jsonPath("$.receitas.categorias[*].percentual", contains(93.8, 6.3)));
    }

    @Test
    void totalDoTipoBateComOSaldo() throws Exception {
        inserir(mercado, "1250.40", "2026-11-12");
        inserir(mercado, "49.60", "2026-11-20");
        inserir(salario, "3200.00", "2026-11-05");

        resumo("2026-11-01", "2026-11-30")
                .andExpect(jsonPath("$.despesas.total").value(1300.00))
                .andExpect(jsonPath("$.receitas.total").value(3200.00));
        mockMvc.perform(get("/api/v1/saldo").param("de", "2026-11-01").param("ate", "2026-11-30"))
                .andExpect(jsonPath("$.despesas").value(1300.00))
                .andExpect(jsonPath("$.receitas").value(3200.00));
    }

    @Test
    void contaOsDiasDasPontasEIgnoraOsDeFora() throws Exception {
        inserir(mercado, "1000.00", "2026-10-31"); // fora
        inserir(mercado, "10.00", "2026-11-01");   // primeiro dia
        inserir(transporte, "20.00", "2026-11-30"); // último dia
        inserir(transporte, "1000.00", "2026-12-01"); // fora

        resumo("2026-11-01", "2026-11-30")
                .andExpect(jsonPath("$.despesas.total").value(30.00))
                .andExpect(jsonPath("$.despesas.categorias[*].nome", contains("Transporte", "Mercado")));
    }

    @Test
    void empateNoTotalOrdenaPeloNome() throws Exception {
        inserir(transporte, "50.00", "2026-11-03");
        inserir(mercado, "50.00", "2026-11-04");

        resumo("2026-11-01", "2026-11-30")
                .andExpect(jsonPath("$.despesas.categorias[*].nome", contains("Mercado", "Transporte")))
                .andExpect(jsonPath("$.despesas.categorias[*].percentual", contains(50.0, 50.0)));
    }

    @Test
    void dataInicialDepoisDaFinalRetorna400() throws Exception {
        resumo("2026-11-30", "2026-11-01")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("ate"));
    }

    // ---------------------------------------------------------------- gasto por dia (#189)

    @Test
    void gastoPorDiaSomaSoAsDespesasDeCadaDiaEDaZeroNosOutros() throws Exception {
        inserir(mercado, "1000.00", "2026-10-31");   // fora
        inserir(mercado, "10.00", "2026-11-01");     // primeiro dia
        inserir(transporte, "2.50", "2026-11-01");   // mesmo dia: soma
        inserir(salario, "3000.00", "2026-11-02");   // receita: não entra
        inserir(transporte, "20.00", "2026-11-30");  // último dia
        inserir(transporte, "1000.00", "2026-12-01"); // fora

        mockMvc.perform(get(URL + "/diario").param("de", "2026-11-01").param("ate", "2026-11-30"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(32.50))
                .andExpect(jsonPath("$.dias", hasSize(30)))
                .andExpect(jsonPath("$.dias[0].data").value("2026-11-01"))
                .andExpect(jsonPath("$.dias[0].total").value(12.50))
                .andExpect(jsonPath("$.dias[1].total").value(0.0))
                .andExpect(jsonPath("$.dias[29].data").value("2026-11-30"))
                .andExpect(jsonPath("$.dias[29].total").value(20.00));
    }

    @Test
    void gastoPorDiaComMaisDe31DiasRetorna400() throws Exception {
        mockMvc.perform(get(URL + "/diario").param("de", "2026-11-01").param("ate", "2026-12-02"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("ate"))
                .andExpect(jsonPath("$.erros[0].mensagem").value("O período pode ter no máximo 31 dias."));
    }

    // ---------------------------------------------------------------- totais por mês (#398)

    @Test
    void somaCadaMesNaViradaDoAnoEBateComOSaldo() throws Exception {
        inserir(mercado, "1000.00", "2026-10-31");   // fora
        inserir(salario, "3200.00", "2026-11-05");
        inserir(mercado, "10.10", "2026-11-01");
        inserir(transporte, "20.20", "2026-11-30");
        inserir(mercado, "300.00", "2027-01-01");    // dezembro fica vazio
        inserir(rendaExtra, "150.00", "2027-01-31");
        inserir(transporte, "1000.00", "2027-02-01"); // fora

        mensal("2026-11-01", "2027-01-31")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.meses[*].mes", contains("2026-11", "2026-12", "2027-01")))
                .andExpect(jsonPath("$.meses[*].receitas", contains(3200.00, 0.0, 150.00)))
                .andExpect(jsonPath("$.meses[*].despesas", contains(30.30, 0.0, 300.00)))
                .andExpect(jsonPath("$.meses[*].saldo", contains(3169.70, 0.0, -150.00)))
                .andExpect(jsonPath("$.receitas").value(3350.00))
                .andExpect(jsonPath("$.despesas").value(330.30))
                .andExpect(jsonPath("$.saldo").value(3019.70));
        mockMvc.perform(get("/api/v1/saldo").param("de", "2026-11-01").param("ate", "2027-01-31"))
                .andExpect(jsonPath("$.receitas").value(3350.00))
                .andExpect(jsonPath("$.despesas").value(330.30))
                .andExpect(jsonPath("$.saldo").value(3019.70));
    }

    @Test
    void periodoNoMeioDoMesSomaSoOsDiasPedidos() throws Exception {
        inserir(mercado, "1000.00", "2026-11-09"); // fora
        inserir(mercado, "15.00", "2026-11-10");
        inserir(mercado, "25.00", "2026-12-05");
        inserir(mercado, "1000.00", "2026-12-06"); // fora

        mensal("2026-11-10", "2026-12-05")
                .andExpect(jsonPath("$.meses[*].despesas", contains(15.00, 25.00)));
    }

    @Test
    void semDataInicialComecaNoMesDoPrimeiroLancamento() throws Exception {
        inserir(mercado, "50.00", "2026-10-17");
        inserir(mercado, "70.00", "2026-12-02");

        mockMvc.perform(get(URL + "/mensal").param("ate", "2026-12-31"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.de").value("2026-10-01"))
                .andExpect(jsonPath("$.meses[*].mes", contains("2026-10", "2026-11", "2026-12")))
                .andExpect(jsonPath("$.despesas").value(120.00));
    }

    @Test
    void semDataInicialESemLancamentosDaSoOMesFinalZerado() throws Exception {
        mockMvc.perform(get(URL + "/mensal").param("ate", "2026-12-31"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.de").value("2026-12-01"))
                .andExpect(jsonPath("$.meses", hasSize(1)))
                .andExpect(jsonPath("$.meses[0].mes").value("2026-12"))
                .andExpect(jsonPath("$.meses[0].saldo").value(0.0));
    }

    @Test
    void totaisPorMesComMaisDe120MesesRetorna400() throws Exception {
        mensal("2016-12-01", "2026-12-31")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("ate"))
                .andExpect(jsonPath("$.erros[0].mensagem").value("O período pode ter no máximo 120 meses."));
    }

    // ---------------------------------------------------------------- auxiliares

    private ResultActions mensal(String de, String ate) throws Exception {
        return mockMvc.perform(get(URL + "/mensal").param("de", de).param("ate", ate));
    }

    private ResultActions resumo(String de, String ate) throws Exception {
        return mockMvc.perform(get(URL).param("de", de).param("ate", ate));
    }

    private void inserir(UUID categoriaId, String valor, String data) {
        jdbc.update("INSERT INTO transacao (usuario_id, categoria_id, valor, data) VALUES ('00000000-0000-0000-0000-000000000001', ?, ?, CAST(? AS DATE))",
                categoriaId, new BigDecimal(valor), data);
    }

    private UUID idDaCategoria(String nome) {
        return jdbc.queryForObject("SELECT id FROM categoria WHERE sistema AND nome = ?", UUID.class, nome);
    }
}
