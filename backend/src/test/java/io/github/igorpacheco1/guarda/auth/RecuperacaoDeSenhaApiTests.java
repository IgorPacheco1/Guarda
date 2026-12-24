package io.github.igorpacheco1.guarda.auth;

import com.jayway.jsonpath.JsonPath;
import io.github.igorpacheco1.guarda.LinkDoEmail;
import io.github.igorpacheco1.guarda.PessoaNoBanco;
import io.github.igorpacheco1.guarda.TestcontainersConfiguration;
import io.github.igorpacheco1.guarda.email.Email;
import io.github.igorpacheco1.guarda.email.EnviadorFalso;
import jakarta.servlet.http.Cookie;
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
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Testa o "esqueci a senha" de ponta a ponta (#365, ADR-0043), com PostgreSQL real: a pessoa só tem o
 * próprio e-mail (o {@link EnviadorFalso}) e volta a entrar com uma senha nova.
 */
@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class RecuperacaoDeSenhaApiTests {

    private static final String ANA = "ana@email.com";
    private static final String SENHA = "uma senha longa";
    private static final String NOVA_SENHA = "outra senha bem longa";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private EnviadorFalso caixa;

    @BeforeEach
    void esvaziarACaixa() {
        caixa.limpar();
    }

    @Test
    void quemEsqueceuASenhaVoltaAEntrarSoComOEmail() throws Exception {
        criarConta();

        pedir(" ANA@email.com ").andExpect(status().isNoContent()).andExpect(content().string(""));
        trocar(tokenDaSenha(), NOVA_SENHA).andExpect(status().isNoContent());

        entrar(SENHA).andExpect(status().isUnauthorized());
        entrar(NOVA_SENHA).andExpect(status().isOk());
    }

    @Test
    void trocarPeloLinkEncerraTodasAsSessoesENaoAbreOutra() throws Exception {
        criarConta();
        Cookie noCelular = entrar(SENHA).andReturn().getResponse().getCookie("SESSION");
        Cookie noComputador = entrar(SENHA).andReturn().getResponse().getCookie("SESSION");
        mockMvc.perform(get("/api/v1/eu").cookie(noCelular)).andExpect(status().isOk());
        pedir(ANA);

        trocar(tokenDaSenha(), NOVA_SENHA).andExpect(status().isNoContent());

        mockMvc.perform(get("/api/v1/eu").cookie(noCelular)).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/eu").cookie(noComputador)).andExpect(status().isUnauthorized());
    }

    @Test
    void depoisDaTrocaAPessoaRecebeUmAvisoSemASenha() throws Exception {
        criarConta();
        pedir(ANA);

        trocar(tokenDaSenha(), NOVA_SENHA).andExpect(status().isNoContent());

        Email aviso = caixa.enviadosPara(ANA).getLast();
        assertThat(aviso.assunto()).isEqualTo("Sua senha do Guardá foi trocada");
        assertThat(aviso.texto()).doesNotContain(NOVA_SENHA);
    }

    @Test
    void emailSemContaRecebeAMesmaRespostaENenhumEmail() throws Exception {
        pedir("ninguem@email.com").andExpect(status().isNoContent()).andExpect(content().string(""));

        assertThat(caixa.enviadosPara("ninguem@email.com")).isEmpty();
    }

    @Test
    void oLinkSoFuncionaUmaVezEOutroPedidoInvalidaOAnterior() throws Exception {
        criarConta();
        pedir(ANA);
        String primeiro = tokenDaSenha();
        pedir(ANA);
        String segundo = tokenDaSenha();

        trocar(primeiro, NOVA_SENHA).andExpect(status().isNotFound());
        trocar(segundo, NOVA_SENHA).andExpect(status().isNoContent());
        trocar(segundo, "mais uma senha longa").andExpect(status().isConflict());

        entrar(NOVA_SENHA).andExpect(status().isOk());
    }

    @Test
    void oLinkVencidoNaoTrocaASenha() throws Exception {
        criarConta();
        pedir(ANA);
        PessoaNoBanco.definir(jdbc, jdbc.queryForObject("SELECT id FROM usuario WHERE email = ?", UUID.class, ANA));
        jdbc.update("""
                UPDATE token_de_email SET criado_em = now() - interval '31 minutes', expira_em = now() - interval '1 minute'
                WHERE tipo = 'TROCAR_SENHA'
                """);

        trocar(tokenDaSenha(), NOVA_SENHA).andExpect(status().isGone());

        entrar(SENHA).andExpect(status().isOk());
    }

    @Test
    void senhaForaDaRegraNaoGastaOLink() throws Exception {
        criarConta();
        pedir(ANA);

        trocar(tokenDaSenha(), "curta").andExpect(status().isBadRequest());
        trocar(tokenDaSenha(), NOVA_SENHA).andExpect(status().isNoContent());
    }

    @Test
    void umLinkNaoServeNoLugarDoOutro() throws Exception {
        enviar("cadastro", "{\"email\": \"%s\", \"senha\": \"%s\", \"nome\": \"Ana\"}".formatted(ANA, SENHA));

        trocar(LinkDoEmail.tokenDeConfirmacao(caixa, ANA), NOVA_SENHA).andExpect(status().isNotFound());
    }

    @Test
    void trocarASenhaTambemConfirmaOEmailEOLinkDeConfirmacaoContaComoUsado() throws Exception {
        enviar("cadastro", "{\"email\": \"%s\", \"senha\": \"%s\", \"nome\": \"Ana\"}".formatted(ANA, SENHA));
        String confirmacao = LinkDoEmail.tokenDeConfirmacao(caixa, ANA);
        pedir(ANA);

        trocar(tokenDaSenha(), NOVA_SENHA).andExpect(status().isNoContent());

        entrar(NOVA_SENHA).andExpect(status().isOk());
        enviar("confirmar-email", "{\"token\": \"%s\"}".formatted(confirmacao)).andExpect(status().isConflict());
    }

    @Test
    void quemEstavaBloqueadoPorErrarASenhaEntraComANova() throws Exception {
        criarConta();
        for (int i = 0; i < 5; i++) {
            entrar("senha errada qualquer").andExpect(status().isUnauthorized());
        }
        entrar(SENHA).andExpect(status().isTooManyRequests());
        pedir(ANA);

        trocar(tokenDaSenha(), NOVA_SENHA).andExpect(status().isNoContent());

        entrar(NOVA_SENHA).andExpect(status().isOk());
    }

    @Test
    void depoisDeDezPedidosOIpRecebe429TenhaOEmailContaOuNao() throws Exception {
        for (int i = 0; i < 10; i++) {
            pedir("pessoa" + i + "@email.com").andExpect(status().isNoContent());
        }

        pedir("ninguem@email.com")
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"))
                .andExpect(jsonPath("$.title").value("Muitos pedidos"));
    }

    @Test
    void oAppPerguntaSemLoginSeHaVerificacaoDeRobos() throws Exception {
        mockMvc.perform(get("/api/v1/auth/verificacao"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.chaveDoSite").isEmpty());
    }

    // ------------------------------------------------------------------ auxiliares

    private void criarConta() throws Exception {
        enviar("cadastro", "{\"email\": \"%s\", \"senha\": \"%s\", \"nome\": \"Ana\"}".formatted(ANA, SENHA))
                .andExpect(status().isNoContent());
        enviar("confirmar-email", "{\"token\": \"%s\"}".formatted(LinkDoEmail.tokenDeConfirmacao(caixa, ANA)))
                .andExpect(status().isNoContent());
    }

    private ResultActions pedir(String email) throws Exception {
        return enviar("esqueci-a-senha", "{\"email\": \"%s\"}".formatted(email));
    }

    private String tokenDaSenha() {
        return LinkDoEmail.tokenDaSenha(caixa, ANA);
    }

    private ResultActions trocar(String token, String novaSenha) throws Exception {
        return enviar("nova-senha", "{\"token\": \"%s\", \"novaSenha\": \"%s\"}".formatted(token, novaSenha));
    }

    private ResultActions entrar(String senha) throws Exception {
        return enviar("entrar", "{\"email\": \"%s\", \"senha\": \"%s\"}".formatted(ANA, senha));
    }

    /** Como o app: busca o token CSRF numa sessão anônima nova e o manda no pedido. */
    private ResultActions enviar(String rota, String corpo) throws Exception {
        MvcResult csrf = mockMvc.perform(get("/api/v1/auth/csrf")).andExpect(status().isOk()).andReturn();
        String token = JsonPath.read(csrf.getResponse().getContentAsString(), "$.token");
        return mockMvc.perform(post("/api/v1/auth/" + rota)
                .cookie(csrf.getResponse().getCookie("SESSION"))
                .header("X-XSRF-TOKEN", token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(corpo));
    }
}
