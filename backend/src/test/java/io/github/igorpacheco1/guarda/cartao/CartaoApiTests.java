package io.github.igorpacheco1.guarda.cartao;

import com.jayway.jsonpath.JsonPath;
import io.github.igorpacheco1.guarda.ComoUsuarioDeTeste;
import io.github.igorpacheco1.guarda.PessoaNoBanco;
import io.github.igorpacheco1.guarda.TestcontainersConfiguration;
import io.github.igorpacheco1.guarda.UsuarioDeTeste;
import io.github.igorpacheco1.guarda.UsuarioDeTesteNoBanco;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.matchesPattern;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * A API dos cartões (#403) de ponta a ponta, com PostgreSQL real (Testcontainers). O isolamento entre
 * duas sessões de verdade está no {@code IsolamentoEntreUsuariosApiTests}.
 *
 * <p>{@code @Transactional} desfaz o que cada teste gravou.
 */
@ComoUsuarioDeTeste
@Import({TestcontainersConfiguration.class, UsuarioDeTesteNoBanco.class})
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class CartaoApiTests {

    private static final String URL = "/api/v1/cartoes";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private EntityManager entityManager;

    @Test
    void criarBuscarEditarEExcluir() throws Exception {
        String json = criar("  Roxinho ", 28, "3000.00")
                .andExpect(status().isCreated())
                .andExpect(header().string("Location", matchesPattern(".*/api/v1/cartoes/[0-9a-f-]{36}$")))
                .andExpect(jsonPath("$.apelido").value("Roxinho"))
                .andExpect(jsonPath("$.cor").value("roxo"))
                .andExpect(jsonPath("$.diaFechamento").value(28))
                .andExpect(jsonPath("$.diaVencimento").value(5))
                .andExpect(jsonPath("$.limite").value(3000.00))
                .andExpect(jsonPath("$.nasProximasContas").value(true))
                .andExpect(jsonPath("$.arquivado").value(false))
                .andExpect(jsonPath("$.temCompras").value(false))
                .andReturn().getResponse().getContentAsString();
        String id = JsonPath.read(json, "$.id");

        mockMvc.perform(put(URL + "/" + id).contentType(MediaType.APPLICATION_JSON).content(corpo("Azulzinho", 31, "null")))
                .andExpect(status().isOk());
        relerDoBanco();
        mockMvc.perform(get(URL + "/" + id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.apelido").value("Azulzinho"))
                .andExpect(jsonPath("$.diaFechamento").value(31))
                .andExpect(jsonPath("$.limite").value(nullValue()));

        mockMvc.perform(delete(URL + "/" + id)).andExpect(status().isNoContent());
        mockMvc.perform(get(URL + "/" + id)).andExpect(status().isNotFound());
    }

    @Test
    void listarTrazEmOrdemAlfabeticaComOsArquivadosNoFim() throws Exception {
        String azul = idDoCriado("azulzinho");
        idDoCriado("Roxinho");
        idDoCriado("Loja");
        arquivar(azul, true).andExpect(status().isOk()).andExpect(jsonPath("$.arquivado").value(true));

        mockMvc.perform(get(URL))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].apelido", contains("Loja", "Roxinho", "azulzinho")))
                .andExpect(jsonPath("$[*].arquivado", contains(false, false, true)));

        arquivar(azul, false).andExpect(status().isOk());
        mockMvc.perform(get(URL)).andExpect(jsonPath("$[*].apelido", contains("azulzinho", "Loja", "Roxinho")));
    }

    @Test
    void apelidoComNumeroDeCartaoDa400NoCampo() throws Exception {
        criar("4111 1111 1111 1111", 28, "null")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros", hasSize(1)))
                .andExpect(jsonPath("$.erros[0].campo").value("apelido"));
        mockMvc.perform(get(URL)).andExpect(jsonPath("$", hasSize(0)));
    }

    /** O critério de aceite da #403. */
    @Test
    void mudarODiaDeFechamentoNaoMexeNasComprasQueJaEstaoNumaFatura() throws Exception {
        String id = idDoCriado("Roxinho");
        comprar(id);

        mockMvc.perform(put(URL + "/" + id).contentType(MediaType.APPLICATION_JSON).content(corpo("Roxinho", 10, "null")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.diaFechamento").value(10));
        relerDoBanco();

        assertThat(jdbc.queryForObject("SELECT mes_da_fatura FROM cartao_lancamento", LocalDate.class))
                .isEqualTo(LocalDate.of(2027, 2, 1));
        assertThat(jdbc.queryForObject("SELECT data FROM transacao", LocalDate.class))
                .isEqualTo(LocalDate.of(2026, 12, 29));
    }

    @Test
    void cartaoComComprasNaoPodeSerExcluidoMasPodeSerArquivado() throws Exception {
        String id = idDoCriado("Roxinho");
        comprar(id);

        mockMvc.perform(get(URL)).andExpect(jsonPath("$[0].temCompras").value(true));
        mockMvc.perform(get(URL + "/" + id)).andExpect(jsonPath("$.temCompras").value(true));
        arquivar(id, true).andExpect(status().isOk()).andExpect(jsonPath("$.temCompras").value(true));
        relerDoBanco();

        assertThat(jdbc.queryForObject("SELECT arquivado FROM cartao", Boolean.class)).isTrue();

        mockMvc.perform(delete(URL + "/" + id)).andExpect(status().isConflict());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM cartao_lancamento", Integer.class)).isEqualTo(1);
    }

    // ---------------------------------------------------------------- apoio

    /** Uma compra à vista direto no banco: a API de lançar compras é da #404. */
    private void comprar(String cartao) {
        entityManager.flush();
        PessoaNoBanco.definir(jdbc, UsuarioDeTeste.ID);
        UUID mercado = jdbc.queryForObject("SELECT id FROM categoria WHERE sistema AND nome = 'Mercado'", UUID.class);
        UUID lancamento = jdbc.queryForObject("""
                INSERT INTO transacao (usuario_id, categoria_id, valor, data) VALUES (?, ?, 100.00, DATE '2026-12-29')
                RETURNING id
                """, UUID.class, UsuarioDeTeste.ID, mercado);
        jdbc.update("""
                INSERT INTO cartao_lancamento (usuario_id, cartao_id, transacao_id, compra_id, parcela, total_parcelas,
                                               mes_da_fatura)
                VALUES (?, ?, ?, ?, 1, 1, DATE '2027-02-01')
                """, UsuarioDeTeste.ID, UUID.fromString(cartao), lancamento, UUID.randomUUID());
    }

    /** Grava o que está pendente e esquece o que está na memória: a próxima leitura vem do banco. */
    private void relerDoBanco() {
        entityManager.flush();
        entityManager.clear();
        PessoaNoBanco.definir(jdbc, UsuarioDeTeste.ID);
    }

    private ResultActions criar(String apelido, int diaFechamento, String limite) throws Exception {
        return mockMvc.perform(post(URL).contentType(MediaType.APPLICATION_JSON)
                .content(corpo(apelido, diaFechamento, limite)));
    }

    private String idDoCriado(String apelido) throws Exception {
        return JsonPath.read(criar(apelido, 28, "null").andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(), "$.id");
    }

    private ResultActions arquivar(String id, boolean arquivado) throws Exception {
        return mockMvc.perform(put(URL + "/" + id + "/arquivado").contentType(MediaType.APPLICATION_JSON)
                .content("{\"arquivado\": %s}".formatted(arquivado)));
    }

    private static String corpo(String apelido, int diaFechamento, String limite) {
        return """
                {"apelido": "%s", "cor": "roxo", "diaFechamento": %d, "diaVencimento": 5, "limite": %s,
                 "nasProximasContas": true}
                """.formatted(apelido, diaFechamento, limite);
    }
}
