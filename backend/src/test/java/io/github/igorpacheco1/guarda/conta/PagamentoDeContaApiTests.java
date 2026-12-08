package io.github.igorpacheco1.guarda.conta;

import com.jayway.jsonpath.JsonPath;
import io.github.igorpacheco1.guarda.ComoUsuarioDeTeste;
import io.github.igorpacheco1.guarda.PessoaNoBanco;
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

import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.matchesPattern;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Pagar, receber e desfazer (#303) de ponta a ponta, com PostgreSQL real: o lançamento gerado, o
 * saldo do Mês, a situação do vencimento, o 409 e o isolamento entre pessoas.
 *
 * <p>Hoje é 07/12/2026 (relógio parado com {@code @TestBean}). {@code @Transactional} desfaz o que
 * cada teste gravou.
 */
@ComoUsuarioDeTeste
@Import({TestcontainersConfiguration.class, UsuarioDeTesteNoBanco.class})
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class PagamentoDeContaApiTests {

    private static final String URL = "/api/v1/contas";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbc;

    @TestBean
    private Clock clock;

    private UUID moradia;
    private UUID salario;

    static Clock clock() {
        return Clock.fixed(Instant.parse("2026-12-07T12:00:00Z"), ZoneOffset.UTC);
    }

    @BeforeEach
    void buscarCategorias() {
        moradia = idDaCategoria("Moradia");
        salario = idDaCategoria("Salário");
    }

    // ---------------------------------------------------------------- pagar

    @Test
    void pagarComValorDiferenteDoPrevistoCriaOLancamentoEMudaOSaldo() throws Exception {
        String internet = criarConta("Internet", "99.90", moradia, "2026-12-10");

        pagar(internet, "2026-12-10", "104.50", "2026-12-08")
                .andExpect(status().isCreated())
                .andExpect(header().string("Location", matchesPattern(".*/api/v1/transacoes/[0-9a-f-]{36}$")))
                .andExpect(jsonPath("$.valor").value(104.50))
                .andExpect(jsonPath("$.data").value("2026-12-08"))
                .andExpect(jsonPath("$.descricao").value("Internet"))
                .andExpect(jsonPath("$.categoria.nome").value("Moradia"));

        // O lançamento aparece no Mês como qualquer outro, e o saldo já conta com ele.
        mockMvc.perform(get("/api/v1/transacoes").param("de", "2026-12-01").param("ate", "2026-12-31"))
                .andExpect(jsonPath("$.itens", hasSize(1)))
                .andExpect(jsonPath("$.itens[0].descricao").value("Internet"));
        mockMvc.perform(get("/api/v1/saldo").param("de", "2026-12-01").param("ate", "2026-12-31"))
                .andExpect(jsonPath("$.despesas").value(104.50))
                .andExpect(jsonPath("$.saldo").value(-104.50));

        // O vencimento fica pago, com o valor e a data de verdade; o previsto continua na conta.
        vencimentosDeDezembro()
                .andExpect(jsonPath("$[0].situacao").value("PAGA"))
                .andExpect(jsonPath("$[0].valor").value(99.90))
                .andExpect(jsonPath("$[0].pagamento.valor").value(104.50))
                .andExpect(jsonPath("$[0].pagamento.data").value("2026-12-08"));
    }

    @Test
    void receberUmaContaDeReceitaEntraNasReceitas() throws Exception {
        String freela = criarConta("Freela", "800.00", salario, "2026-12-15");

        pagar(freela, "2026-12-15", "800.00", "2026-12-07").andExpect(status().isCreated())
                .andExpect(jsonPath("$.categoria.tipo").value("RECEITA"));

        mockMvc.perform(get("/api/v1/saldo").param("de", "2026-12-01").param("ate", "2026-12-31"))
                .andExpect(jsonPath("$.receitas").value(800.00));
    }

    @Test
    void segundoPagamentoDoMesmoVencimentoDa409() throws Exception {
        String internet = criarConta("Internet", "99.90", moradia, "2026-12-10");
        pagar(internet, "2026-12-10", "99.90", "2026-12-07").andExpect(status().isCreated());

        pagar(internet, "2026-12-10", "99.90", "2026-12-07").andExpect(status().isConflict());

        mockMvc.perform(get("/api/v1/saldo").param("de", "2026-12-01").param("ate", "2026-12-31"))
                .andExpect(jsonPath("$.despesas").value(99.90));
    }

    @Test
    void dadosInvalidosDao400ComOCampo() throws Exception {
        String internet = criarConta("Internet", "99.90", moradia, "2026-12-10");

        pagar(internet, "2026-12-11", "99.90", "2026-12-07")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("vencimento"));
        pagar(internet, "2026-12-10", "0", "2026-12-07")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("valor"));
        pagar(internet, "2026-12-10", "99.90", "2062-12-07")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("data"));
        mockMvc.perform(delete(URL + "/" + internet + "/pagamentos/10-12-2026")).andExpect(status().isBadRequest());
    }

    // ---------------------------------------------------------------- desfazer

    @Test
    void desfazerApagaOLancamentoEVoltaOSaldo() throws Exception {
        String internet = criarConta("Internet", "99.90", moradia, "2026-12-10");
        pagar(internet, "2026-12-10", "99.90", "2026-12-07").andExpect(status().isCreated());

        mockMvc.perform(delete(URL + "/" + internet + "/pagamentos/2026-12-10")).andExpect(status().isNoContent());

        mockMvc.perform(get("/api/v1/saldo").param("de", "2026-12-01").param("ate", "2026-12-31"))
                .andExpect(jsonPath("$.despesas").value(0.0));
        vencimentosDeDezembro()
                .andExpect(jsonPath("$[0].situacao").value("EM_ABERTO"))
                .andExpect(jsonPath("$[0].pagamento").value(nullValue()));
        // Desfeito, pode pagar de novo.
        pagar(internet, "2026-12-10", "99.90", "2026-12-07").andExpect(status().isCreated());
    }

    @Test
    void desfazerVencimentoNaoPagoDa404() throws Exception {
        String internet = criarConta("Internet", "99.90", moradia, "2026-12-10");

        mockMvc.perform(delete(URL + "/" + internet + "/pagamentos/2026-12-10")).andExpect(status().isNotFound());
    }

    @Test
    void excluirOLancamentoPelaTelaDeleLiberaOVencimento() throws Exception {
        String internet = criarConta("Internet", "99.90", moradia, "2026-12-10");
        String json = pagar(internet, "2026-12-10", "99.90", "2026-12-07").andReturn().getResponse().getContentAsString();
        String lancamento = JsonPath.read(json, "$.id");

        mockMvc.perform(delete("/api/v1/transacoes/" + lancamento)).andExpect(status().isNoContent());

        vencimentosDeDezembro().andExpect(jsonPath("$[0].situacao").value("EM_ABERTO"));
        pagar(internet, "2026-12-10", "99.90", "2026-12-07").andExpect(status().isCreated());
    }

    // ---------------------------------------------------------------- isolamento

    @Test
    void contaDeOutraPessoaNaoPodeSerPagaNemDesfeita() throws Exception {
        UUID outra = UUID.randomUUID();
        jdbc.update("INSERT INTO usuario (id, email, senha_hash) VALUES (?, ?, 'x')", outra, "outra-" + outra + "@email.com");
        PessoaNoBanco.definir(jdbc, outra);
        UUID daOutra = jdbc.queryForObject("""
                INSERT INTO conta (usuario_id, categoria_id, descricao, valor, primeiro_vencimento, repeticao)
                VALUES (?, ?, 'Da outra', 50.00, DATE '2026-12-10', 'MENSAL') RETURNING id
                """, UUID.class, outra, moradia);

        pagar(daOutra.toString(), "2026-12-10", "50.00", "2026-12-07").andExpect(status().isNotFound());
        mockMvc.perform(delete(URL + "/" + daOutra + "/pagamentos/2026-12-10")).andExpect(status().isNotFound());

        mockMvc.perform(get("/api/v1/saldo").param("de", "2026-12-01").param("ate", "2026-12-31"))
                .andExpect(jsonPath("$.despesas").value(0.0));
    }

    // ---------------------------------------------------------------- apoio

    private ResultActions pagar(String conta, String vencimento, String valor, String data) throws Exception {
        return mockMvc.perform(post(URL + "/" + conta + "/pagamentos").contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"vencimento": "%s", "valor": %s, "data": "%s"}
                        """.formatted(vencimento, valor, data)));
    }

    private ResultActions vencimentosDeDezembro() throws Exception {
        return mockMvc.perform(get(URL + "/vencimentos").param("de", "2026-12-01").param("ate", "2026-12-31"));
    }

    /**
     * Uma conta mensal. Devolve o id. Os testes começam a conta em dezembro: um vencimento de novembro
     * não pago viria como atrasado na consulta de dezembro (ver {@code ContaService#vencimentos}).
     */
    private String criarConta(String descricao, String valor, UUID categoria, String primeiroVencimento) throws Exception {
        String json = mockMvc.perform(post(URL).contentType(MediaType.APPLICATION_JSON).content("""
                        {"descricao": "%s", "valor": %s, "categoriaId": "%s", "primeiroVencimento": "%s",
                         "repeticao": "MENSAL", "parcelas": null}
                        """.formatted(descricao, valor, categoria, primeiroVencimento)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(json, "$.id");
    }

    private UUID idDaCategoria(String nome) {
        return jdbc.queryForObject("SELECT id FROM categoria WHERE sistema AND nome = ?", UUID.class, nome);
    }
}
