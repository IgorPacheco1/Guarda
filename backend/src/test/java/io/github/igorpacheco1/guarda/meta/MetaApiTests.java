package io.github.igorpacheco1.guarda.meta;

import com.jayway.jsonpath.JsonPath;
import io.github.igorpacheco1.guarda.ComoUsuarioDeTeste;
import io.github.igorpacheco1.guarda.TestcontainersConfiguration;
import io.github.igorpacheco1.guarda.UsuarioDeTesteNoBanco;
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
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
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

/** As metas (#443) de ponta a ponta, com PostgreSQL real (Testcontainers). Hoje é 20/01/2027. */
@ComoUsuarioDeTeste
@Import({TestcontainersConfiguration.class, UsuarioDeTesteNoBanco.class})
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class MetaApiTests {

    private static final String METAS = "/api/v1/metas";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbc;

    @TestBean
    private Clock clock;

    static Clock clock() {
        return Clock.fixed(Instant.parse("2027-01-20T12:00:00Z"), ZoneOffset.UTC);
    }

    @Test
    void criarGuardarERetirarMudamOTotalDaMeta() throws Exception {
        String viagem = criar("Viagem", "3000.00", "2027-07");

        mover(viagem, "GUARDAR", "1300.00", "2027-01-10").andExpect(status().isCreated())
                .andExpect(jsonPath("$.guardado").value(1300.00));
        mover(viagem, "RETIRAR", "100.00", "2027-01-15").andExpect(status().isCreated())
                .andExpect(jsonPath("$.guardado").value(1200.00))
                .andExpect(jsonPath("$.falta").value(1800.00))
                .andExpect(jsonPath("$.percentual").value(40.0))
                .andExpect(jsonPath("$.porMes").value(257.15))
                .andExpect(jsonPath("$.alcancada").value(false));

        enviar(get(METAS + "/" + viagem)).andExpect(jsonPath("$.guardado").value(1200.00));
        enviar(get(METAS + "/" + viagem + "/movimentos"))
                .andExpect(jsonPath("$[*].tipo", contains("RETIRAR", "GUARDAR")))
                .andExpect(jsonPath("$[*].valor", contains(100.00, 1300.00)))
                .andExpect(jsonPath("$[*].data", contains("2027-01-15", "2027-01-10")));
    }

    /** O critério de aceite da #443: guardar não é gasto, nem receita. */
    @Test
    void guardarERetirarNaoMudamOSaldoDeNenhumMes() throws Exception {
        lancar("Salário", "5000.00");
        lancar("Mercado", "800.00");
        String antes = saldosEResumo();
        String viagem = criar("Viagem", "3000.00", null);

        mover(viagem, "GUARDAR", "1000.00", "2027-01-10").andExpect(status().isCreated());
        mover(viagem, "RETIRAR", "400.00", "2027-01-11").andExpect(status().isCreated());

        assertThat(saldosEResumo()).isEqualTo(antes);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM transacao", Integer.class)).isEqualTo(2);
        enviar(get(METAS + "/guardado").param("de", "2027-01-01").param("ate", "2027-01-31"))
                .andExpect(jsonPath("$.guardado").value(600.00))
                .andExpect(jsonPath("$.temMetas").value(true));
        enviar(get(METAS + "/guardado").param("de", "2026-12-01").param("ate", "2026-12-31"))
                .andExpect(jsonPath("$.guardado").value(0.0));
    }

    @Test
    void semNenhumaMetaOMesSabeQueNaoPrecisaMostrarNada() throws Exception {
        enviar(get(METAS)).andExpect(status().isOk()).andExpect(jsonPath("$", hasSize(0)));
        enviar(get(METAS + "/guardado").param("de", "2027-01-01").param("ate", "2027-01-31"))
                .andExpect(jsonPath("$.guardado").value(0.0))
                .andExpect(jsonPath("$.temMetas").value(false));
        enviar(get(METAS + "/guardado").param("de", "2027-02-01").param("ate", "2027-01-31"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void reenviarOMesmoMovimentoNaoGuardaDuasVezes() throws Exception {
        String viagem = criar("Viagem", "3000.00", null);
        UUID id = UUID.randomUUID();
        mover(viagem, id, "GUARDAR", "300.00", "2027-01-10").andExpect(status().isCreated());

        mover(viagem, id, "GUARDAR", "300.00", "2027-01-10").andExpect(status().isOk())
                .andExpect(jsonPath("$.guardado").value(300.00));
        mover(viagem, id, "GUARDAR", "500.00", "2027-01-10").andExpect(status().isConflict());

        // Retirar tudo e reenviar: o reenvio não é recusado por falta de dinheiro.
        UUID retirada = UUID.randomUUID();
        mover(viagem, retirada, "RETIRAR", "300.00", "2027-01-11").andExpect(status().isCreated());
        mover(viagem, retirada, "RETIRAR", "300.00", "2027-01-11").andExpect(status().isOk())
                .andExpect(jsonPath("$.guardado").value(0.0));
    }

    @Test
    void naoRetiraMaisDoQueTem_NemDesfazendo() throws Exception {
        String viagem = criar("Viagem", "3000.00", null);
        UUID guardar = UUID.randomUUID();
        UUID retirar = UUID.randomUUID();
        mover(viagem, guardar, "GUARDAR", "300.00", "2027-01-10").andExpect(status().isCreated());
        mover(viagem, "RETIRAR", "300.01", "2027-01-10").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("valor"));
        mover(viagem, retirar, "RETIRAR", "200.00", "2027-01-10").andExpect(status().isCreated());

        desfazer(viagem, guardar).andExpect(status().isConflict());
        desfazer(viagem, retirar).andExpect(status().isNoContent());
        desfazer(viagem, guardar).andExpect(status().isNoContent());
        desfazer(viagem, guardar).andExpect(status().isNotFound());
        enviar(get(METAS + "/" + viagem)).andExpect(jsonPath("$.guardado").value(0.0));
    }

    @Test
    void editarArquivarEExcluir() throws Exception {
        String viagem = criar("Viagem", "3000.00", "2027-07");
        String reserva = criar("Reserva", "5000.00", null);
        mover(viagem, "GUARDAR", "300.00", "2027-01-10").andExpect(status().isCreated());

        enviar(put(METAS + "/" + viagem), "{\"nome\": \"Praia\", \"valor\": 300.00, \"icone\": \"plane\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.prazo").value(nullValue()))
                .andExpect(jsonPath("$.guardado").value(300.00))
                .andExpect(jsonPath("$.alcancada").value(true));
        enviar(put(METAS + "/" + viagem + "/arquivada"), "{\"arquivada\": true}").andExpect(status().isOk())
                .andExpect(jsonPath("$.arquivada").value(true));
        enviar(get(METAS)).andExpect(jsonPath("$[*].nome", contains("Reserva", "Praia")));

        enviar(delete(METAS + "/" + viagem)).andExpect(status().isNoContent());
        enviar(get(METAS + "/" + viagem)).andExpect(status().isNotFound());
        enviar(get(METAS)).andExpect(jsonPath("$[*].id", contains(reserva)));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM meta_movimento", Integer.class)).isZero();
    }

    // ---------------------------------------------------------------- auxiliares

    private ResultActions enviar(MockHttpServletRequestBuilder pedido) throws Exception {
        return mockMvc.perform(pedido);
    }

    private ResultActions enviar(MockHttpServletRequestBuilder pedido, String corpo) throws Exception {
        return mockMvc.perform(pedido.contentType(MediaType.APPLICATION_JSON).content(corpo));
    }

    private String criar(String nome, String valor, String prazo) throws Exception {
        String corpo = "{\"nome\": \"%s\", \"valor\": %s, \"prazo\": %s}"
                .formatted(nome, valor, prazo == null ? "null" : "\"" + prazo + "\"");
        return JsonPath.read(enviar(post(METAS), corpo).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(), "$.id");
    }

    private ResultActions mover(String meta, String tipo, String valor, String data) throws Exception {
        return mover(meta, UUID.randomUUID(), tipo, valor, data);
    }

    private ResultActions mover(String meta, UUID id, String tipo, String valor, String data) throws Exception {
        return enviar(post(METAS + "/" + meta + "/movimentos"), """
                {"id": "%s", "tipo": "%s", "valor": %s, "data": "%s"}
                """.formatted(id, tipo, valor, data));
    }

    private ResultActions desfazer(String meta, UUID movimento) throws Exception {
        return enviar(delete(METAS + "/" + meta + "/movimentos/" + movimento));
    }

    private void lancar(String categoria, String valor) throws Exception {
        UUID id = jdbc.queryForObject("SELECT id FROM categoria WHERE sistema AND nome = ?", UUID.class, categoria);
        enviar(post("/api/v1/transacoes"), """
                {"valor": %s, "data": "2027-01-05", "categoriaId": "%s"}
                """.formatted(valor, id)).andExpect(status().isCreated());
    }

    private String saldosEResumo() throws Exception {
        StringBuilder tudo = new StringBuilder();
        for (String rota : new String[]{"/api/v1/saldo", "/api/v1/resumo", "/api/v1/resumo/mensal"}) {
            tudo.append(enviar(get(rota).param("de", "2026-12-01").param("ate", "2027-02-28"))
                    .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        }
        return tudo.toString();
    }
}
