package io.github.igorpacheco1.guarda.relatorio;

import io.github.igorpacheco1.guarda.ComoUsuarioDeTeste;
import io.github.igorpacheco1.guarda.PessoaNoBanco;
import io.github.igorpacheco1.guarda.TestcontainersConfiguration;
import io.github.igorpacheco1.guarda.UsuarioDeTeste;
import io.github.igorpacheco1.guarda.UsuarioDeTesteNoBanco;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.openpdf.text.pdf.PdfReader;
import org.openpdf.text.pdf.parser.PdfTextExtractor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.convention.TestBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Testa o {@code GET /api/v1/relatorios/mes} (#270, ADR-0037) com PostgreSQL real: confere os
 * cabeçalhos e lê o texto do PDF devolvido. O relógio fica parado em 01/12/2026 às 12:00 UTC.
 */
@ComoUsuarioDeTeste
@Import({TestcontainersConfiguration.class, UsuarioDeTesteNoBanco.class})
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class RelatorioApiTests {

    private static final String URL = "/api/v1/relatorios/mes";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbc;

    @TestBean
    private Clock clock;

    private UUID mercado;
    private UUID salario;

    static Clock clock() {
        return Clock.fixed(Instant.parse("2026-12-01T12:00:00Z"), ZoneOffset.UTC);
    }

    @BeforeEach
    void buscarCategorias() {
        mercado = jdbc.queryForObject("SELECT id FROM categoria WHERE sistema AND nome = 'Mercado'", UUID.class);
        salario = jdbc.queryForObject("SELECT id FROM categoria WHERE sistema AND nome = 'Salário'", UUID.class);
    }

    @Test
    void devolveOPdfParaBaixarComONomeDoMes() throws Exception {
        mockMvc.perform(get(URL).param("mes", "2026-11"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CONTENT_TYPE, "application/pdf"))
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=\"guarda-2026-11.pdf\""))
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, containsString("no-store")));
    }

    @Test
    void oPdfTrazOsNumerosEOsLancamentosDoMes() throws Exception {
        lancar(salario, "4500.00", "2026-11-05", null);
        lancar(mercado, "187.35", "2026-11-20", "Feira da semana");
        lancar(mercado, "99.00", "2026-10-31", "Mês anterior");

        String texto = textoDoPdf("2026-11");

        assertThat(texto).contains(
                "Resumo de novembro de 2026",
                "Gerado em 01/12/2026 às 09:00",
                "+ R$ 4.500,00",
                "− R$ 187,35",
                "R$ 4.312,65",
                "Feira da semana",
                "20/11/2026");
        assertThat(texto).doesNotContain("Mês anterior");
    }

    @Test
    void aCompraParceladaMostraAParcelaAoLadoDaDescricao() throws Exception {
        UUID cartao = jdbc.queryForObject("""
                INSERT INTO cartao (usuario_id, apelido, cor, dia_fechamento, dia_vencimento)
                VALUES (?, 'Roxinho', 'roxo', 28, 5) RETURNING id
                """, UUID.class, UsuarioDeTeste.ID);
        lancar(mercado, "60.00", "2026-11-12", "Mochila");
        lancar(mercado, "20.00", "2026-11-13", "Feira");
        jdbc.update("""
                INSERT INTO cartao_lancamento (usuario_id, transacao_id, cartao_id, compra_id, parcela, total_parcelas,
                                               mes_da_fatura)
                SELECT usuario_id, id, ?, id, CASE descricao WHEN 'Feira' THEN 1 ELSE 2 END,
                       CASE descricao WHEN 'Feira' THEN 1 ELSE 10 END, DATE '2026-12-01'
                FROM transacao WHERE descricao IN ('Mochila', 'Feira')
                """, cartao);

        String texto = textoDoPdf("2026-11");

        assertThat(texto).contains("Mochila (parcela 2 de 10)", "Feira").doesNotContain("1 de 1");
    }

    @Test
    void lancamentosDeOutraPessoaNuncaEntram() throws Exception {
        UUID outra = UUID.randomUUID();
        jdbc.update("INSERT INTO usuario (id, email, senha_hash) VALUES (?, 'outra@email.com', '!sem-login')", outra);
        PessoaNoBanco.definir(jdbc, outra); // com o RLS, só a própria dona grava (a requisição volta ao usuário de teste)
        jdbc.update("""
                INSERT INTO transacao (usuario_id, categoria_id, valor, data, descricao)
                VALUES (?, ?, 77.00, CAST('2026-11-10' AS DATE), 'gasto da outra pessoa')
                """, outra, mercado);

        String texto = textoDoPdf("2026-11");

        assertThat(texto).doesNotContain("gasto da outra pessoa", "77,00");
        assertThat(texto).contains("Nenhum lançamento neste mês.");
    }

    @Test
    void mesForaDoFormatoRetorna400NoCampoMes() throws Exception {
        mockMvc.perform(get(URL).param("mes", "11/2026"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("mes"));
        mockMvc.perform(get(URL).param("mes", "2026-13"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void semOMesRetorna400() throws Exception {
        mockMvc.perform(get(URL)).andExpect(status().isBadRequest());
    }

    private String textoDoPdf(String mes) throws Exception {
        byte[] pdf = mockMvc.perform(get(URL).param("mes", mes))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsByteArray();
        return new PdfTextExtractor(new PdfReader(pdf)).getTextFromPage(1);
    }

    private void lancar(UUID categoriaId, String valor, String data, String descricao) {
        jdbc.update("""
                INSERT INTO transacao (usuario_id, categoria_id, valor, data, descricao)
                VALUES (?::uuid, ?, CAST(? AS NUMERIC), CAST(? AS DATE), ?)
                """, UsuarioDeTeste.ID_TEXTO, categoriaId, valor, data, descricao);
    }
}
