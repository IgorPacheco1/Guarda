package io.github.igorpacheco1.guarda.offline;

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
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.UUID;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Testa o {@code GET /api/v1/eu/copia-offline} (#333, ADR-0041) com PostgreSQL real.
 *
 * <p>O relógio fica parado em 10/12/2026 às 15:00 UTC: a cópia cobre os lançamentos de 01/01/2026
 * a 31/12/2026 e os vencimentos até 31/03/2027.
 */
@ComoUsuarioDeTeste
@Import({TestcontainersConfiguration.class, UsuarioDeTesteNoBanco.class})
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class CopiaOfflineApiTests {

    private static final String URL = "/api/v1/eu/copia-offline";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbc;

    @TestBean
    private Clock clock;

    private UUID mercado;

    static Clock clock() {
        return Clock.fixed(Instant.parse("2026-12-10T15:00:00Z"), ZoneOffset.UTC);
    }

    @BeforeEach
    void buscarCategoria() {
        mercado = jdbc.queryForObject("SELECT id FROM categoria WHERE sistema AND nome = 'Mercado'", UUID.class);
    }

    @Test
    void informaQuandoFoiGeradaEOPeriodoCoberto() throws Exception {
        copia()
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, containsString("no-store")))
                .andExpect(jsonPath("$.geradaEm", startsWith("2026-12-10T15:00:00")))
                .andExpect(jsonPath("$.de").value("2026-01-01"))
                .andExpect(jsonPath("$.ate").value("2026-12-31"))
                .andExpect(jsonPath("$.vencimentosAte").value("2027-03-31"));
    }

    @Test
    void trazSoOsLancamentosDoPeriodoEmOrdemDeData() throws Exception {
        lancar("2025-12-31", "fora, antes");
        lancar("2026-12-20", "mais à frente no mês");
        lancar("2026-01-01", "primeiro dia");
        lancar("2027-01-02", "fora, depois");

        copia()
                .andExpect(jsonPath("$.transacoes.length()").value(2))
                .andExpect(jsonPath("$.transacoes[0].data").value("2026-01-01"))
                .andExpect(jsonPath("$.transacoes[0].descricao").value("primeiro dia"))
                .andExpect(jsonPath("$.transacoes[0].categoria.nome").value("Mercado"))
                .andExpect(jsonPath("$.transacoes[1].data").value("2026-12-20"));
    }

    @Test
    void trazAsCategoriasQueAPessoaEnxerga() throws Exception {
        jdbc.update("INSERT INTO categoria (nome, tipo, usuario_id, icone, cor) VALUES ('Pets', 'DESPESA', ?, 'paw-print', 'roxo')",
                UsuarioDeTeste.ID);

        copia()
                .andExpect(jsonPath("$.categorias[*].nome", hasItem("Mercado")))
                .andExpect(jsonPath("$.categorias[*].nome", hasItem("Pets")));
    }

    @Test
    void trazAsContasEOsVencimentosAteTresMesesAFrente() throws Exception {
        jdbc.update("""
                INSERT INTO conta (usuario_id, categoria_id, descricao, valor, primeiro_vencimento, repeticao)
                VALUES (?, ?, 'Internet', 99.90, DATE '2026-11-05', 'MENSAL')
                """, UsuarioDeTeste.ID, mercado);

        copia()
                .andExpect(jsonPath("$.contas.length()").value(1))
                .andExpect(jsonPath("$.contas[0].descricao").value("Internet"))
                // 05/11 e 05/12 atrasadas; 05/01, 05/02 e 05/03 em aberto; 05/04 já fica de fora.
                .andExpect(jsonPath("$.vencimentos.length()").value(5))
                .andExpect(jsonPath("$.vencimentos[0].vencimento").value("2026-11-05"))
                .andExpect(jsonPath("$.vencimentos[0].situacao").value("ATRASADA"))
                .andExpect(jsonPath("$.vencimentos[4].vencimento").value("2027-03-05"))
                .andExpect(jsonPath("$.vencimentos[4].situacao").value("EM_ABERTO"));
    }

    @Test
    void trazOsCartoesEAsFaturasComComprasAteTresMesesAFrente() throws Exception {
        UUID cartao = cartao(UsuarioDeTeste.ID, "Roxinho");
        cartao(UsuarioDeTeste.ID, "Sem compras");
        // Uma compra em 6x: as faturas de dezembro a maio. A cópia vai até a de março.
        for (int parcela = 1; parcela <= 6; parcela++) {
            noCartao(UsuarioDeTeste.ID, cartao, "2026-12-01", parcela);
        }
        jdbc.update("""
                INSERT INTO cartao_fatura_paga (usuario_id, cartao_id, mes_da_fatura, paga_em, total)
                VALUES (?, ?, DATE '2026-12-01', DATE '2026-12-04', 10.00)
                """, UsuarioDeTeste.ID, cartao);

        copia()
                .andExpect(jsonPath("$.cartoes[*].apelido", contains("Roxinho", "Sem compras")))
                .andExpect(jsonPath("$.faturas[*].mes", contains("2026-12", "2027-01", "2027-02", "2027-03")))
                .andExpect(jsonPath("$.faturas[*].situacao", contains("PAGA", "ABERTA", "FUTURA", "FUTURA")))
                .andExpect(jsonPath("$.faturas[0].cartaoId").value(cartao.toString()))
                .andExpect(jsonPath("$.faturas[0].pagaEm").value("2026-12-04"))
                .andExpect(jsonPath("$.faturas[3].compras[0].parcela").value(4))
                .andExpect(jsonPath("$.faturas[3].total").value(10.00));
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
                VALUES (?, ?, 99.00, DATE '2026-06-01', 'gasto da outra pessoa')
                """, outra, mercado);
        jdbc.update("""
                INSERT INTO conta (usuario_id, categoria_id, descricao, valor, primeiro_vencimento, repeticao)
                VALUES (?, ?, 'Da outra', 50.00, DATE '2026-12-15', 'MENSAL')
                """, outra, mercado);
        noCartao(outra, cartao(outra, "Da outra"), "2026-12-01", 1);

        copia()
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cartoes.length()").value(0))
                .andExpect(jsonPath("$.faturas.length()").value(0))
                .andExpect(jsonPath("$.transacoes.length()").value(0))
                .andExpect(jsonPath("$.categorias[*].nome", not(hasItem("Segredo"))))
                .andExpect(jsonPath("$.contas.length()").value(0))
                .andExpect(jsonPath("$.vencimentos.length()").value(0));
    }

    @Test
    void aTrigesimaPrimeiraCopiaNaHoraRetorna429ComRetryAfter() throws Exception {
        for (int i = 0; i < 30; i++) {
            copia().andExpect(status().isOk());
        }

        copia()
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists(HttpHeaders.RETRY_AFTER))
                .andExpect(jsonPath("$.title").value("Muitas atualizações"));
    }

    private ResultActions copia() throws Exception {
        return mockMvc.perform(get(URL));
    }

    private UUID cartao(UUID dona, String apelido) {
        return jdbc.queryForObject("""
                INSERT INTO cartao (usuario_id, apelido, cor, dia_fechamento, dia_vencimento)
                VALUES (?, ?, 'roxo', 28, 5) RETURNING id
                """, UUID.class, dona, apelido);
    }

    /** Uma parcela de 6, na fatura {@code parcela - 1} meses depois da primeira. */
    private void noCartao(UUID dona, UUID cartao, String primeiraFatura, int parcela) {
        UUID lancamento = jdbc.queryForObject("""
                INSERT INTO transacao (usuario_id, categoria_id, valor, data) VALUES (?, ?, 10.00, DATE '2026-11-20')
                RETURNING id
                """, UUID.class, dona, mercado);
        jdbc.update("""
                INSERT INTO cartao_lancamento (usuario_id, transacao_id, cartao_id, compra_id, parcela, total_parcelas,
                                               mes_da_fatura)
                VALUES (?, ?, ?, ?, ?, 6, ?)
                """, dona, lancamento, cartao, lancamento, parcela,
                LocalDate.parse(primeiraFatura).plusMonths(parcela - 1L));
    }

    private void lancar(String data, String descricao) {
        jdbc.update("""
                INSERT INTO transacao (usuario_id, categoria_id, valor, data, descricao)
                VALUES (?, ?, 10.00, CAST(? AS DATE), ?)
                """, UsuarioDeTeste.ID, mercado, data, descricao);
    }
}
