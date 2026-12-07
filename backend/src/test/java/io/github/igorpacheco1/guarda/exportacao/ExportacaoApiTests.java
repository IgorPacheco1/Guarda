package io.github.igorpacheco1.guarda.exportacao;

import io.github.igorpacheco1.guarda.ComoUsuarioDeTeste;
import io.github.igorpacheco1.guarda.PessoaNoBanco;
import io.github.igorpacheco1.guarda.TestcontainersConfiguration;
import io.github.igorpacheco1.guarda.UsuarioDeTeste;
import io.github.igorpacheco1.guarda.UsuarioDeTesteNoBanco;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.convention.TestBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Testa o {@code GET /api/v1/eu/exportacao} (#268, ADR-0036) com PostgreSQL real: abre o
 * {@code .zip} devolvido e confere cada arquivo.
 *
 * <p>O relógio fica parado em 03/11/2026 às 02:00 UTC, que ainda é dia 02/11 em Brasília: o nome
 * do arquivo usa o dia de Brasília.
 */
@ComoUsuarioDeTeste
@Import({TestcontainersConfiguration.class, UsuarioDeTesteNoBanco.class})
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class ExportacaoApiTests {

    private static final String URL = "/api/v1/eu/exportacao";
    private static final String CABECALHO_TRANSACOES = "﻿Data;Tipo;Categoria;Valor;Descrição;Lançado em\r\n";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbc;

    @TestBean
    private Clock clock;

    private UUID mercado;
    private UUID salario;

    static Clock clock() {
        return Clock.fixed(Instant.parse("2026-11-03T02:00:00Z"), ZoneOffset.UTC);
    }

    @BeforeEach
    void buscarCategorias() {
        mercado = jdbc.queryForObject("SELECT id FROM categoria WHERE sistema AND nome = 'Mercado'", UUID.class);
        salario = jdbc.queryForObject("SELECT id FROM categoria WHERE sistema AND nome = 'Salário'", UUID.class);
    }

    @Test
    void devolveUmZipParaBaixarComONomeDoDiaDeBrasilia() throws Exception {
        mockMvc.perform(get(URL))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CONTENT_TYPE, "application/zip"))
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=\"guarda-dados-2026-11-02.zip\""))
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, containsString("no-store")));
    }

    @Test
    void oZipTemOsTresArquivosNestaOrdem() throws Exception {
        assertThat(exportar().keySet())
                .containsExactly(ExportacaoService.TRANSACOES, ExportacaoService.CATEGORIAS, ExportacaoService.LEIAME);
    }

    @Test
    void semLancamentosOCsvDeTransacoesTemSoOCabecalho() throws Exception {
        assertThat(exportar().get(ExportacaoService.TRANSACOES)).isEqualTo(CABECALHO_TRANSACOES);
    }

    @Test
    void transacoesSaemEmOrdemDeDataNoPadraoBrasileiro() throws Exception {
        lancar(mercado, "1234.50", "2026-10-31", "Pão; leite e café", "2026-10-31T15:30:00Z");
        lancar(salario, "4500.00", "2026-10-05", null, "2026-10-05T12:00:00Z");

        assertThat(exportar().get(ExportacaoService.TRANSACOES)).isEqualTo(CABECALHO_TRANSACOES
                + "05/10/2026;Receita;Salário;4500,00;;05/10/2026 09:00:00\r\n"
                + "31/10/2026;Despesa;Mercado;1234,50;\"Pão; leite e café\";31/10/2026 12:30:00\r\n");
    }

    @Test
    void descricaoQueComecaComoFormulaGanhaApostrofo() throws Exception {
        lancar(mercado, "10.00", "2026-11-01", "=HYPERLINK(\"http://exemplo.invalid\")", "2026-11-01T12:00:00Z");

        assertThat(exportar().get(ExportacaoService.TRANSACOES))
                .contains(";\"'=HYPERLINK(\"\"http://exemplo.invalid\"\")\";");
    }

    @Test
    void categoriasTrazemAsDoAppEAsCriadasPelaPessoa() throws Exception {
        jdbc.update("INSERT INTO categoria (nome, tipo, usuario_id, icone, cor) VALUES ('Pets', 'DESPESA', ?, 'paw-print', 'roxo')",
                UsuarioDeTeste.ID);

        String categorias = exportar().get(ExportacaoService.CATEGORIAS);

        assertThat(categorias).startsWith("﻿Nome;Tipo;Ícone;Cor;Padrão do app\r\n");
        assertThat(categorias).contains("Pets;Despesa;paw-print;roxo;Não\r\n");
        assertThat(categorias).containsPattern("\r\nMercado;Despesa;[^;]+;[^;]+;Sim\r\n");
        assertThat(categorias).containsPattern("\r\nSalário;Receita;[^;]+;[^;]+;Sim\r\n");
    }

    @Test
    void oLeiameExplicaAsColunas() throws Exception {
        String leiame = exportar().get(ExportacaoService.LEIAME);

        assertThat(leiame).startsWith("﻿Seus dados do Guardá");
        assertThat(leiame).contains("transacoes.csv", "categorias.csv", "ponto e vírgula");
    }

    @Test
    void dadosDeOutraPessoaNuncaEntram() throws Exception {
        UUID outra = UUID.randomUUID();
        jdbc.update("INSERT INTO usuario (id, email, senha_hash) VALUES (?, 'outra@email.com', '!sem-login')", outra);
        PessoaNoBanco.definir(jdbc, outra); // com o RLS, só a própria dona grava (a requisição volta ao usuário de teste)
        jdbc.update("INSERT INTO categoria (nome, tipo, usuario_id, icone, cor) VALUES ('Segredo', 'DESPESA', ?, 'lock', 'cinza')",
                outra);
        jdbc.update("""
                INSERT INTO transacao (usuario_id, categoria_id, valor, data, descricao)
                VALUES (?, ?, 99.00, CAST('2026-11-01' AS DATE), 'gasto da outra pessoa')
                """, outra, mercado);

        Map<String, String> arquivos = exportar();

        assertThat(arquivos.get(ExportacaoService.TRANSACOES)).isEqualTo(CABECALHO_TRANSACOES);
        assertThat(arquivos.get(ExportacaoService.CATEGORIAS)).doesNotContain("Segredo");
    }

    /** Faz a exportação e devolve o conteúdo de cada arquivo do zip, na ordem em que vieram. */
    private Map<String, String> exportar() throws Exception {
        MvcResult resultado = mockMvc.perform(get(URL)).andExpect(status().isOk()).andReturn();
        return abrirZip(resultado.getResponse().getContentAsByteArray());
    }

    private static Map<String, String> abrirZip(byte[] bytes) throws IOException {
        Map<String, String> arquivos = new LinkedHashMap<>();
        try (ZipInputStream zip = new ZipInputStream(new ByteArrayInputStream(bytes), StandardCharsets.UTF_8)) {
            ZipEntry entrada;
            while ((entrada = zip.getNextEntry()) != null) {
                arquivos.put(entrada.getName(), new String(zip.readAllBytes(), StandardCharsets.UTF_8));
            }
        }
        return arquivos;
    }

    private void lancar(UUID categoriaId, String valor, String data, String descricao, String criadoEm) {
        jdbc.update("""
                INSERT INTO transacao (usuario_id, categoria_id, valor, data, descricao, criado_em)
                VALUES (?::uuid, ?, CAST(? AS NUMERIC), CAST(? AS DATE), ?, CAST(? AS TIMESTAMPTZ))
                """, UsuarioDeTeste.ID_TEXTO, categoriaId, valor, data, descricao, criadoEm);
    }
}
