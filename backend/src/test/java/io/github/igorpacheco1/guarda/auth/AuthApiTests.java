package io.github.igorpacheco1.guarda.auth;

import com.jayway.jsonpath.JsonPath;
import io.github.igorpacheco1.guarda.LinkDoEmail;
import io.github.igorpacheco1.guarda.PessoaNoBanco;
import io.github.igorpacheco1.guarda.TestcontainersConfiguration;
import io.github.igorpacheco1.guarda.email.EnviadorFalso;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.core.env.Environment;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Testa cadastro, confirmação de e-mail, entrar, sair e a sessão de ponta a ponta, com PostgreSQL real (Testcontainers).
 *
 * <p>Aqui o MockMvc é o "navegador": guarda o cookie de sessão e o token CSRF de cada etapa e os
 * devolve como o app faria. Não há usuário simulado: o login é o de verdade.
 *
 * <p>{@code @Transactional} desfaz o que cada teste gravou. O hash BCrypt com custo 12 leva uma
 * fração de segundo por cadastro: é o comportamento real, então os testes não o enfraquecem.
 */
@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class AuthApiTests {

    private static final String URL = "/api/v1/auth/cadastro";
    private static final String URL_CONFIRMAR = "/api/v1/auth/confirmar-email";
    private static final String URL_REENVIAR = "/api/v1/auth/reenviar-confirmacao";
    private static final String URL_ENTRAR = "/api/v1/auth/entrar";
    private static final String URL_SAIR = "/api/v1/auth/sair";
    private static final String URL_EU = "/api/v1/eu";
    private static final String CABECALHO_CSRF = "X-XSRF-TOKEN";
    private static final String SENHA = "uma senha longa";

    /** O que o navegador guarda: o cookie da sessão e o token CSRF desta sessão. */
    private record Sessao(Cookie cookie, String token) {
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private Environment ambiente;

    @Autowired
    private PasswordEncoder passwordEncoder;

    /** A caixa de entrada de todo mundo. */
    @Autowired
    private EnviadorFalso caixa;

    @BeforeEach
    void esvaziarACaixa() {
        caixa.limpar();
    }

    @Test
    void cadastrarRetorna204SemCorpoENaoAbreSessao() throws Exception {
        Sessao anonima = anonima();

        enviar(anonima, URL, "ana@email.com", SENHA)
                .andExpect(status().isNoContent())
                .andExpect(content().string(""));

        assertThat(contas("ana@email.com")).isEqualTo(1);
        mockMvc.perform(get(URL_EU).cookie(anonima.cookie())).andExpect(status().isUnauthorized());
    }

    @Test
    void cadastrarGuardaSoOHashBCryptENuncaASenha() throws Exception {
        cadastrar("ana@email.com", "uma senha longa").andExpect(status().isNoContent());

        String hash = jdbc.queryForObject(
                "SELECT senha_hash FROM usuario WHERE email = 'ana@email.com'", String.class);

        assertThat(hash).startsWith("{bcrypt}$2a$12$").doesNotContain("uma senha longa");
        assertThat(passwordEncoder.matches("uma senha longa", hash)).isTrue();
        assertThat(passwordEncoder.matches("outra senha longa", hash)).isFalse();
    }

    @Test
    void cadastrarGuardaOEmailEmMinusculasSemEspacosNasPontas() throws Exception {
        cadastrar("  Ana.Silva@Email.COM ", "uma senha longa")
                .andExpect(status().isNoContent());

        Integer contas = jdbc.queryForObject(
                "SELECT count(*) FROM usuario WHERE email = 'ana.silva@email.com'", Integer.class);
        assertThat(contas).isEqualTo(1);
    }

    @Test
    void cadastrarComDadosInvalidosRetorna400ENaoGravaNada() throws Exception {
        cadastrar("isso-nao-e-email", "curta")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Dados inválidos"))
                .andExpect(jsonPath("$.erros[?(@.campo == 'email')]").exists())
                .andExpect(jsonPath("$.erros[?(@.campo == 'senha')]").exists());

        Integer contas = jdbc.queryForObject(
                "SELECT count(*) FROM usuario WHERE email = 'isso-nao-e-email'", Integer.class);
        assertThat(contas).isZero();
    }

    @Test
    void duasContasPodemTerAMesmaSenhaComHashesDiferentes() throws Exception {
        cadastrar("ana@email.com", "uma senha longa").andExpect(status().isNoContent());
        cadastrar("bia@email.com", "uma senha longa").andExpect(status().isNoContent());

        Integer hashesDistintos = jdbc.queryForObject(
                "SELECT count(DISTINCT senha_hash) FROM usuario WHERE email IN ('ana@email.com', 'bia@email.com')",
                Integer.class);
        assertThat(hashesDistintos).isEqualTo(2);
    }

    // ------------------------------------------------------------------ confirmação de e-mail (#364)

    @Test
    void aContaNovaSoEntraDepoisDeConfirmarOEmail() throws Exception {
        cadastrar("ana@email.com", SENHA).andExpect(status().isNoContent());

        MvcResult recusado = enviar(anonima(), URL_ENTRAR, "ana@email.com", SENHA)
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.title").value("E-mail não confirmado"))
                .andReturn();
        assertThat(recusado.getResponse().getCookie("SESSION")).isNull();

        confirmar(LinkDoEmail.tokenDeConfirmacao(caixa, "ana@email.com")).andExpect(status().isNoContent());
        entrar("ana@email.com", SENHA);
    }

    @Test
    void comASenhaErradaAContaSemConfirmarRespondeComoQualquerOutra() throws Exception {
        cadastrar("ana@email.com", SENHA).andExpect(status().isNoContent());

        enviar(anonima(), URL_ENTRAR, "ana@email.com", "senha errada qualquer")
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.detail").value("E-mail ou senha inválidos."));
    }

    @Test
    void confirmarNaoDeixaAPessoaLogada() throws Exception {
        cadastrar("ana@email.com", SENHA).andExpect(status().isNoContent());
        Sessao anonima = anonima();

        enviarCorpo(anonima, URL_CONFIRMAR,
                jsonDoToken(LinkDoEmail.tokenDeConfirmacao(caixa, "ana@email.com"))).andExpect(status().isNoContent());

        mockMvc.perform(get(URL_EU).cookie(anonima.cookie())).andExpect(status().isUnauthorized());
    }

    @Test
    void oLinkSoFuncionaUmaVez() throws Exception {
        cadastrar("ana@email.com", SENHA).andExpect(status().isNoContent());
        String token = LinkDoEmail.tokenDeConfirmacao(caixa, "ana@email.com");
        confirmar(token).andExpect(status().isNoContent());

        confirmar(token).andExpect(status().isConflict()).andExpect(jsonPath("$.title").value("Link já usado"));
    }

    @Test
    void oLinkVencidoRetorna410EAContaContinuaSemEntrar() throws Exception {
        cadastrar("ana@email.com", SENHA).andExpect(status().isNoContent());
        PessoaNoBanco.definir(jdbc, idDe("ana@email.com"));
        jdbc.update("UPDATE token_de_email SET criado_em = now() - interval '25 hours', expira_em = now() - interval '1 hour'");

        confirmar(LinkDoEmail.tokenDeConfirmacao(caixa, "ana@email.com"))
                .andExpect(status().isGone())
                .andExpect(jsonPath("$.title").value("Link vencido"));
        enviar(anonima(), URL_ENTRAR, "ana@email.com", SENHA).andExpect(status().isForbidden());
    }

    @Test
    void umTokenInventadoRetorna404() throws Exception {
        confirmar("inventado").andExpect(status().isNotFound()).andExpect(jsonPath("$.title").value("Link inválido"));
        confirmar("").andExpect(status().isBadRequest());
    }

    @Test
    void oBancoGuardaSoOHashDoToken() throws Exception {
        cadastrar("ana@email.com", SENHA).andExpect(status().isNoContent());
        String token = LinkDoEmail.tokenDeConfirmacao(caixa, "ana@email.com");
        PessoaNoBanco.definir(jdbc, idDe("ana@email.com"));

        assertThat(jdbc.queryForObject("SELECT token_hash FROM token_de_email", String.class))
                .isEqualTo(sha256(token));
    }

    @Test
    void pedirOutroLinkInvalidaOAnterior() throws Exception {
        cadastrar("ana@email.com", SENHA).andExpect(status().isNoContent());
        String primeiro = LinkDoEmail.tokenDeConfirmacao(caixa, "ana@email.com");

        reenviar(" ANA@email.com").andExpect(status().isNoContent());
        String segundo = LinkDoEmail.tokenDeConfirmacao(caixa, "ana@email.com");

        assertThat(segundo).isNotEqualTo(primeiro);
        confirmar(primeiro).andExpect(status().isNotFound());
        confirmar(segundo).andExpect(status().isNoContent());
    }

    @Test
    void reenviarRespondeIgualComOuSemContaESoMandaParaQuemFaltaConfirmar() throws Exception {
        criarConta("ana@email.com");
        caixa.limpar();

        reenviar("ana@email.com").andExpect(status().isNoContent()).andExpect(content().string(""));
        reenviar("ninguem@email.com").andExpect(status().isNoContent()).andExpect(content().string(""));

        assertThat(caixa.enviadosPara("ana@email.com")).isEmpty();
        assertThat(caixa.enviadosPara("ninguem@email.com")).isEmpty();
    }

    @Test
    void passandoDoLimiteDeEmailsOUltimoLinkContinuaValendo() throws Exception {
        cadastrar("ana@email.com", SENHA).andExpect(status().isNoContent());
        for (int i = 0; i < 6; i++) {
            reenviar("ana@email.com").andExpect(status().isNoContent());
        }

        assertThat(caixa.enviadosPara("ana@email.com")).hasSize(5);
        confirmar(LinkDoEmail.tokenDeConfirmacao(caixa, "ana@email.com")).andExpect(status().isNoContent());
    }

    @Test
    void cadastrarUmEmailQueJaTemContaRespondeIgualENaoMudaASenha() throws Exception {
        criarConta("ana@email.com");

        cadastrar("ANA@Email.com", "outra senha longa")
                .andExpect(status().isNoContent())
                .andExpect(content().string(""));

        assertThat(contas("ana@email.com")).isEqualTo(1);
        assertThat(caixa.enviadosPara("ana@email.com").getLast().assunto()).isEqualTo("Você já tem uma conta no Guardá");
        entrar("ana@email.com", SENHA);
        enviar(anonima(), URL_ENTRAR, "ana@email.com", "outra senha longa").andExpect(status().isUnauthorized());
    }

    @Test
    void umCadastroNovoApagaAsContasQueNinguemConfirmouEmSeteDias() throws Exception {
        jdbc.update("""
                INSERT INTO usuario (email, senha_hash, criado_em, atualizado_em, email_confirmado_em) VALUES
                ('esquecida@email.com', '!', now() - interval '8 days', now() - interval '8 days', NULL),
                ('recente@email.com', '!', now() - interval '6 days', now() - interval '6 days', NULL),
                ('antiga@email.com', '!', now() - interval '8 days', now() - interval '8 days', now() - interval '8 days')
                """);

        cadastrar("ana@email.com", SENHA).andExpect(status().isNoContent());

        assertThat(contas("esquecida@email.com")).isZero();
        assertThat(contas("recente@email.com")).isEqualTo(1);
        assertThat(contas("antiga@email.com")).isEqualTo(1);
    }

    @Test
    void cadastrarDeNovoSemTerConfirmadoValeOUltimoCadastro() throws Exception {
        // Alguém usou o e-mail da Ana. Quando ela mesma se cadastra, a senha da outra pessoa não vale mais.
        cadastrar("ana@email.com", "senha de outra pessoa").andExpect(status().isNoContent());
        String linkAntigo = LinkDoEmail.tokenDeConfirmacao(caixa, "ana@email.com");

        criarConta("ana@email.com");

        confirmar(linkAntigo).andExpect(status().isNotFound());
        entrar("ana@email.com", SENHA);
        enviar(anonima(), URL_ENTRAR, "ana@email.com", "senha de outra pessoa").andExpect(status().isUnauthorized());
    }

    // ------------------------------------------------------------------ sessão, CSRF, entrar e sair

    @Test
    void tokenCsrfVemNoCorpoEACriaOCookieDaSessao() throws Exception {
        MvcResult resultado = mockMvc.perform(get("/api/v1/auth/csrf"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andExpect(jsonPath("$.cabecalho").value(CABECALHO_CSRF))
                .andReturn();

        Cookie cookie = resultado.getResponse().getCookie("SESSION");
        assertThat(cookie).isNotNull();
        assertThat(cookie.getPath()).isEqualTo("/");
    }

    /**
     * O MockMvc não reproduz todos os atributos do cabeçalho Set-Cookie, então a configuração
     * que o Spring Session usa para escrevê-los é conferida direto (ADR-0020).
     */
    @Test
    void oCookieDaSessaoEConfiguradoHttpOnlySecureESameSiteStrict() {
        assertThat(ambiente.getProperty("server.servlet.session.cookie.http-only")).isEqualTo("true");
        assertThat(ambiente.getProperty("server.servlet.session.cookie.secure")).isEqualTo("true");
        assertThat(ambiente.getProperty("server.servlet.session.cookie.same-site")).isEqualTo("strict");
        assertThat(ambiente.getProperty("spring.session.timeout")).isEqualTo("30d");
    }

    @Test
    void cadastroSemTokenCsrfRetorna403() throws Exception {
        mockMvc.perform(post(URL).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\": \"ana@email.com\", \"senha\": \"%s\"}".formatted(SENHA)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.title").value("Sessão desatualizada"))
                .andExpect(jsonPath("$.detail").value("Sessão desatualizada. Tente de novo."));

        assertThat(contas("ana@email.com")).isZero();
    }

    @Test
    void entrarComTokenCsrfInvalidoRetorna403() throws Exception {
        criarConta("ana@email.com");
        Sessao anonima = anonima();

        mockMvc.perform(post(URL_ENTRAR).cookie(anonima.cookie()).header(CABECALHO_CSRF, "token-inventado")
                        .contentType(MediaType.APPLICATION_JSON).content(json("ana@email.com", SENHA)))
                .andExpect(status().isForbidden());
    }

    @Test
    void entrarComSenhaCertaAbreASessaoEEuMostraQuemEstaLogado() throws Exception {
        criarConta("ana@email.com");

        Cookie logada = entrar("ANA@email.com ", SENHA).getResponse().getCookie("SESSION");

        mockMvc.perform(get(URL_EU).cookie(logada))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").exists())
                .andExpect(jsonPath("$.email").value("ana@email.com"));
    }

    @Test
    void entrarTrocaOIdDaSessaoEOTokenCsrfEOIdAntigoDeixaDeValer() throws Exception {
        criarConta("ana@email.com");
        Sessao anonima = anonima();

        MvcResult resultado = enviar(anonima, URL_ENTRAR, "ana@email.com", SENHA)
                .andExpect(status().isOk())
                .andReturn();
        Cookie logada = resultado.getResponse().getCookie("SESSION");

        // Proteção contra "session fixation": o id da sessão anônima não vale mais...
        assertThat(logada.getValue()).isNotEqualTo(anonima.cookie().getValue());
        mockMvc.perform(get(URL_EU).cookie(anonima.cookie())).andExpect(status().isUnauthorized());

        // ...e o token CSRF de antes do login também não serve depois dele.
        mockMvc.perform(post(URL_SAIR).cookie(logada).header(CABECALHO_CSRF, anonima.token()))
                .andExpect(status().isForbidden());
        Sessao nova = sessaoDe(logada);
        assertThat(nova.token()).isNotEqualTo(anonima.token());
        mockMvc.perform(get(URL_EU).cookie(logada)).andExpect(status().isOk());
    }

    @Test
    void asSessoesGuardamOIdDoUsuarioComoPrincipal() throws Exception {
        criarConta("ana@email.com");
        MvcResult resultado = entrar("ana@email.com", SENHA);
        String id = JsonPath.read(resultado.getResponse().getContentAsString(), "$.id");

        Integer sessoesDoUsuario = jdbc.queryForObject(
                "SELECT count(*) FROM spring_session WHERE principal_name = ?", Integer.class, id);

        assertThat(sessoesDoUsuario).isEqualTo(1);
    }

    @Test
    void entrarComSenhaErradaEComEmailInexistenteDaoARespostaIdentica() throws Exception {
        criarConta("ana@email.com");

        MvcResult senhaErrada = enviar(anonima(), URL_ENTRAR, "ana@email.com", "senha errada qualquer")
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.title").value("Credenciais inválidas"))
                .andExpect(jsonPath("$.detail").value("E-mail ou senha inválidos."))
                .andReturn();
        MvcResult emailInexistente = enviar(anonima(), URL_ENTRAR, "ninguem@email.com", SENHA)
                .andExpect(status().isUnauthorized())
                .andReturn();

        assertThat(emailInexistente.getResponse().getContentAsString())
                .isEqualTo(senhaErrada.getResponse().getContentAsString());
        // Quem errou o login não ganha sessão autenticada.
        assertThat(senhaErrada.getResponse().getCookie("SESSION")).isNull();
    }

    @Test
    void usuarioComHashForaDoFormatoNaoEntraENaoGeraErro500() throws Exception {
        jdbc.update("INSERT INTO usuario (email, senha_hash) VALUES ('legado@email.com', '!sem-login')");

        enviar(anonima(), URL_ENTRAR, "legado@email.com", SENHA)
                .andExpect(status().isUnauthorized());
    }

    @Test
    void sairEncerraASessaoNoServidor() throws Exception {
        criarConta("ana@email.com");
        Cookie logada = entrar("ana@email.com", SENHA).getResponse().getCookie("SESSION");
        Sessao sessao = sessaoDe(logada);

        mockMvc.perform(post(URL_SAIR).cookie(logada).header(CABECALHO_CSRF, sessao.token()))
                .andExpect(status().isNoContent());

        // Mesmo que alguém tenha guardado o cookie, a sessão não existe mais no servidor.
        mockMvc.perform(get(URL_EU).cookie(logada)).andExpect(status().isUnauthorized());
    }

    @Test
    void sairSemEstarLogadoTambemRetorna204() throws Exception {
        Sessao anonima = anonima();

        mockMvc.perform(post(URL_SAIR).cookie(anonima.cookie()).header(CABECALHO_CSRF, anonima.token()))
                .andExpect(status().isNoContent());
    }

    @Test
    void euSemLoginRetorna401EmProblemDetail() throws Exception {
        mockMvc.perform(get(URL_EU))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.title").value("Não autenticado"))
                .andExpect(jsonPath("$.detail").value("Entre na sua conta para continuar."));
    }

    @Test
    void aApiEFechadaPorPadraoParaQuemNaoEstaLogado() throws Exception {
        mockMvc.perform(get("/api/v1/categorias")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/transacoes")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/saldo")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/eu/exportacao")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/relatorios/mes?mes=2026-11")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/rota-que-nao-existe")).andExpect(status().isUnauthorized());
    }

    @Test
    void aSessaoAnonimaNaoGanhaAcessoMesmoComTokenCsrfValido() throws Exception {
        Sessao anonima = anonima();

        mockMvc.perform(post("/api/v1/categorias").cookie(anonima.cookie()).header(CABECALHO_CSRF, anonima.token())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"nome\": \"Mercado\", \"tipo\": \"DESPESA\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void oHealthCheckContinuaPublico() throws Exception {
        mockMvc.perform(get("/actuator/health")).andExpect(status().isOk());
    }

    // ------------------------------------------------------------------ limite de tentativas (#126)

    @Test
    void depoisDeCincoFalhasOEmailFicaBloqueadoMesmoComASenhaCerta() throws Exception {
        criarConta("ana@email.com");
        falhar("ana@email.com", 5);

        MvcResult bloqueado = enviar(anonima(), URL_ENTRAR, "ana@email.com", SENHA)
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.title").value("Muitas tentativas"))
                .andExpect(jsonPath("$.detail").value("Muitas tentativas de login. Tente de novo em 15 minutos."))
                .andReturn();

        long retryAfter = Long.parseLong(bloqueado.getResponse().getHeader("Retry-After"));
        assertThat(retryAfter).isBetween(1L, 900L);
        // Bloqueado não ganha sessão autenticada.
        assertThat(bloqueado.getResponse().getCookie("SESSION")).isNull();
    }

    @Test
    void emailSemContaTambemEBloqueadoComAMesmaRespostaDeQuemTemConta() throws Exception {
        criarConta("ana@email.com");
        falhar("ana@email.com", 5);
        falhar("ninguem@email.com", 5);

        String comConta = enviar(anonima(), URL_ENTRAR, "ana@email.com", "qualquer senha")
                .andExpect(status().isTooManyRequests()).andReturn().getResponse().getContentAsString();
        String semConta = enviar(anonima(), URL_ENTRAR, "ninguem@email.com", "qualquer senha")
                .andExpect(status().isTooManyRequests()).andReturn().getResponse().getContentAsString();

        // O bloqueio não pode revelar quais e-mails têm conta.
        assertThat(JsonPath.<String>read(semConta, "$.detail")).isEqualTo(JsonPath.<String>read(comConta, "$.detail"));
    }

    @Test
    void oBloqueioVaiPorEmailEOutraContaContinuaEntrando() throws Exception {
        criarConta("ana@email.com");
        criarConta("bia@email.com");
        falhar("ana@email.com", 5);

        enviar(anonima(), URL_ENTRAR, "bia@email.com", SENHA).andExpect(status().isOk());
    }

    @Test
    void oEmailContaEmQualquerGrafia() throws Exception {
        criarConta("ana@email.com");
        falhar("ana@email.com", 3);
        falhar("  ANA@Email.COM ", 2);

        enviar(anonima(), URL_ENTRAR, "Ana@email.com", SENHA).andExpect(status().isTooManyRequests());
    }

    @Test
    void loginCertoZeraAsFalhasDoEmail() throws Exception {
        criarConta("ana@email.com");
        falhar("ana@email.com", 4);
        enviar(anonima(), URL_ENTRAR, "ana@email.com", SENHA).andExpect(status().isOk());
        falhar("ana@email.com", 4);

        // Sem o reinício seriam 8 falhas acumuladas e este login seria barrado.
        enviar(anonima(), URL_ENTRAR, "ana@email.com", SENHA).andExpect(status().isOk());
    }

    @Test
    void falhasForaDaJanelaNaoContamEViramLixoApagado() throws Exception {
        criarConta("ana@email.com");
        for (int i = 0; i < 5; i++) {
            jdbc.update("INSERT INTO tentativa_login (tipo, chave_hash, criada_em) VALUES ('EMAIL', ?, now() - interval '20 minutes')",
                    sha256("ana@email.com"));
        }

        enviar(anonima(), URL_ENTRAR, "ana@email.com", "senha errada qualquer").andExpect(status().isUnauthorized());

        Integer vencidas = jdbc.queryForObject(
                "SELECT count(*) FROM tentativa_login WHERE criada_em < now() - interval '15 minutes'", Integer.class);
        assertThat(vencidas).isZero();
    }

    @Test
    void oLimiteDoIpBloqueiaQualquerEmailVindoDele() throws Exception {
        String ipDoAtacante = "198.51.100.9";
        for (int i = 0; i < 20; i++) {
            jdbc.update("INSERT INTO tentativa_login (tipo, chave_hash, criada_em) VALUES ('IP', ?, now())",
                    sha256(ipDoAtacante));
        }
        Sessao anonima = anonima();

        mockMvc.perform(post(URL_ENTRAR).cookie(anonima.cookie()).header(CABECALHO_CSRF, anonima.token())
                        .with(request -> {
                            request.setRemoteAddr(ipDoAtacante);
                            return request;
                        })
                        .contentType(MediaType.APPLICATION_JSON).content(json("qualquer@email.com", SENHA)))
                .andExpect(status().isTooManyRequests());
        // Outro IP não é afetado (aqui falha por credencial, não por limite).
        enviar(anonima(), URL_ENTRAR, "qualquer@email.com", SENHA).andExpect(status().isUnauthorized());
    }

    @Test
    void aTabelaGuardaSoHashEnuncaOEmailNemOIp() throws Exception {
        falhar("ana@email.com", 1);

        Integer linhas = jdbc.queryForObject("SELECT count(*) FROM tentativa_login", Integer.class);
        Integer comValorPuro = jdbc.queryForObject(
                "SELECT count(*) FROM tentativa_login WHERE chave_hash IN ('ana@email.com', '127.0.0.1')", Integer.class);
        Integer comHash = jdbc.queryForObject(
                "SELECT count(*) FROM tentativa_login WHERE chave_hash IN (?, ?)", Integer.class,
                sha256("ana@email.com"), sha256("127.0.0.1"));

        assertThat(linhas).isEqualTo(2);
        assertThat(comValorPuro).isZero();
        assertThat(comHash).isEqualTo(2);
    }

    @Test
    void dadosInvalidosNaoContamComoFalhaDeLogin() throws Exception {
        for (int i = 0; i < 6; i++) {
            enviar(anonima(), URL_ENTRAR, "ana@email.com", "").andExpect(status().isBadRequest());
        }

        Integer linhas = jdbc.queryForObject("SELECT count(*) FROM tentativa_login", Integer.class);
        assertThat(linhas).isZero();
    }

    // ------------------------------------------------------------------ auxiliares ("o navegador")

    /** Conta pronta para entrar: cadastra e abre o link que chegou no e-mail. */
    private void criarConta(String email) throws Exception {
        cadastrar(email, SENHA).andExpect(status().isNoContent());
        confirmar(LinkDoEmail.tokenDeConfirmacao(caixa, email)).andExpect(status().isNoContent());
    }

    private ResultActions confirmar(String token) throws Exception {
        return enviarCorpo(anonima(), URL_CONFIRMAR, jsonDoToken(token));
    }

    private ResultActions reenviar(String email) throws Exception {
        return enviarCorpo(anonima(), URL_REENVIAR, "{\"email\": \"%s\"}".formatted(email));
    }

    private UUID idDe(String email) {
        return jdbc.queryForObject("SELECT id FROM usuario WHERE email = ?", UUID.class, email);
    }

    private int contas(String email) {
        Integer total = jdbc.queryForObject("SELECT count(*) FROM usuario WHERE email = ?", Integer.class, email);
        return total == null ? 0 : total;
    }

    /** Primeiro contato do app: busca o token CSRF e recebe o cookie de uma sessão ainda anônima. */
    private Sessao anonima() throws Exception {
        MvcResult resultado = mockMvc.perform(get("/api/v1/auth/csrf")).andExpect(status().isOk()).andReturn();
        return new Sessao(resultado.getResponse().getCookie("SESSION"),
                JsonPath.read(resultado.getResponse().getContentAsString(), "$.token"));
    }

    /** Busca o token CSRF de uma sessão que já existe (o app faz isso logo após entrar). */
    private Sessao sessaoDe(Cookie cookie) throws Exception {
        MvcResult resultado = mockMvc.perform(get("/api/v1/auth/csrf").cookie(cookie))
                .andExpect(status().isOk()).andReturn();
        return new Sessao(cookie, JsonPath.read(resultado.getResponse().getContentAsString(), "$.token"));
    }

    private ResultActions enviar(Sessao sessao, String url, String email, String senha) throws Exception {
        // O cadastro também pede o nome (#193); o login, só e-mail e senha.
        return enviarCorpo(sessao, url, URL.equals(url) ? jsonDoCadastro(email, senha) : json(email, senha));
    }

    private ResultActions enviarCorpo(Sessao sessao, String url, String corpo) throws Exception {
        return mockMvc.perform(post(url).cookie(sessao.cookie()).header(CABECALHO_CSRF, sessao.token())
                .contentType(MediaType.APPLICATION_JSON).content(corpo));
    }

    /** Entra como o app: token da sessão anônima, depois o login. Devolve a resposta (com o cookie novo). */
    private MvcResult entrar(String email, String senha) throws Exception {
        return enviar(anonima(), URL_ENTRAR, email, senha).andExpect(status().isOk()).andReturn();
    }

    private ResultActions cadastrar(String email, String senha) throws Exception {
        return enviar(anonima(), URL, email, senha);
    }

    /** Erra a senha {@code vezes} vezes seguidas (cada uma com uma sessão anônima nova, como um atacante faria). */
    private void falhar(String email, int vezes) throws Exception {
        for (int i = 0; i < vezes; i++) {
            enviar(anonima(), URL_ENTRAR, email, "senha errada qualquer").andExpect(status().isUnauthorized());
        }
    }

    private static String sha256(String texto) throws Exception {
        byte[] resumo = MessageDigest.getInstance("SHA-256").digest(texto.getBytes(StandardCharsets.UTF_8));
        return HexFormat.of().formatHex(resumo);
    }

    private static String jsonDoToken(String token) {
        return "{\"token\": \"%s\"}".formatted(token);
    }

    private static String jsonDoCadastro(String email, String senha) {
        return "{\"email\": \"%s\", \"senha\": \"%s\", \"nome\": \"Ana\"}".formatted(email, senha);
    }

    private static String json(String email, String senha) {
        return "{\"email\": \"%s\", \"senha\": \"%s\"}".formatted(email, senha);
    }
}
