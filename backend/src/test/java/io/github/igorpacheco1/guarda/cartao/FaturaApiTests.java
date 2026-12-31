package io.github.igorpacheco1.guarda.cartao;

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

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * As faturas (#405) de ponta a ponta, com PostgreSQL real (Testcontainers).
 *
 * <p>Hoje é 03/01/2027 (relógio parado). O cartão fecha dia 28 e vence dia 5. Há uma compra de R$ 100,00 em
 * 20/12 (fatura de janeiro, fechada) e uma de R$ 300,00 em 3x em 29/12 (fevereiro, março e abril).
 */
@ComoUsuarioDeTeste
@Import({TestcontainersConfiguration.class, UsuarioDeTesteNoBanco.class})
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class FaturaApiTests {

    private static final String CARTOES = "/api/v1/cartoes";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbc;

    @TestBean
    private Clock clock;

    private String cartao;
    private UUID mercado;
    private UUID salario;

    static Clock clock() {
        return Clock.fixed(Instant.parse("2027-01-03T12:00:00Z"), ZoneOffset.UTC);
    }

    @BeforeEach
    void preparar() throws Exception {
        mercado = jdbc.queryForObject("SELECT id FROM categoria WHERE sistema AND nome = 'Mercado'", UUID.class);
        salario = jdbc.queryForObject("SELECT id FROM categoria WHERE sistema AND nome = 'Salário'", UUID.class);
        cartao = JsonPath.read(mockMvc.perform(post(CARTOES).contentType(MediaType.APPLICATION_JSON).content("""
                        {"apelido": "Roxinho", "cor": "roxo", "diaFechamento": 28, "diaVencimento": 5,
                         "limite": 3000.00, "nasProximasContas": true}
                        """)).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(), "$.id");
        comprar("100.00", "2026-12-20", mercado, 1, null);
        comprar("300.00", "2026-12-29", mercado, 3, null);
    }

    @Test
    void aFaturaTrazAsDatasOTotalEAsCompras() throws Exception {
        comprar("20.00", "2026-12-22", salario, 1, null); // estorno

        fatura("2027-01").andExpect(status().isOk())
                .andExpect(jsonPath("$.mes").value("2027-01"))
                .andExpect(jsonPath("$.fechamento").value("2026-12-28"))
                .andExpect(jsonPath("$.vencimento").value("2027-01-05"))
                .andExpect(jsonPath("$.total").value(80.00))
                .andExpect(jsonPath("$.situacao").value("FECHADA"))
                .andExpect(jsonPath("$.pagaEm").value(nullValue()))
                .andExpect(jsonPath("$.compras[*].data", contains("2026-12-22", "2026-12-20")))
                .andExpect(jsonPath("$.compras[*].categoria.tipo", contains("RECEITA", "DESPESA")));
        fatura("2027-03").andExpect(jsonPath("$.situacao").value("FUTURA"))
                .andExpect(jsonPath("$.total").value(100.00))
                .andExpect(jsonPath("$.compras[0].parcela").value(2))
                .andExpect(jsonPath("$.compras[0].totalDeParcelas").value(3));
        fatura("2027-08").andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(0.0))
                .andExpect(jsonPath("$.compras", hasSize(0)));
    }

    /** O critério de aceite da #405. */
    @Test
    void marcarComoPagaNaoMudaNenhumSaldoNemCriaLancamento() throws Exception {
        String antes = saldos();
        mockMvc.perform(get(CARTOES))
                .andExpect(jsonPath("$[0].limiteUsado").value(400.00))
                .andExpect(jsonPath("$[0].faturaAPagar.mes").value("2027-01"))
                .andExpect(jsonPath("$[0].faturaAPagar.total").value(100.00))
                .andExpect(jsonPath("$[0].faturaAberta.mes").value("2027-02"))
                .andExpect(jsonPath("$[0].faturaAberta.total").value(100.00));

        pagar("2027-01", "2027-01-02").andExpect(status().isOk())
                .andExpect(jsonPath("$.situacao").value("PAGA"))
                .andExpect(jsonPath("$.pagaEm").value("2027-01-02"))
                .andExpect(jsonPath("$.totalPago").value(100.00))
                .andExpect(jsonPath("$.mudouDepoisDePaga").value(false));

        assertThat(saldos()).isEqualTo(antes);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM transacao", Integer.class)).isEqualTo(4);
        mockMvc.perform(get(CARTOES))
                .andExpect(jsonPath("$[0].limiteUsado").value(300.00))
                .andExpect(jsonPath("$[0].faturaAPagar").value(nullValue()));

        desfazer("2027-01").andExpect(status().isNoContent());
        assertThat(saldos()).isEqualTo(antes);
        fatura("2027-01").andExpect(jsonPath("$.situacao").value("FECHADA"));
        desfazer("2027-01").andExpect(status().isNotFound());
    }

    @Test
    void faturaPagaQueRecebeUmaCompraContinuaPagaEAvisa() throws Exception {
        pagar("2027-01", "2027-01-02").andExpect(status().isOk());
        comprar("50.00", "2026-12-28", mercado, 1, "2027-01");

        fatura("2027-01").andExpect(jsonPath("$.situacao").value("PAGA"))
                .andExpect(jsonPath("$.total").value(150.00))
                .andExpect(jsonPath("$.totalPago").value(100.00))
                .andExpect(jsonPath("$.mudouDepoisDePaga").value(true));
        mockMvc.perform(get(CARTOES + "/" + cartao)).andExpect(jsonPath("$.limiteUsado").value(350.00));

        // Marcar de novo confirma o total novo.
        pagar("2027-01", "2027-01-03").andExpect(status().isOk())
                .andExpect(jsonPath("$.pagaEm").value("2027-01-03"))
                .andExpect(jsonPath("$.totalPago").value(150.00))
                .andExpect(jsonPath("$.mudouDepoisDePaga").value(false));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM cartao_fatura_paga", Integer.class)).isEqualTo(1);
    }

    @Test
    void oQueNaoDaParaPagar() throws Exception {
        pagar("2027-01", "2027-01-04").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("pagaEm"));
        pagar("2027-08", "2027-01-03").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("mes"));
        for (String mes : new String[]{"2027-13", "janeiro", "9999-01"}) {
            fatura(mes).andExpect(status().isBadRequest()).andExpect(jsonPath("$.erros[0].campo").value("mes"));
        }
        mockMvc.perform(get(CARTOES + "/" + UUID.randomUUID() + "/faturas/2027-01")).andExpect(status().isNotFound());
    }

    // ---------------------------------------------------------------- faturas do período (#409)

    @Test
    void asFaturasDoPeriodoVemEmOrdemComASituacao() throws Exception {
        comprar("40.00", "2026-11-10", mercado, 1, null); // dezembro: venceu dia 5 e não foi paga
        pagar("2027-01", "2027-01-02").andExpect(status().isOk());

        doPeriodo("2027-01-01", "2027-02-28").andExpect(status().isOk())
                .andExpect(jsonPath("$[*].mes", contains("2026-12", "2027-01", "2027-02")))
                .andExpect(jsonPath("$[*].situacao", contains("ATRASADA", "PAGA", "ABERTA")))
                .andExpect(jsonPath("$[*].vencimento", contains("2026-12-05", "2027-01-05", "2027-02-05")))
                .andExpect(jsonPath("$[0].cartaoId").value(cartao))
                .andExpect(jsonPath("$[0].apelido").value("Roxinho"))
                .andExpect(jsonPath("$[0].cor").value("roxo"))
                .andExpect(jsonPath("$[0].total").value(40.00))
                .andExpect(jsonPath("$[0].pagaEm").value(nullValue()))
                .andExpect(jsonPath("$[1].pagaEm").value("2027-01-02"));
        // A paga de antes do período não vem; a atrasada, sim.
        doPeriodo("2027-02-01", "2027-02-28").andExpect(jsonPath("$[*].mes", contains("2026-12", "2027-02")));
    }

    @Test
    void faturaSemNadaAPagarOuDeCartaoForaDasContasNaoVem() throws Exception {
        comprar("100.00", "2026-12-21", salario, 1, null); // o estorno zera a de janeiro
        doPeriodo("2027-01-01", "2027-01-31").andExpect(status().isOk()).andExpect(jsonPath("$", hasSize(0)));

        mockMvc.perform(put(CARTOES + "/" + cartao).contentType(MediaType.APPLICATION_JSON).content("""
                        {"apelido": "Roxinho", "cor": "roxo", "diaFechamento": 28, "diaVencimento": 5,
                         "limite": null, "nasProximasContas": false}
                        """)).andExpect(status().isOk());
        doPeriodo("2027-01-01", "2027-12-31").andExpect(jsonPath("$", hasSize(0)));
    }

    @Test
    void periodoInvalidoDa400() throws Exception {
        mockMvc.perform(get(CARTOES + "/faturas")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("de"));
        doPeriodo("2027-02-01", "2027-01-01").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("ate"));
        doPeriodo("2027-01-01", "2029-01-02").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("ate"));
    }

    // ---------------------------------------------------------------- apoio

    private ResultActions doPeriodo(String de, String ate) throws Exception {
        return mockMvc.perform(get(CARTOES + "/faturas").param("de", de).param("ate", ate));
    }

    /** O saldo de cada mês, como a API devolve: comparar o texto pega qualquer mudança. */
    private String saldos() throws Exception {
        return mockMvc.perform(get("/api/v1/resumo/mensal").param("de", "2026-12-01").param("ate", "2027-04-30"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
    }

    private ResultActions fatura(String mes) throws Exception {
        return mockMvc.perform(get(CARTOES + "/" + cartao + "/faturas/" + mes));
    }

    private ResultActions pagar(String mes, String dia) throws Exception {
        return mockMvc.perform(put(CARTOES + "/" + cartao + "/faturas/" + mes + "/pagamento")
                .contentType(MediaType.APPLICATION_JSON).content("{\"pagaEm\": \"%s\"}".formatted(dia)));
    }

    private ResultActions desfazer(String mes) throws Exception {
        return mockMvc.perform(delete(CARTOES + "/" + cartao + "/faturas/" + mes + "/pagamento"));
    }

    private void comprar(String valor, String data, UUID categoria, int parcelas, String fatura) throws Exception {
        mockMvc.perform(post(CARTOES + "/" + cartao + "/compras").contentType(MediaType.APPLICATION_JSON).content("""
                        {"valor": %s, "data": "%s", "categoriaId": "%s", "parcelas": %d, "fatura": %s}
                        """.formatted(valor, data, categoria, parcelas, fatura == null ? "null" : "\"" + fatura + "\"")))
                .andExpect(status().isCreated());
    }
}
