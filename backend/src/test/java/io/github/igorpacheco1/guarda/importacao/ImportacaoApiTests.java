package io.github.igorpacheco1.guarda.importacao;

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
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.UUID;

import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.matchesPattern;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Testa o {@code POST /api/v1/importacoes/previa} (#275, ADR-0038) com PostgreSQL real e os
 * extratos inventados de {@code src/test/resources/importacao}. A prévia nunca grava nada.
 */
@ComoUsuarioDeTeste
@Import({TestcontainersConfiguration.class, UsuarioDeTesteNoBanco.class})
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class ImportacaoApiTests {

    private static final String URL = "/api/v1/importacoes/previa";
    private static final String OFX_DA_CONTA = "ofx/conta-sgml-1252.ofx";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbc;

    private UUID mercado;
    private UUID alimentacaoFora;

    @BeforeEach
    void buscarCategorias() {
        mercado = categoria("Mercado");
        alimentacaoFora = categoria("Alimentação fora");
    }

    @Test
    void lancamentosNovosVemComACategoriaSugeridaEOIdExterno() throws Exception {
        previa(recurso(OFX_DA_CONTA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.origem").value("OFX do banco 0999"))
                .andExpect(jsonPath("$.de").value("2026-11-03"))
                .andExpect(jsonPath("$.ate").value("2026-11-20"))
                .andExpect(jsonPath("$.lancamentos", hasSize(3)))
                .andExpect(jsonPath("$.lancamentos[0].descricao").value("PAGAMENTO PADARIA PÃO DOURADO"))
                .andExpect(jsonPath("$.lancamentos[0].valor").value(12.50))
                .andExpect(jsonPath("$.lancamentos[0].tipo").value("DESPESA"))
                .andExpect(jsonPath("$.lancamentos[0].situacao").value("NOVO"))
                // Sem histórico, a palavra da descrição indica a categoria (#327).
                .andExpect(jsonPath("$.lancamentos[0].categoriaSugerida.nome").value("Alimentação fora"))
                .andExpect(jsonPath("$.lancamentos[0].idExterno", matchesPattern("[0-9a-f]{64}")))
                .andExpect(jsonPath("$.lancamentos[0].parecido").value(nullValue()))
                .andExpect(jsonPath("$.lancamentos[1].categoriaSugerida.nome").value("Salário"));
    }

    @Test
    void semHistoricoNemPalavraConhecidaVemACategoriaPadraoDoTipo() throws Exception {
        previa(csv("date,title,amount", "2026-11-10,Pix enviado para Maria Exemplo,30.00",
                "2026-11-11,Pix recebido de Joao Exemplo,-50.00"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.lancamentos[0].categoriaSugerida.nome").value("Outras despesas"))
                .andExpect(jsonPath("$.lancamentos[1].categoriaSugerida.nome").value("Outras receitas"));
    }

    @Test
    void naPrimeiraImportacaoAsLojasConhecidasJaVemComACategoria() throws Exception {
        previa(csv("date,title,amount",
                "2026-11-10,Uber *Trip,18.40",
                "2026-11-11,Ifood *Restaurante Exemplo,42.90",
                "2026-11-12,Drogaria Exemplo,25.00",
                "2026-11-13,Supermercado Exemplo,187.35",
                "2026-11-14,Netflix.com,39.90"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.lancamentos[0].categoriaSugerida.nome").value("Transporte"))
                .andExpect(jsonPath("$.lancamentos[1].categoriaSugerida.nome").value("Alimentação fora"))
                .andExpect(jsonPath("$.lancamentos[2].categoriaSugerida.nome").value("Saúde"))
                .andExpect(jsonPath("$.lancamentos[3].categoriaSugerida.nome").value("Mercado"))
                .andExpect(jsonPath("$.lancamentos[4].categoriaSugerida.nome").value("Assinaturas"));
    }

    @Test
    void oQueAPessoaJaUsouGanhaDaPalavraChave() throws Exception {
        UUID lazer = categoria("Lazer");
        lancar(lazer, "30.00", "2026-10-01", "Uber *Trip", null);

        previa(csv("date,title,amount", "2026-11-10,UBER *TRIP,18.40"))
                .andExpect(jsonPath("$.lancamentos[0].categoriaSugerida.nome").value("Lazer"));
    }

    @Test
    void reconheceAMesmaLojaComCodigosECidadeDiferentes() throws Exception {
        lancar(mercado, "30.00", "2026-10-01", "Compra no débito - Loja Exemplo Centro", null);

        previa(csv("date,title,amount", "2026-11-10,LOJA EXEMPLO *1234 BELO HORIZONTE,18.40"))
                .andExpect(jsonPath("$.lancamentos[0].categoriaSugerida.nome").value("Mercado"));
    }

    @Test
    void oHistoricoExatoGanhaDoTolerante() throws Exception {
        UUID lazer = categoria("Lazer");
        lancar(lazer, "30.00", "2026-10-01", "Loja Exemplo Shopping", null);
        lancar(mercado, "30.00", "2026-10-02", "Loja Exemplo Centro", null);

        // A mais recente com a mesma loja é Mercado, mas esta descrição exata já foi Lazer.
        previa(csv("date,title,amount", "2026-11-10,LOJA EXEMPLO SHOPPING,18.40"))
                .andExpect(jsonPath("$.lancamentos[0].categoriaSugerida.nome").value("Lazer"));
    }

    @Test
    void todaCategoriaDasPalavrasChaveExisteNoSistema() {
        PalavrasChave.categoriasCitadas().forEach(nome ->
                org.assertj.core.api.Assertions.assertThat(jdbc.queryForObject(
                        "SELECT count(*) FROM categoria WHERE sistema AND nome = ?", Integer.class, nome))
                        .as(nome).isEqualTo(1));
    }

    @Test
    void aPreviaNaoGravaNada() throws Exception {
        previa(recurso(OFX_DA_CONTA)).andExpect(status().isOk());

        org.assertj.core.api.Assertions.assertThat(
                jdbc.queryForObject("SELECT count(*) FROM transacao", Integer.class)).isZero();
    }

    @Test
    void sugereACategoriaUsadaPorUltimoComAMesmaDescricao() throws Exception {
        lancar(mercado, "30.00", "2026-10-01", "Pagamento padaria pão dourado", null);
        lancar(alimentacaoFora, "20.00", "2026-10-15", "PAGAMENTO PADARIA PAO DOURADO 123", null);

        previa(recurso(OFX_DA_CONTA))
                .andExpect(jsonPath("$.lancamentos[0].categoriaSugerida.nome").value("Alimentação fora"));
    }

    @Test
    void oMesmoLancamentoImportadoAntesVemComoJaImportado() throws Exception {
        String id = IdExterno.calcular(UsuarioDeTeste.ID, "ofx", "0999", "12345-6", "20261103001");
        lancar(mercado, "12.50", "2026-11-03", "Importado antes", id);

        previa(recurso(OFX_DA_CONTA))
                .andExpect(jsonPath("$.lancamentos[0].situacao").value("JA_IMPORTADO"))
                .andExpect(jsonPath("$.lancamentos[0].parecido").value(nullValue()))
                .andExpect(jsonPath("$.lancamentos[1].situacao").value("NOVO"));
    }

    @Test
    void mesmaDataValorETipoDeUmLancamentoFeitoAMaoVemComoTalvezJaLancado() throws Exception {
        UUID feitoAMao = lancar(mercado, "187.35", "2026-11-20", "Feira", null);

        previa(recurso(OFX_DA_CONTA))
                .andExpect(jsonPath("$.lancamentos[2].situacao").value("TALVEZ_JA_LANCADO"))
                .andExpect(jsonPath("$.lancamentos[2].parecido.id").value(feitoAMao.toString()))
                .andExpect(jsonPath("$.lancamentos[2].parecido.descricao").value("Feira"))
                .andExpect(jsonPath("$.lancamentos[2].parecido.categoria").value("Mercado"))
                .andExpect(jsonPath("$.lancamentos[0].situacao").value("NOVO"));
    }

    @Test
    void umLancamentoExistenteSoMarcaUmaLinhaDoExtrato() throws Exception {
        lancar(mercado, "5.00", "2026-11-03", null, null);
        String csv = "Data;Histórico;Valor\n03/11/2026;Café;-5,00\n03/11/2026;Café;-5,00\n";

        previa(arquivo("extrato.csv", csv.getBytes(StandardCharsets.UTF_8)), "0", "1", "2")
                .andExpect(jsonPath("$.lancamentos[0].situacao").value("TALVEZ_JA_LANCADO"))
                .andExpect(jsonPath("$.lancamentos[1].situacao").value("NOVO"));
    }

    @Test
    void oMesmoLancamentoDuasVezesNoArquivoSoOPrimeiroEntra() throws Exception {
        String csv = "Data,Valor,Identificador,Descrição\n03/11/2026,-1.00,abc,x\n03/11/2026,-1.00,abc,x\n";

        previa(arquivo("nubank.csv", csv.getBytes(StandardCharsets.UTF_8)))
                .andExpect(jsonPath("$.origem").value("Nubank, conta"))
                .andExpect(jsonPath("$.lancamentos[0].situacao").value("NOVO"))
                .andExpect(jsonPath("$.lancamentos[1].situacao").value("JA_IMPORTADO"));
    }

    @Test
    void dadosDeOutraPessoaNaoMarcamDuplicadoNemSugeremCategoria() throws Exception {
        UUID outra = UUID.randomUUID();
        jdbc.update("INSERT INTO usuario (id, email, senha_hash) VALUES (?, 'outra@email.com', '!sem-login')", outra);
        PessoaNoBanco.definir(jdbc, outra); // com o RLS, só a própria dona grava (a requisição volta ao usuário de teste)
        lancarComo(outra, alimentacaoFora, "187.35", "2026-11-20", "MERCADO SÃO JOÃO",
                IdExterno.calcular(outra, "ofx", "0999", "12345-6", "20261103001"));

        previa(recurso(OFX_DA_CONTA))
                .andExpect(jsonPath("$.lancamentos[0].situacao").value("NOVO"))
                .andExpect(jsonPath("$.lancamentos[2].situacao").value("NOVO"))
                // O histórico da outra pessoa (Alimentação fora) não conta: vem a da palavra-chave.
                .andExpect(jsonPath("$.lancamentos[2].categoriaSugerida.nome").value("Mercado"));
    }

    @Test
    void csvNaoReconhecidoPedeAsColunasComAsPrimeirasLinhas() throws Exception {
        previa(recurso("csv/outro-banco-1252.csv"))
                .andExpect(status().is(422))
                .andExpect(jsonPath("$.title").value("CSV não reconhecido"))
                .andExpect(jsonPath("$.primeirasLinhas[0][1]").value("Histórico"))
                .andExpect(jsonPath("$.primeirasLinhas", hasSize(4)));
    }

    @Test
    void csvComAsColunasIndicadas() throws Exception {
        previa(recurso("csv/outro-banco-1252.csv"), "0", "1", "2")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.origem").value("CSV"))
                .andExpect(jsonPath("$.lancamentos", hasSize(3)))
                .andExpect(jsonPath("$.lancamentos[0].idExterno").value(nullValue()));
    }

    @Test
    void colunasIncompletasRetornam400() throws Exception {
        mockMvc.perform(pedido(recurso("csv/outro-banco-1252.csv")).param("colunaData", "0"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("colunas"));
    }

    @Test
    void arquivoMaiorQueOLimiteRetorna413() throws Exception {
        byte[] grande = new byte[(int) ImportacaoService.TAMANHO_MAXIMO + 1];
        java.util.Arrays.fill(grande, (byte) 'a');

        previa(arquivo("grande.csv", grande))
                .andExpect(status().is(413))
                .andExpect(jsonPath("$.title").value("Arquivo grande demais"));
    }

    @Test
    void oTipoEConferidoPeloConteudoENaoPelaExtensao() throws Exception {
        byte[] pdf = "%PDF-1.4\n\u0000\u0001binário".getBytes(StandardCharsets.ISO_8859_1);

        previa(arquivo("extrato.ofx", pdf))
                .andExpect(status().isUnsupportedMediaType())
                .andExpect(jsonPath("$.title").value("Arquivo não aceito"));
    }

    @Test
    void arquivoVazioOuSemArquivoRetornam400() throws Exception {
        previa(arquivo("vazio.ofx", new byte[0]))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("O arquivo está vazio."));
        mockMvc.perform(multipart(URL))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Arquivo obrigatório"));
    }

    @Test
    void extratoComMaisDeMilLancamentosRetorna400() throws Exception {
        StringBuilder ofx = new StringBuilder("OFXHEADER:100\n\n<OFX><BANKTRANLIST>\n");
        for (int i = 0; i <= ImportacaoService.MAXIMO_DE_LANCAMENTOS; i++) {
            ofx.append("<STMTTRN><DTPOSTED>20261103<TRNAMT>-1.00<FITID>").append(i).append('\n');
        }
        ofx.append("</BANKTRANLIST></OFX>");

        previa(arquivo("grande.ofx", ofx.toString().getBytes(StandardCharsets.US_ASCII)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value(org.hamcrest.Matchers.startsWith(
                        "O extrato tem 1001 lançamentos, e o máximo por importação é 1000.")));
    }

    @Test
    void extratoComProblemaDizOLancamento() throws Exception {
        byte[] ofx = "OFXHEADER:100\n\n<OFX><STMTTRN><TRNAMT>-1.00\n</OFX>".getBytes(StandardCharsets.US_ASCII);

        previa(arquivo("ruim.ofx", ofx))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Extrato inválido"))
                .andExpect(jsonPath("$.detail").value("Lançamento 1: sem data."));
    }

    @Test
    void aDecimaPrimeiraPreviaNaHoraRetorna429ComRetryAfter() throws Exception {
        byte[] ofx = recurso(OFX_DA_CONTA);
        for (int i = 0; i < 10; i++) {
            previa(ofx).andExpect(status().isOk());
        }

        previa(ofx)
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"))
                .andExpect(jsonPath("$.title").value("Muitas importações"));
    }

    private ResultActions previa(byte[] ofx) throws Exception {
        return previa(arquivo("extrato.ofx", ofx));
    }

    private ResultActions previa(MockMultipartFile arquivo) throws Exception {
        return mockMvc.perform(multipart(URL).file(arquivo));
    }

    private ResultActions previa(byte[] arquivo, String data, String descricao, String valor) throws Exception {
        return previa(arquivo("extrato.csv", arquivo), data, descricao, valor);
    }

    private ResultActions previa(MockMultipartFile arquivo, String data, String descricao, String valor)
            throws Exception {
        return mockMvc.perform(multipart(URL).file(arquivo)
                .param("colunaData", data).param("colunaDescricao", descricao).param("colunaValor", valor));
    }

    /** Um CSV da fatura do Nubank inventado na hora: valor positivo é despesa. */
    private static byte[] csv(String... linhas) {
        return String.join("\n", linhas).getBytes(java.nio.charset.StandardCharsets.UTF_8);
    }

    private MockMultipartHttpServletRequestBuilder pedido(byte[] arquivo) {
        return multipart(URL).file(arquivo("extrato.csv", arquivo));
    }

    private static MockMultipartFile arquivo(String nome, byte[] conteudo) {
        // O tipo que o navegador diria é de propósito genérico: o servidor confere pelo conteúdo.
        return new MockMultipartFile("arquivo", nome, "application/octet-stream", conteudo);
    }

    private static byte[] recurso(String caminho) throws IOException {
        try (InputStream entrada = ImportacaoApiTests.class.getResourceAsStream("/importacao/" + caminho)) {
            org.assertj.core.api.Assertions.assertThat(entrada).as(caminho).isNotNull();
            return entrada.readAllBytes();
        }
    }

    private UUID categoria(String nome) {
        return jdbc.queryForObject("SELECT id FROM categoria WHERE sistema AND nome = ?", UUID.class, nome);
    }

    private UUID lancar(UUID categoriaId, String valor, String data, String descricao, String idExterno) {
        return lancarComo(UsuarioDeTeste.ID, categoriaId, valor, data, descricao, idExterno);
    }

    private UUID lancarComo(UUID dono, UUID categoriaId, String valor, String data, String descricao,
                            String idExterno) {
        return jdbc.queryForObject("""
                INSERT INTO transacao (usuario_id, categoria_id, valor, data, descricao, id_externo)
                VALUES (?, ?, CAST(? AS NUMERIC), CAST(? AS DATE), ?, ?)
                RETURNING id
                """, UUID.class, dono, categoriaId, valor, data, descricao, idExterno);
    }
}
