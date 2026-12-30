package io.github.igorpacheco1.guarda.conta;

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
 * A API das contas (#302) de ponta a ponta, com PostgreSQL real (Testcontainers): cadastro,
 * vencimentos do período e isolamento entre pessoas.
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
class ContaApiTests {

    private static final String URL = "/api/v1/contas";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private EntityManager entityManager;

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

    // ---------------------------------------------------------------- cadastro

    @Test
    void criarRetorna201ComACategoriaResumida() throws Exception {
        criar("  Financiamento do carro ", "310.00", moradia, "2026-10-20", "PARCELADA", 10)
                .andExpect(status().isCreated())
                .andExpect(header().string("Location", matchesPattern(".*/api/v1/contas/[0-9a-f-]{36}$")))
                .andExpect(jsonPath("$.descricao").value("Financiamento do carro"))
                .andExpect(jsonPath("$.valor").value(310.00))
                .andExpect(jsonPath("$.primeiroVencimento").value("2026-10-20"))
                .andExpect(jsonPath("$.repeticao").value("PARCELADA"))
                .andExpect(jsonPath("$.parcelas").value(10))
                .andExpect(jsonPath("$.ultimoVencimento").value("2027-07-20"))
                .andExpect(jsonPath("$.categoria.nome").value("Moradia"))
                .andExpect(jsonPath("$.categoria.tipo").value("DESPESA"));
    }

    /** Todo mês com fim (#400): criar, ver os 12 vencimentos e não deixar o fim antes de um já pago. */
    @Test
    void contaDeTodoMesComFim() throws Exception {
        String json = mockMvc.perform(post(URL).contentType(MediaType.APPLICATION_JSON)
                        .content(corpoComMeses("2026-11-05", 12)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.meses").value(12))
                .andExpect(jsonPath("$.parcelas").value(nullValue()))
                .andExpect(jsonPath("$.ultimoVencimento").value("2027-10-05"))
                .andReturn().getResponse().getContentAsString();
        UUID id = UUID.fromString(JsonPath.read(json, "$.id"));
        pagar(id, "2027-01-05");

        mockMvc.perform(put(URL + "/" + id).contentType(MediaType.APPLICATION_JSON).content(corpoComMeses("2026-11-05", 2)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("meses"));
        mockMvc.perform(put(URL + "/" + id).contentType(MediaType.APPLICATION_JSON).content(corpoComMeses("2026-11-05", 3)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ultimoVencimento").value("2027-01-05"));
        mockMvc.perform(get(URL + "/vencimentos").param("de", "2026-11-01").param("ate", "2027-12-31"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].vencimento", contains("2026-11-05", "2026-12-05", "2027-01-05")))
                .andExpect(jsonPath("$[*].parcela", contains(1, 2, 3)))
                .andExpect(jsonPath("$[2].parcelas").value(3));
    }

    @Test
    void listarTrazAsContasPeloPrimeiroVencimento() throws Exception {
        criar("Internet", "99.90", moradia, "2026-12-07", "MENSAL", null);
        criar("Aluguel", "1200.00", moradia, "2026-12-05", "MENSAL", null);

        mockMvc.perform(get(URL))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].descricao", contains("Aluguel", "Internet")))
                .andExpect(jsonPath("$[0].parcelas").value(nullValue()))
                .andExpect(jsonPath("$[0].ultimoVencimento").value(nullValue()));
    }

    @Test
    void buscarEditarEExcluir() throws Exception {
        String id = idDaCriada("Aluguel", "1200.00", moradia, "2026-12-05", "MENSAL", null);

        mockMvc.perform(get(URL + "/" + id)).andExpect(status().isOk())
                .andExpect(jsonPath("$.descricao").value("Aluguel"));
        mockMvc.perform(put(URL + "/" + id).contentType(MediaType.APPLICATION_JSON)
                        .content(corpo("Aluguel novo", "1350.00", moradia, "2026-12-05", "ANUAL", null)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.descricao").value("Aluguel novo"))
                .andExpect(jsonPath("$.repeticao").value("ANUAL"));
        mockMvc.perform(delete(URL + "/" + id)).andExpect(status().isNoContent());
        mockMvc.perform(get(URL + "/" + id)).andExpect(status().isNotFound());
    }

    @Test
    void excluirAContaMantemOLancamentoQueElaGerou() throws Exception {
        String id = idDaCriada("Aluguel", "1200.00", moradia, "2026-12-05", "MENSAL", null);
        UUID lancamento = pagar(UUID.fromString(id), "2026-12-05");

        mockMvc.perform(delete(URL + "/" + id)).andExpect(status().isNoContent());
        entityManager.flush();

        assertThat(jdbc.queryForObject("SELECT count(*) FROM transacao WHERE id = ?", Integer.class, lancamento)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM conta_pagamento", Integer.class)).isZero();
    }

    @Test
    void dadosInvalidosDao400ComOCampo() throws Exception {
        criar("   ", "1200.00", moradia, "2026-12-05", "MENSAL", null)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("descricao"));
        criar("Aluguel", "1200.00", moradia, "2026-12-05", "PARCELADA", null)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("parcelas"));
        criar("Aluguel", "1200.00", moradia, "2030-12-05", "MENSAL", null)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("primeiroVencimento"));
        criar("Aluguel", "1200.00", UUID.randomUUID(), "2026-12-05", "MENSAL", null)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("categoriaId"));
        criar("Aluguel", "1200.00", moradia, "2026-12-05", "SEMANAL", null)
                .andExpect(status().isBadRequest());
    }

    // ---------------------------------------------------------------- vencimentos

    @Test
    void vencimentosDoPeriodoComASituacao() throws Exception {
        String aluguel = idDaCriada("Aluguel", "1200.00", moradia, "2026-11-05", "MENSAL", null);
        idDaCriada("Salário", "4800.00", salario, "2026-12-10", "MENSAL", null);
        pagar(UUID.fromString(aluguel), "2026-11-05");

        mockMvc.perform(get(URL + "/vencimentos").param("de", "2026-11-01").param("ate", "2026-12-31"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(3)))
                .andExpect(jsonPath("$[*].vencimento", contains("2026-11-05", "2026-12-05", "2026-12-10")))
                .andExpect(jsonPath("$[*].situacao", contains("PAGA", "ATRASADA", "EM_ABERTO")))
                .andExpect(jsonPath("$[0].pagamento.valor").value(1210.00))
                .andExpect(jsonPath("$[0].pagamento.data").value("2026-11-06"))
                .andExpect(jsonPath("$[1].pagamento").value(nullValue()))
                .andExpect(jsonPath("$[2].categoria.tipo").value("RECEITA"));
    }

    @Test
    void vencimentosComPeriodoInvalidoDao400() throws Exception {
        mockMvc.perform(get(URL + "/vencimentos").param("de", "2026-12-01"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("ate"));
        mockMvc.perform(get(URL + "/vencimentos").param("de", "2026-12-01").param("ate", "2029-12-31"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("ate"));
    }

    // ---------------------------------------------------------------- isolamento

    @Test
    void contaDeOutraPessoaNaoApareceNemMuda() throws Exception {
        UUID outra = UUID.randomUUID();
        jdbc.update("INSERT INTO usuario (id, email, senha_hash) VALUES (?, ?, 'x')", outra, "outra-" + outra + "@email.com");
        PessoaNoBanco.definir(jdbc, outra);
        UUID daOutra = jdbc.queryForObject("""
                INSERT INTO conta (usuario_id, categoria_id, descricao, valor, primeiro_vencimento, repeticao)
                VALUES (?, ?, 'Da outra', 50.00, DATE '2026-12-10', 'MENSAL') RETURNING id
                """, UUID.class, outra, moradia);

        mockMvc.perform(get(URL)).andExpect(jsonPath("$", hasSize(0)));
        mockMvc.perform(get(URL + "/vencimentos").param("de", "2026-12-01").param("ate", "2026-12-31"))
                .andExpect(jsonPath("$", hasSize(0)));
        mockMvc.perform(get(URL + "/" + daOutra)).andExpect(status().isNotFound());
        mockMvc.perform(put(URL + "/" + daOutra).contentType(MediaType.APPLICATION_JSON)
                        .content(corpo("Minha agora", "1.00", moradia, "2026-12-10", "MENSAL", null)))
                .andExpect(status().isNotFound());
        mockMvc.perform(delete(URL + "/" + daOutra)).andExpect(status().isNotFound());

        PessoaNoBanco.definir(jdbc, outra); // confere como a dona: com o RLS, só ela vê a conta
        assertThat(jdbc.queryForObject("SELECT descricao FROM conta WHERE id = ?", String.class, daOutra)).isEqualTo("Da outra");
    }

    @Test
    void contaEmCategoriaDeOutraPessoaDa400() throws Exception {
        UUID outra = UUID.randomUUID();
        jdbc.update("INSERT INTO usuario (id, email, senha_hash) VALUES (?, ?, 'x')", outra, "outra-" + outra + "@email.com");
        PessoaNoBanco.definir(jdbc, outra);
        UUID petsDaOutra = jdbc.queryForObject(
                "INSERT INTO categoria (nome, tipo, usuario_id) VALUES ('Pets', 'DESPESA', ?) RETURNING id", UUID.class, outra);

        criar("Ração", "150.00", petsDaOutra, "2026-12-10", "MENSAL", null)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("categoriaId"));
    }

    // ---------------------------------------------------------------- apoio

    /** Grava um pagamento direto no banco (a API de pagar tem os testes dela, #303). Devolve o lançamento. */
    private UUID pagar(UUID conta, String vencimento) {
        entityManager.flush();
        PessoaNoBanco.definir(jdbc, UsuarioDeTeste.ID);
        UUID lancamento = jdbc.queryForObject("""
                INSERT INTO transacao (usuario_id, categoria_id, valor, data) VALUES (?, ?, 1210.00, DATE '2026-11-06')
                RETURNING id
                """, UUID.class, UsuarioDeTeste.ID, moradia);
        jdbc.update("INSERT INTO conta_pagamento (usuario_id, conta_id, vencimento, transacao_id) VALUES (?, ?, CAST(? AS DATE), ?)",
                UsuarioDeTeste.ID, conta, vencimento, lancamento);
        return lancamento;
    }

    private ResultActions criar(String descricao, String valor, UUID categoria, String vencimento, String repeticao,
                                Integer parcelas) throws Exception {
        return mockMvc.perform(post(URL).contentType(MediaType.APPLICATION_JSON)
                .content(corpo(descricao, valor, categoria, vencimento, repeticao, parcelas)));
    }

    private String idDaCriada(String descricao, String valor, UUID categoria, String vencimento, String repeticao,
                              Integer parcelas) throws Exception {
        String json = criar(descricao, valor, categoria, vencimento, repeticao, parcelas)
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(json, "$.id");
    }

    private static String corpo(String descricao, String valor, UUID categoria, String vencimento, String repeticao,
                                Integer parcelas) {
        return """
                {"descricao": "%s", "valor": %s, "categoriaId": "%s", "primeiroVencimento": "%s",
                 "repeticao": "%s", "parcelas": %s}
                """.formatted(descricao, valor, categoria, vencimento, repeticao, parcelas);
    }

    private String corpoComMeses(String vencimento, int meses) {
        return """
                {"descricao": "Academia", "valor": 99.90, "categoriaId": "%s", "primeiroVencimento": "%s",
                 "repeticao": "MENSAL", "meses": %d}
                """.formatted(moradia, vencimento, meses);
    }

    private UUID idDaCategoria(String nome) {
        return jdbc.queryForObject("SELECT id FROM categoria WHERE sistema AND nome = ?", UUID.class, nome);
    }
}
