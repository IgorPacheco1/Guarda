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
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Testa o {@code POST /api/v1/importacoes} (#276, ADR-0038) com PostgreSQL real: salva os
 * lançamentos revisados numa transação só, ignora os já importados e confere cada item.
 */
@ComoUsuarioDeTeste
@Import({TestcontainersConfiguration.class, UsuarioDeTesteNoBanco.class})
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class ConfirmarImportacaoApiTests {

    private static final String URL = "/api/v1/importacoes";
    private static final String HASH_A = "a".repeat(64);
    private static final String HASH_B = "b".repeat(64);
    private static final LocalDate ONTEM = LocalDate.now().minusDays(1);

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbc;

    private UUID mercado;
    private UUID salario;

    @BeforeEach
    void buscarCategorias() {
        mercado = jdbc.queryForObject("SELECT id FROM categoria WHERE sistema AND nome = 'Mercado'", UUID.class);
        salario = jdbc.queryForObject("SELECT id FROM categoria WHERE sistema AND nome = 'Salário'", UUID.class);
    }

    @Test
    void salvaOsLancamentosEDevolveOResumo() throws Exception {
        confirmar(lancamento("187.35", ONTEM, "  MERCADO SÃO JOÃO  ", mercado, HASH_A),
                lancamento("4500.00", ONTEM, null, salario, null),
                lancamento("12.50", ONTEM, " ", mercado, null))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.salvos").value(3))
                .andExpect(jsonPath("$.ignorados").value(0))
                .andExpect(jsonPath("$.receitas").value(4500.00))
                .andExpect(jsonPath("$.despesas").value(199.85));

        assertThat(jdbc.queryForObject("SELECT count(*) FROM transacao", Integer.class)).isEqualTo(3);
        assertThat(jdbc.queryForObject("SELECT descricao FROM transacao WHERE id_externo = ?", String.class, HASH_A))
                .isEqualTo("MERCADO SÃO JOÃO");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM transacao WHERE descricao IS NULL", Integer.class))
                .isEqualTo(2);
    }

    @Test
    void oQueJaFoiImportadoEIgnoradoSemErro() throws Exception {
        jdbc.update("""
                INSERT INTO transacao (usuario_id, categoria_id, valor, data, id_externo)
                VALUES (?, ?, 187.35, ?, ?)
                """, UsuarioDeTeste.ID, mercado, ONTEM, HASH_A);

        confirmar(lancamento("187.35", ONTEM, "Feira", mercado, HASH_A),
                lancamento("10.00", ONTEM, "Café", mercado, HASH_B),
                lancamento("10.00", ONTEM, "Café de novo", mercado, HASH_B))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.salvos").value(1))
                .andExpect(jsonPath("$.ignorados").value(2))
                .andExpect(jsonPath("$.despesas").value(10.00));

        assertThat(jdbc.queryForObject("SELECT count(*) FROM transacao", Integer.class)).isEqualTo(2);
    }

    @Test
    void umLancamentoInvalidoNaoSalvaNenhumEDizQual() throws Exception {
        confirmar(lancamento("10.00", ONTEM, "ok", mercado, null),
                lancamento("0", ONTEM, "zero", mercado, null))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("lancamentos[1].valor"));

        assertThat(jdbc.queryForObject("SELECT count(*) FROM transacao", Integer.class)).isZero();
    }

    @Test
    void categoriaDeOutraPessoaEhRecusada() throws Exception {
        UUID outra = UUID.randomUUID();
        jdbc.update("INSERT INTO usuario (id, email, senha_hash) VALUES (?, 'outra@email.com', '!sem-login')", outra);
        PessoaNoBanco.definir(jdbc, outra); // com o RLS, só a própria dona grava (a requisição volta ao usuário de teste)
        UUID daOutra = jdbc.queryForObject(
                "INSERT INTO categoria (nome, tipo, usuario_id) VALUES ('Segredo', 'DESPESA', ?) RETURNING id",
                UUID.class, outra);

        confirmar(lancamento("10.00", ONTEM, "ok", mercado, null),
                lancamento("10.00", ONTEM, "da outra", daOutra, null))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("lancamentos[1].categoriaId"))
                .andExpect(jsonPath("$.erros[0].mensagem").value("Categoria não encontrada."));

        PessoaNoBanco.definir(jdbc, UsuarioDeTeste.ID);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM transacao", Integer.class)).isZero();
    }

    @Test
    void aceitaExtratosDeAte5AnosAtras() throws Exception {
        confirmar(lancamento("10.00", LocalDate.now().minusYears(4), "antigo", mercado, null))
                .andExpect(status().isCreated());
        confirmar(lancamento("10.00", LocalDate.now().minusYears(6), "antigo demais", mercado, null))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("lancamentos[0].data"));
    }

    @Test
    void listaVaziaOuGrandeDemaisERecusada() throws Exception {
        confirmar()
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("lancamentos"));

        String[] muitos = new String[1001];
        java.util.Arrays.fill(muitos, lancamento("1.00", ONTEM, null, mercado, null));
        confirmar(muitos)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("lancamentos"));
    }

    @Test
    void idExternoQueNaoVeioDaPreviaERecusado() throws Exception {
        confirmar(lancamento("10.00", ONTEM, "x", mercado, "conta-12345-fitid"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("lancamentos[0].idExterno"));
    }

    private ResultActions confirmar(String... lancamentos) throws Exception {
        return mockMvc.perform(post(URL)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"lancamentos\":[" + String.join(",", lancamentos) + "]}"));
    }

    private static String lancamento(String valor, LocalDate data, String descricao, UUID categoria,
                                     String idExterno) {
        List<String> campos = new ArrayList<>();
        campos.add("\"valor\":" + valor);
        campos.add("\"data\":\"" + data + "\"");
        if (descricao != null) {
            campos.add("\"descricao\":\"" + descricao + "\"");
        }
        campos.add("\"categoriaId\":\"" + categoria + "\"");
        if (idExterno != null) {
            campos.add("\"idExterno\":\"" + idExterno + "\"");
        }
        return "{" + String.join(",", campos) + "}";
    }
}
