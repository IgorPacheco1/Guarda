package io.github.igorpacheco1.guarda.conta;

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
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * O {@code GET /api/v1/contas/calendario.ics} (#304) de ponta a ponta, com PostgreSQL real: o tipo
 * da resposta, os cabeçalhos, as opções, os acentos e o isolamento entre pessoas.
 *
 * <p>Hoje é 07/12/2026 (relógio parado com {@code @TestBean}).
 */
@ComoUsuarioDeTeste
@Import({TestcontainersConfiguration.class, UsuarioDeTesteNoBanco.class})
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class CalendarioDasContasApiTests {

    private static final String URL = "/api/v1/contas/calendario.ics";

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
        moradia = jdbc.queryForObject("SELECT id FROM categoria WHERE sistema AND nome = 'Moradia'", UUID.class);
        salario = jdbc.queryForObject("SELECT id FROM categoria WHERE sistema AND nome = 'Salário'", UUID.class);
    }

    @Test
    void devolveOArquivoComOsCabecalhosCertos() throws Exception {
        criarConta("Conta de luz, água; gás", "150.00", moradia, "2026-12-15");

        String ics = mockMvc.perform(get(URL))
                .andExpect(status().isOk())
                .andExpect(content().contentType("text/calendar;charset=UTF-8"))
                .andExpect(header().string("Cache-Control", containsString("no-store")))
                .andExpect(header().string("Content-Disposition", containsString("guarda-contas.ics")))
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);

        assertThat(LeitorDeIcs.linhas(ics)).contains("X-WR-CALNAME:Guardá — Contas");
        assertThat(LeitorDeIcs.eventos(ics)).singleElement().satisfies(evento -> assertThat(evento).contains(
                "DTSTART;VALUE=DATE:20261215",
                "RRULE:FREQ=MONTHLY",
                "SUMMARY:Pagar Conta de luz\\, água\\; gás · R$ 150\\,00",
                "TRIGGER;RELATED=START:-PT15H"));
    }

    @Test
    void opcoesPelaUrl() throws Exception {
        criarConta("Internet", "99.90", moradia, "2026-12-10");
        criarConta("Salário", "4800.00", salario, "2026-12-05");

        String ics = mockMvc.perform(get(URL).param("tipos", "RECEBER").param("valorNoTitulo", "false")
                        .param("detalhes", "false").param("nome", "Casa da Ana"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);

        assertThat(LeitorDeIcs.linhas(ics)).contains("X-WR-CALNAME:Casa da Ana");
        List<List<String>> eventos = LeitorDeIcs.eventos(ics);
        assertThat(eventos).singleElement().satisfies(evento -> {
            assertThat(evento).contains("SUMMARY:Receber Salário");
            assertThat(evento).noneMatch(l -> l.contains("R$") || l.startsWith("DESCRIPTION:Categoria"));
        });
    }

    @Test
    void opcoesInvalidasDao400() throws Exception {
        mockMvc.perform(get(URL).param("nome", "a".repeat(61)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("nome"));
        mockMvc.perform(get(URL).param("tipos", "TALVEZ")).andExpect(status().isBadRequest());
    }

    @Test
    void soAsContasDaPessoa() throws Exception {
        UUID outra = UUID.randomUUID();
        jdbc.update("INSERT INTO usuario (id, email, senha_hash) VALUES (?, ?, 'x')", outra, "outra-" + outra + "@email.com");
        PessoaNoBanco.definir(jdbc, outra);
        jdbc.update("""
                INSERT INTO conta (usuario_id, categoria_id, descricao, valor, primeiro_vencimento, repeticao)
                VALUES (?, ?, 'Da outra', 50.00, DATE '2026-12-10', 'MENSAL')
                """, outra, moradia);

        String ics = mockMvc.perform(get(URL)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);

        assertThat(LeitorDeIcs.eventos(ics)).isEmpty();
        assertThat(ics).doesNotContain("Da outra");
    }

    private void criarConta(String descricao, String valor, UUID categoria, String primeiroVencimento) throws Exception {
        mockMvc.perform(post("/api/v1/contas").contentType(MediaType.APPLICATION_JSON).content("""
                        {"descricao": "%s", "valor": %s, "categoriaId": "%s", "primeiroVencimento": "%s",
                         "repeticao": "MENSAL", "parcelas": null}
                        """.formatted(descricao, valor, categoria, primeiroVencimento)))
                .andExpect(status().isCreated());
    }
}
