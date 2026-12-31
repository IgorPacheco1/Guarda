package io.github.igorpacheco1.guarda.importacao;

import com.jayway.jsonpath.JsonPath;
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
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.convention.TestBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Importar a fatura para um cartão (#410) de ponta a ponta, com PostgreSQL real. Os arquivos são inventados.
 *
 * <p>Hoje é 10/12/2026 (relógio parado). O cartão fecha dia 28 e vence dia 5: a fatura de dezembro tem as
 * compras de 28/10 a 27/11.
 */
@ComoUsuarioDeTeste
@Import({TestcontainersConfiguration.class, UsuarioDeTesteNoBanco.class})
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class ImportarFaturaApiTests {

    private static final String IMPORTACOES = "/api/v1/importacoes";
    private static final String DEZEMBRO = "2026-12";
    private static final String[] FATURA = {"date,title,amount",
            "2026-11-10,Ifood *Restaurante Exemplo,42.90",
            "2026-11-12,Mochila Exemplo - Parcela 2/10,60.00",
            "2026-11-15,Estorno de Loja Exemplo,-20.00",
            "2026-11-05,Pagamento recebido,-500.00"};
    private static final String[] CONTA = {"Data,Valor,Identificador,Descrição",
            "05/12/2026,-82.90,id-inventado-1,Pagamento de fatura",
            "06/12/2026,-12.50,id-inventado-2,Compra no débito - Padaria Exemplo"};

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbc;

    @TestBean
    private Clock clock;

    private UUID mercado;
    private UUID lazer;

    static Clock clock() {
        return Clock.fixed(Instant.parse("2026-12-10T12:00:00Z"), ZoneOffset.UTC);
    }

    @BeforeEach
    void buscarCategorias() {
        mercado = categoria("Mercado");
        lazer = categoria("Lazer");
    }

    @Test
    void aPreviaLeAsParcelasEDesmarcaOPagamento() throws Exception {
        UUID cartao = cartao(UsuarioDeTeste.ID);

        previa(FATURA, cartao, DEZEMBRO).andExpect(status().isOk())
                .andExpect(jsonPath("$.deCartao").value(true))
                .andExpect(jsonPath("$.lancamentos[*].situacao",
                        contains("NOVO", "NOVO", "NOVO", "PAGAMENTO_DA_FATURA")))
                .andExpect(jsonPath("$.lancamentos[*].parcela", contains(1, 2, 1, 1)))
                .andExpect(jsonPath("$.lancamentos[*].totalDeParcelas", contains(1, 10, 1, 1)))
                .andExpect(jsonPath("$.lancamentos[1].descricao").value("Mochila Exemplo"))
                .andExpect(jsonPath("$.lancamentos[2].tipo").value("RECEITA"));
    }

    @Test
    void confirmarPoeTudoNaFaturaSemCriarAsOutrasParcelas() throws Exception {
        UUID cartao = cartao(UsuarioDeTeste.ID);

        confirmar(cartao, DEZEMBRO, marcados(previa(FATURA, cartao, DEZEMBRO)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.salvos").value(3))
                .andExpect(jsonPath("$.levadosParaOCartao").value(0))
                .andExpect(jsonPath("$.despesas").value(102.90));

        fatura(cartao, DEZEMBRO)
                .andExpect(jsonPath("$.total").value(82.90))
                .andExpect(jsonPath("$.compras[1].parcela").value(2))
                .andExpect(jsonPath("$.compras[1].totalDeParcelas").value(10));
        fatura(cartao, "2027-01").andExpect(jsonPath("$.total").value(0.0));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM transacao", Integer.class)).isEqualTo(3);

        // Importar a mesma fatura de novo: tudo já está lá.
        previa(FATURA, cartao, DEZEMBRO).andExpect(jsonPath("$.lancamentos[*].situacao",
                contains("TALVEZ_JA_LANCADO", "TALVEZ_JA_LANCADO", "TALVEZ_JA_LANCADO", "PAGAMENTO_DA_FATURA")));
    }

    /** O critério de aceite da #410. */
    @Test
    void importarAContaEAFaturaDoMesmoMesNaoContaNadaDuasVezes() throws Exception {
        UUID cartao = cartao(UsuarioDeTeste.ID);

        confirmar(cartao, DEZEMBRO, marcados(previa(FATURA, cartao, DEZEMBRO))).andExpect(status().isCreated());
        fatura(cartao, DEZEMBRO); // manda ao banco o que está na memória, antes da consulta em SQL da prévia
        ResultActions conta = previa(CONTA, null, null)
                .andExpect(jsonPath("$.lancamentos[*].situacao", contains("PAGAMENTO_DA_FATURA", "NOVO")));
        confirmar(null, null, marcados(conta)).andExpect(status().isCreated());

        // As compras (42,90 + 60,00) e a padaria (12,50). O pagamento de R$ 82,90 não entrou.
        mockMvc.perform(get("/api/v1/saldo").param("de", "2026-11-01").param("ate", "2026-12-31"))
                .andExpect(jsonPath("$.despesas").value(115.40))
                .andExpect(jsonPath("$.receitas").value(20.00));
    }

    @Test
    void semCartaoCadastradoOPagamentoDaFaturaContinuaSendoUmGasto() throws Exception {
        previa(CONTA, null, null).andExpect(jsonPath("$.lancamentos[0].situacao").value("NOVO"))
                .andExpect(jsonPath("$.lancamentos[0].parcela").value(nullValue()));
    }

    @Test
    void oQueJaFoiImportadoAntesVaiParaOCartaoSemDuplicar() throws Exception {
        UUID cartao = cartao(UsuarioDeTeste.ID);
        UUID ifood = lancar("42.90", "2026-11-10", "Ifood *Restaurante Exemplo", lazer);
        UUID mochila = lancar("60.00", "2026-11-12", "Mochila Exemplo - Parcela 2/10", mercado);

        ResultActions previa = previa(FATURA, cartao, DEZEMBRO)
                .andExpect(jsonPath("$.lancamentos[*].situacao",
                        contains("FORA_DO_CARTAO", "FORA_DO_CARTAO", "NOVO", "PAGAMENTO_DA_FATURA")))
                .andExpect(jsonPath("$.lancamentos[0].parecido.id").value(ifood.toString()))
                // A categoria que a pessoa já tinha escolhido continua.
                .andExpect(jsonPath("$.lancamentos[0].categoriaSugerida.nome").value("Lazer"));
        List<String> itens = marcados(previa);
        confirmar(cartao, DEZEMBRO, itens).andExpect(status().isCreated())
                .andExpect(jsonPath("$.salvos").value(1))
                .andExpect(jsonPath("$.levadosParaOCartao").value(2))
                .andExpect(jsonPath("$.despesas").value(0.0));

        fatura(cartao, DEZEMBRO).andExpect(jsonPath("$.total").value(82.90))
                .andExpect(jsonPath("$.compras[1].lancamentoId").value(mochila.toString()))
                .andExpect(jsonPath("$.compras[1].parcela").value(2));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM transacao", Integer.class)).isEqualTo(3);
        // Mandar os mesmos de novo não dá erro: eles já estão no cartão.
        confirmar(cartao, DEZEMBRO, itens.subList(0, 2)).andExpect(status().isCreated())
                .andExpect(jsonPath("$.levadosParaOCartao").value(0))
                .andExpect(jsonPath("$.ignorados").value(2));
    }

    @Test
    void aCompraAnotadaAMaoNoCartaoEReconhecidaComDiasDeDiferenca() throws Exception {
        UUID cartao = cartao(UsuarioDeTeste.ID);
        noCartao(lancar("42.90", "2026-11-08", "Jantar", lazer), cartao, 1, 1, "2026-12-01");
        noCartao(lancar("60.01", "2026-11-02", "Mochila", mercado), cartao, 2, 10, "2026-12-01");

        previa(FATURA, cartao, DEZEMBRO)
                .andExpect(jsonPath("$.lancamentos[0].situacao").value("TALVEZ_JA_LANCADO"))
                .andExpect(jsonPath("$.lancamentos[0].parecido.descricao").value("Jantar"))
                .andExpect(jsonPath("$.lancamentos[1].situacao").value("TALVEZ_JA_LANCADO"))
                .andExpect(jsonPath("$.lancamentos[1].parecido.descricao").value("Mochila"));
    }

    @Test
    void oExtratoDaContaNaoEntraComoFatura() throws Exception {
        previa(CONTA, cartao(UsuarioDeTeste.ID), DEZEMBRO).andExpect(status().isBadRequest());
    }

    @Test
    void oQueNaoFazSentidoERecusadoESemSalvarNada() throws Exception {
        UUID cartao = cartao(UsuarioDeTeste.ID);
        UUID solto = lancar("42.90", "2026-11-10", "Ifood", lazer);

        previa(FATURA, cartao, null).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("fatura"));
        previa(FATURA, null, DEZEMBRO).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("cartaoId"));
        confirmar(cartao, "2026-13", List.of(item(mercado, "")))
                .andExpect(jsonPath("$.erros[0].campo").value("fatura"));
        confirmar(null, null, List.of(item(mercado, ", \"parcela\": 1, \"totalDeParcelas\": 2")))
                .andExpect(jsonPath("$.erros[0].campo").value("cartaoId"));
        confirmar(cartao, DEZEMBRO, List.of(item(mercado, ", \"parcela\": 3, \"totalDeParcelas\": 2")))
                .andExpect(jsonPath("$.erros[0].campo").value("lancamentos[0].parcela"));
        confirmar(cartao, DEZEMBRO, List.of(item(categoria("Salário"), ", \"parcela\": 1, \"totalDeParcelas\": 2")))
                .andExpect(jsonPath("$.erros[0].campo").value("lancamentos[0].totalDeParcelas"));
        confirmar(cartao, DEZEMBRO, List.of(item(categoria("Salário"), ", \"lancamentoId\": \"" + solto + "\"")))
                .andExpect(jsonPath("$.erros[0].campo").value("lancamentos[0].categoriaId"));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM transacao", Integer.class)).isEqualTo(1);
    }

    @Test
    void nemOCartaoNemOLancamentoDeOutraPessoa() throws Exception {
        UUID outra = UUID.randomUUID();
        jdbc.update("INSERT INTO usuario (id, email, senha_hash) VALUES (?, 'outra@email.com', '!sem-login')", outra);
        PessoaNoBanco.definir(jdbc, outra);
        UUID cartaoDaOutra = cartao(outra);
        UUID lancamentoDaOutra = jdbc.queryForObject("""
                INSERT INTO transacao (usuario_id, categoria_id, valor, data) VALUES (?, ?, 42.90, DATE '2026-11-10')
                RETURNING id
                """, UUID.class, outra, mercado);
        PessoaNoBanco.definir(jdbc, UsuarioDeTeste.ID);

        previa(FATURA, cartaoDaOutra, DEZEMBRO).andExpect(status().isNotFound());
        confirmar(cartaoDaOutra, DEZEMBRO, List.of(item(mercado, ""))).andExpect(status().isNotFound());
        confirmar(cartao(UsuarioDeTeste.ID), DEZEMBRO,
                List.of(item(mercado, ", \"lancamentoId\": \"" + lancamentoDaOutra + "\"")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("lancamentos[0].lancamentoId"));
    }

    // ---------------------------------------------------------------- apoio

    private ResultActions previa(String[] linhas, UUID cartao, String fatura) throws Exception {
        var pedido = multipart(IMPORTACOES + "/previa").file(new MockMultipartFile("arquivo", "extrato.csv", "text/csv",
                String.join("\n", linhas).getBytes(StandardCharsets.UTF_8)));
        if (cartao != null) {
            pedido.param("cartaoId", cartao.toString());
        }
        if (fatura != null) {
            pedido.param("fatura", fatura);
        }
        return mockMvc.perform(pedido);
    }

    /** O que o app manda: as linhas novas e as que vão para o cartão, como a prévia devolveu. */
    private static List<String> marcados(ResultActions previa) throws Exception {
        String json = previa.andExpect(status().isOk()).andReturn().getResponse()
                .getContentAsString(StandardCharsets.UTF_8);
        List<Map<String, Object>> linhas = JsonPath.read(json, "$.lancamentos");
        return linhas.stream()
                .filter(l -> List.of("NOVO", "FORA_DO_CARTAO").contains((String) l.get("situacao")))
                .map(l -> {
                    boolean leva = l.get("situacao").equals("FORA_DO_CARTAO");
                    String id = leva ? "\"" + ((Map<?, ?>) l.get("parecido")).get("id") + "\"" : "null";
                    return """
                            {"valor": %s, "data": "%s", "descricao": "%s", "categoriaId": "%s", "parcela": %s,
                             "totalDeParcelas": %s, "lancamentoId": %s}
                            """.formatted(l.get("valor"), l.get("data"), l.get("descricao"),
                            ((Map<?, ?>) l.get("categoriaSugerida")).get("id"), l.get("parcela"),
                            l.get("totalDeParcelas"), id);
                }).toList();
    }

    private static String item(UUID categoria, String resto) {
        return "{\"valor\": 10.00, \"data\": \"2026-11-10\", \"categoriaId\": \"" + categoria + "\"" + resto + "}";
    }

    private ResultActions confirmar(UUID cartao, String fatura, List<String> itens) throws Exception {
        return mockMvc.perform(post(IMPORTACOES).contentType(MediaType.APPLICATION_JSON).content("""
                {"cartaoId": %s, "fatura": %s, "lancamentos": [%s]}
                """.formatted(cartao == null ? "null" : "\"" + cartao + "\"",
                fatura == null ? "null" : "\"" + fatura + "\"", String.join(",", itens))));
    }

    private ResultActions fatura(UUID cartao, String mes) throws Exception {
        return mockMvc.perform(get("/api/v1/cartoes/" + cartao + "/faturas/" + mes)).andExpect(status().isOk());
    }

    private UUID categoria(String nome) {
        return jdbc.queryForObject("SELECT id FROM categoria WHERE sistema AND nome = ?", UUID.class, nome);
    }

    private UUID cartao(UUID dona) {
        return jdbc.queryForObject("""
                INSERT INTO cartao (usuario_id, apelido, cor, dia_fechamento, dia_vencimento)
                VALUES (?, 'Roxinho', 'roxo', 28, 5) RETURNING id
                """, UUID.class, dona);
    }

    private UUID lancar(String valor, String data, String descricao, UUID categoria) {
        return jdbc.queryForObject("""
                INSERT INTO transacao (usuario_id, categoria_id, valor, data, descricao)
                VALUES (?, ?, CAST(? AS NUMERIC), ?, ?) RETURNING id
                """, UUID.class, UsuarioDeTeste.ID, categoria, valor, LocalDate.parse(data), descricao);
    }

    private void noCartao(UUID lancamento, UUID cartao, int parcela, int total, String mes) {
        jdbc.update("""
                INSERT INTO cartao_lancamento (usuario_id, transacao_id, cartao_id, compra_id, parcela, total_parcelas,
                                               mes_da_fatura)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """, UsuarioDeTeste.ID, lancamento, cartao, lancamento, parcela, total, LocalDate.parse(mes));
    }
}
