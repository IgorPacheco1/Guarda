package io.github.igorpacheco1.guarda.cartao;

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
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.convention.TestBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * A conferência das somas da v1.1.0 (#413): uma vida financeira inteira de uma vez, só pela API. Compra à vista,
 * parcelada e estorno, fatura importada e paga, e o extrato da conta com o pagamento dela. Nada pode contar
 * duas vezes, e todas as telas têm que dar o mesmo número. Os valores são inventados.
 *
 * <p>Hoje é 10/12/2026 (relógio parado). O cartão fecha dia 28 e vence dia 5.
 *
 * <pre>
 * Mês       Receitas            Despesas
 * novembro  20 (estorno)        42,90 + 60,00 = 102,90
 * dezembro  5.000 + 20          100,00 + 33,34 + 12,50 = 145,84
 * janeiro                       33,33
 * fevereiro                     33,33
 * </pre>
 */
@ComoUsuarioDeTeste
@Import({TestcontainersConfiguration.class, UsuarioDeTesteNoBanco.class})
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class CenarioDoCartaoApiTests {

    private static final String CARTOES = "/api/v1/cartoes";
    private static final String[] FATURA_DE_DEZEMBRO = {"date,title,amount",
            "2026-11-10,Restaurante Exemplo,42.90",
            "2026-11-12,Mochila Exemplo - Parcela 2/10,60.00",
            "2026-11-15,Estorno de Loja Exemplo,-20.00",
            "2026-11-05,Pagamento recebido,-500.00"};
    private static final String[] EXTRATO_DA_CONTA = {"Data,Valor,Identificador,Descrição",
            "05/12/2026,-82.90,id-inventado-1,Pagamento de fatura",
            "06/12/2026,-12.50,id-inventado-2,Compra no débito - Padaria Exemplo"};

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbc;

    @TestBean
    private Clock clock;

    static Clock clock() {
        return Clock.fixed(Instant.parse("2026-12-10T12:00:00Z"), ZoneOffset.UTC);
    }

    @Test
    void todasAsContasBatem() throws Exception {
        UUID mercado = categoria("Mercado");
        UUID salario = categoria("Salário");
        String cartao = JsonPath.read(corpo(enviar(CARTOES, """
                {"apelido": "Roxinho", "cor": "roxo", "diaFechamento": 28, "diaVencimento": 5,
                 "limite": 3000.00, "nasProximasContas": true}
                """)), "$.id");

        // Na conta: o salário. No cartão: à vista, em 3x e um estorno.
        enviar("/api/v1/transacoes", """
                {"valor": 5000.00, "data": "2026-12-05", "categoriaId": "%s"}
                """.formatted(salario));
        comprar(cartao, "100.00", "2026-12-01", mercado, 1);
        comprar(cartao, "100.00", "2026-12-02", mercado, 3);
        comprar(cartao, "20.00", "2026-12-03", salario, 1);

        // A fatura de dezembro é importada e paga; depois, o extrato da conta, com o pagamento dela.
        importar(FATURA_DE_DEZEMBRO, cartao, "2026-12");
        mockMvc.perform(put(CARTOES + "/" + cartao + "/faturas/2026-12/pagamento")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"pagaEm\": \"2026-12-05\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalPago").value(82.90));
        importar(EXTRATO_DA_CONTA, null, null);

        // Mês a mês (Visão geral) e o período inteiro.
        mockMvc.perform(get("/api/v1/resumo/mensal").param("de", "2026-11-01").param("ate", "2027-02-28"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.meses[*].receitas", contains(20.0, 5020.0, 0.0, 0.0)))
                .andExpect(jsonPath("$.meses[*].despesas", contains(102.90, 145.84, 33.33, 33.33)))
                .andExpect(jsonPath("$.receitas").value(5040.00))
                .andExpect(jsonPath("$.despesas").value(315.40))
                .andExpect(jsonPath("$.saldo").value(4724.60));
        // O saldo do Mês diz o mesmo que a Visão geral.
        mockMvc.perform(get("/api/v1/saldo").param("de", "2026-12-01").param("ate", "2026-12-31"))
                .andExpect(jsonPath("$.receitas").value(5020.00))
                .andExpect(jsonPath("$.despesas").value(145.84));

        // As faturas somam 262,90: as compras do cartão (302,90) menos os dois estornos (40,00).
        fatura(cartao, "2026-12").andExpect(jsonPath("$.total").value(82.90))
                .andExpect(jsonPath("$.situacao").value("PAGA"))
                .andExpect(jsonPath("$.mudouDepoisDePaga").value(false));
        fatura(cartao, "2027-01").andExpect(jsonPath("$.total").value(113.34));
        fatura(cartao, "2027-02").andExpect(jsonPath("$.total").value(33.33));
        fatura(cartao, "2027-03").andExpect(jsonPath("$.total").value(33.33));
        // Do limite, sai a fatura que já foi paga.
        mockMvc.perform(get(CARTOES + "/" + cartao)).andExpect(jsonPath("$.limiteUsado").value(180.00));

        // E a exportação leva tudo: 10 lançamentos, o cartão e a fatura paga.
        Map<String, List<String>> arquivos = exportar();
        assertThat(arquivos.get("transacoes.csv")).hasSize(1 + 10);
        assertThat(arquivos.get("transacoes.csv")).filteredOn(linha -> linha.contains(";Roxinho;")).hasSize(8);
        assertThat(arquivos.get("cartoes.csv")).hasSize(1 + 1);
        assertThat(arquivos.get("faturas_pagas.csv")).last().isEqualTo("Roxinho;12/2026;05/12/2026;82,90");
    }

    // ---------------------------------------------------------------- apoio

    private void comprar(String cartao, String valor, String data, UUID categoria, int parcelas) throws Exception {
        enviar(CARTOES + "/" + cartao + "/compras", """
                {"valor": %s, "data": "%s", "categoriaId": "%s", "parcelas": %d}
                """.formatted(valor, data, categoria, parcelas));
    }

    /** Prévia e confirmação, como o app: vão só as linhas que a prévia deixou marcadas. */
    private void importar(String[] linhas, String cartao, String fatura) throws Exception {
        var pedido = multipart("/api/v1/importacoes/previa").file(new MockMultipartFile("arquivo", "extrato.csv",
                "text/csv", String.join("\n", linhas).getBytes(StandardCharsets.UTF_8)));
        if (cartao != null) {
            pedido.param("cartaoId", cartao).param("fatura", fatura);
        }
        List<Map<String, Object>> previa = JsonPath.read(
                corpo(mockMvc.perform(pedido).andExpect(status().isOk())), "$.lancamentos");
        String itens = previa.stream().filter(linha -> linha.get("situacao").equals("NOVO")).map(linha -> """
                {"valor": %s, "data": "%s", "descricao": "%s", "categoriaId": "%s", "parcela": %s, "totalDeParcelas": %s}
                """.formatted(linha.get("valor"), linha.get("data"), linha.get("descricao"),
                ((Map<?, ?>) linha.get("categoriaSugerida")).get("id"), linha.get("parcela"),
                linha.get("totalDeParcelas"))).collect(Collectors.joining(","));
        enviar("/api/v1/importacoes", """
                {"cartaoId": %s, "fatura": %s, "lancamentos": [%s]}
                """.formatted(entreAspas(cartao), entreAspas(fatura), itens));
    }

    private static String entreAspas(String texto) {
        return texto == null ? "null" : "\"" + texto + "\"";
    }

    private ResultActions enviar(String url, String json) throws Exception {
        return mockMvc.perform(post(url).contentType(MediaType.APPLICATION_JSON).content(json))
                .andExpect(status().isCreated());
    }

    private static String corpo(ResultActions resposta) throws Exception {
        return resposta.andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
    }

    private ResultActions fatura(String cartao, String mes) throws Exception {
        return mockMvc.perform(get(CARTOES + "/" + cartao + "/faturas/" + mes)).andExpect(status().isOk());
    }

    private UUID categoria(String nome) {
        return jdbc.queryForObject("SELECT id FROM categoria WHERE sistema AND nome = ?", UUID.class, nome);
    }

    /** As linhas de cada arquivo do zip. */
    private Map<String, List<String>> exportar() throws Exception {
        byte[] zip = mockMvc.perform(get("/api/v1/eu/exportacao")).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsByteArray();
        return abrir(zip);
    }

    private static Map<String, List<String>> abrir(byte[] bytes) throws IOException {
        Map<String, List<String>> arquivos = new LinkedHashMap<>();
        try (ZipInputStream zip = new ZipInputStream(new ByteArrayInputStream(bytes), StandardCharsets.UTF_8)) {
            ZipEntry entrada;
            while ((entrada = zip.getNextEntry()) != null) {
                arquivos.put(entrada.getName(), new String(zip.readAllBytes(), StandardCharsets.UTF_8).lines().toList());
            }
        }
        return arquivos;
    }
}
