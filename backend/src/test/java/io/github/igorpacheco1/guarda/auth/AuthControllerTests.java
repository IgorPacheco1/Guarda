package io.github.igorpacheco1.guarda.auth;

import io.github.igorpacheco1.guarda.ComoUsuarioDeTeste;
import io.github.igorpacheco1.guarda.limites.LimiteExcedidoException;
import io.github.igorpacheco1.guarda.robos.VerificacaoDeRobos;
import io.github.igorpacheco1.guarda.robos.VerificacaoRecusadaException;
import io.github.igorpacheco1.guarda.usuario.CredenciaisInvalidasException;
import io.github.igorpacheco1.guarda.usuario.EmailNaoConfirmadoException;
import io.github.igorpacheco1.guarda.usuario.dto.CadastroRequest;
import io.github.igorpacheco1.guarda.usuario.dto.EntrarRequest;
import io.github.igorpacheco1.guarda.usuario.dto.NovaSenhaRequest;
import io.github.igorpacheco1.guarda.usuario.dto.UsuarioResponse;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.time.Duration;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Testa só a camada HTTP de cadastro, entrar e sair: rota, status, validação da entrada e formato
 * dos erros. Sem banco; o service e a sessão são simulados ({@code @MockitoBean}). A sessão de
 * verdade, o CSRF e o cookie são testados de ponta a ponta em {@code AuthApiTests}.
 */
@ComoUsuarioDeTeste
@WebMvcTest(AuthController.class)
class AuthControllerTests {

    private static final String URL = "/api/v1/auth/cadastro";
    private static final String URL_ENTRAR = "/api/v1/auth/entrar";
    private static final UUID ID = UUID.fromString("3f2b8c1e-7a4d-4c1b-9e2a-5d6f7a8b9c0d");

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private CadastroService cadastroService;

    @MockitoBean
    private ConfirmacaoDeEmailService confirmacao;

    @MockitoBean
    private LoginService loginService;

    @MockitoBean
    private RecuperacaoDeSenhaService recuperacao;

    @MockitoBean
    private VerificacaoDeRobos robos;

    @MockitoBean
    private SessaoDoUsuario sessao;

    @Test
    void cadastrarRetorna204SemCorpoENaoAbreSessao() throws Exception {
        cadastrar("ana@email.com", "uma senha longa")
                .andExpect(status().isNoContent())
                .andExpect(content().string(""));

        verify(cadastroService).cadastrar(eq(new CadastroRequest("ana@email.com", "uma senha longa", "Ana")), any());
        verify(sessao, never()).iniciar(any(), any(), any());
    }

    @Test
    void cadastrarTiraOsEspacosDasPontasDoEmail() throws Exception {
        cadastrar("  ana@email.com ", "uma senha longa").andExpect(status().isNoContent());

        verify(cadastroService).cadastrar(eq(new CadastroRequest("ana@email.com", "uma senha longa", "Ana")), any());
    }

    @Test
    void cadastrarSemCamposRetorna400ComAListaDeErros() throws Exception {
        mockMvc.perform(post(URL).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Dados inválidos"))
                .andExpect(jsonPath("$.erros[?(@.campo == 'email')]").exists())
                .andExpect(jsonPath("$.erros[?(@.campo == 'senha')]").exists());
        verify(cadastroService, never()).cadastrar(any(), any());
    }

    @Test
    void cadastrarComEmailInvalidoRetorna400() throws Exception {
        cadastrar("isso-nao-e-email", "uma senha longa")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("email"))
                .andExpect(jsonPath("$.erros[0].mensagem").value("Informe um e-mail válido."));
        verify(cadastroService, never()).cadastrar(any(), any());
    }

    @Test
    void cadastrarComSenhaCurtaRetorna400() throws Exception {
        cadastrar("ana@email.com", "1234567")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("senha"))
                .andExpect(jsonPath("$.erros[0].mensagem").value("A senha deve ter no mínimo 8 caracteres."));
        verify(cadastroService, never()).cadastrar(any(), any());
    }

    @Test
    void cadastrarComSenhaDeOitoEspacosRetorna400() throws Exception {
        cadastrar("ana@email.com", "        ")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[?(@.campo == 'senha' && @.mensagem == 'A senha é obrigatória.')]").exists());
    }

    @Test
    void cadastrarAceitaSenhaDeExatamente72Bytes() throws Exception {
        String senha = "a".repeat(72);
        cadastrar("ana@email.com", senha).andExpect(status().isNoContent());
    }

    @Test
    void cadastrarComSenhaDe73BytesRetorna400() throws Exception {
        cadastrar("ana@email.com", "a".repeat(73))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("senha"));
        verify(cadastroService, never()).cadastrar(any(), any());
    }

    @Test
    void oLimiteDaSenhaContaBytesECaracteres() throws Exception {
        // 37 letras "ç": 37 caracteres (passa no mínimo), mas 74 bytes em UTF-8 (passa do máximo).
        cadastrar("ana@email.com", "ç".repeat(37))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("senha"));
        verify(cadastroService, never()).cadastrar(any(), any());
    }

    @Test
    void cadastrarPassaOIpDeQuemChamouParaOLimiteDeCadastros() throws Exception {
        mockMvc.perform(post(URL).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\": \"ana@email.com\", \"senha\": \"uma senha longa\", \"nome\": \"Ana\"}")
                        .with(request -> {
                            request.setRemoteAddr("203.0.113.7");
                            return request;
                        }))
                .andExpect(status().isNoContent());

        verify(cadastroService).cadastrar(any(), eq("203.0.113.7"));
    }

    @Test
    void cadastrarAlemDoLimiteRetorna429ComRetryAfter() throws Exception {
        doThrow(LimiteExcedidoException.deCadastros(Duration.ofMinutes(42)))
                .when(cadastroService).cadastrar(any(), any());

        cadastrar("ana@email.com", "uma senha longa")
                .andExpect(status().isTooManyRequests())
                .andExpect(header().string("Retry-After", "2520"))
                .andExpect(jsonPath("$.title").value("Muitas contas novas"))
                .andExpect(jsonPath("$.detail").value("Muitas contas criadas a partir desta rede. Tente de novo em 42 minutos."));
    }

    @Test
    void cadastrarSemNomeRetorna400() throws Exception {
        mockMvc.perform(post(URL).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\": \"ana@email.com\", \"senha\": \"uma senha longa\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("nome"))
                .andExpect(jsonPath("$.erros[0].mensagem").value("O nome é obrigatório."));
        verify(cadastroService, never()).cadastrar(any(), any());
    }

    @Test
    void cadastrarComNomeSoDeEspacosRetorna400() throws Exception {
        cadastrarComNome("   ")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("nome"));
        verify(cadastroService, never()).cadastrar(any(), any());
    }

    @Test
    void cadastrarComNomeDe61CaracteresRetorna400() throws Exception {
        cadastrarComNome("a".repeat(61))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].mensagem").value("O nome deve ter no máximo 60 caracteres."));
        verify(cadastroService, never()).cadastrar(any(), any());
    }

    @Test
    void cadastrarTiraOsEspacosDasPontasDoNome() throws Exception {
        cadastrarComNome("  Ana Souza ").andExpect(status().isNoContent());

        verify(cadastroService)
                .cadastrar(eq(new CadastroRequest("ana@email.com", "uma senha longa", "Ana Souza")), any());
    }

    @Test
    void aSenhaNaoApareceNoToStringDoRequest() {
        assertThat(new CadastroRequest("ana@email.com", "uma senha longa", "Ana").toString())
                .contains("ana@email.com")
                .doesNotContain("uma senha longa")
                .doesNotContain("Ana");
    }

    @Test
    void confirmarEmailPassaOTokenEDevolve204() throws Exception {
        mockMvc.perform(post("/api/v1/auth/confirmar-email").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"token\": \"abc\"}"))
                .andExpect(status().isNoContent());

        verify(confirmacao).confirmar("abc");
        verify(sessao, never()).iniciar(any(), any(), any());
    }

    @Test
    void reenviarConfirmacaoComEmailInvalidoRetorna400() throws Exception {
        mockMvc.perform(post("/api/v1/auth/reenviar-confirmacao").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\": \"isso-nao-e-email\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("email"));

        verify(confirmacao, never()).reenviar(any());
    }

    @Test
    void aProvaRecusadaBarraOCadastroEOEsqueciASenha() throws Exception {
        doThrow(new VerificacaoRecusadaException()).when(robos).exigirPessoa("prova-ruim");

        mockMvc.perform(post(URL).header("X-Turnstile-Token", "prova-ruim").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\": \"ana@email.com\", \"senha\": \"uma senha longa\", \"nome\": \"Ana\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Verificação não concluída"));
        mockMvc.perform(post("/api/v1/auth/esqueci-a-senha").header("X-Turnstile-Token", "prova-ruim")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"email\": \"ana@email.com\"}"))
                .andExpect(status().isBadRequest());

        verify(cadastroService, never()).cadastrar(any(), any());
        verify(recuperacao, never()).pedir(any(), any());
    }

    @Test
    void umCampoErradoNaoGastaAProva() throws Exception {
        cadastrar("isso-nao-e-email", "uma senha longa").andExpect(status().isBadRequest());

        verify(robos, never()).exigirPessoa(any());
    }

    @Test
    void verificacaoDizAChaveDoSiteOuNullSeDesligada() throws Exception {
        when(robos.chaveDoSite()).thenReturn(Optional.of("chave-publica"), Optional.empty());

        mockMvc.perform(get("/api/v1/auth/verificacao"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.chaveDoSite").value("chave-publica"));
        mockMvc.perform(get("/api/v1/auth/verificacao")).andExpect(content().string("{\"chaveDoSite\":null}"));
    }

    @Test
    void esqueciASenhaPassaOEmailEOIp() throws Exception {
        mockMvc.perform(post("/api/v1/auth/esqueci-a-senha").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\": \" ana@email.com \"}")
                        .with(request -> {
                            request.setRemoteAddr("203.0.113.7");
                            return request;
                        }))
                .andExpect(status().isNoContent())
                .andExpect(content().string(""));

        verify(recuperacao).pedir("ana@email.com", "203.0.113.7");
    }

    @Test
    void novaSenhaSegueARegraDoCadastro() throws Exception {
        for (String senha : new String[]{"1234567", "        ", "ç".repeat(37)}) {
            mockMvc.perform(post("/api/v1/auth/nova-senha").contentType(MediaType.APPLICATION_JSON)
                            .content("{\"token\": \"abc\", \"novaSenha\": \"%s\"}".formatted(senha)))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.erros[?(@.campo == 'novaSenha')]").exists());
        }
        verify(recuperacao, never()).trocar(any(), any());
    }

    @Test
    void oTokenEASenhaNaoAparecemNoToStringDaNovaSenha() {
        assertThat(new NovaSenhaRequest("o-token", "uma senha longa").toString())
                .doesNotContain("o-token")
                .doesNotContain("uma senha longa");
    }

    @Test
    void entrarSemTerConfirmadoOEmailRetorna403ENaoAbreSessao() throws Exception {
        when(loginService.entrar(any(), any())).thenThrow(new EmailNaoConfirmadoException());

        entrar("ana@email.com", "uma senha longa")
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.title").value("E-mail não confirmado"));

        verify(sessao, never()).iniciar(any(), any(), any());
    }

    @Test
    void entrarRetorna200SoComIdEEmailEAbreASessao() throws Exception {
        when(loginService.entrar(eq(new EntrarRequest("ana@email.com", "uma senha longa")), any()))
                .thenReturn(new UsuarioResponse(ID, "ana@email.com", "Ana", "iniciais:cinza"));

        entrar("ana@email.com", "uma senha longa")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(ID.toString()))
                .andExpect(jsonPath("$.email").value("ana@email.com"))
                .andExpect(content().string(not(containsString("uma senha longa"))));

        verify(sessao).iniciar(eq(ID), any(), any());
    }

    @Test
    void entrarComCredenciaisErradasRetorna401ENaoAbreSessao() throws Exception {
        when(loginService.entrar(any(), any())).thenThrow(new CredenciaisInvalidasException());

        entrar("ana@email.com", "senha errada")
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.title").value("Credenciais inválidas"))
                .andExpect(jsonPath("$.detail").value("E-mail ou senha inválidos."));

        verify(sessao, never()).iniciar(any(), any(), any());
    }

    @Test
    void entrarComMuitasFalhasRetorna429ComRetryAfterENaoAbreSessao() throws Exception {
        when(loginService.entrar(any(), any())).thenThrow(new MuitasTentativasException(Duration.ofSeconds(125)));

        entrar("ana@email.com", "uma senha longa")
                .andExpect(status().isTooManyRequests())
                .andExpect(header().string("Retry-After", "125"))
                .andExpect(jsonPath("$.title").value("Muitas tentativas"))
                .andExpect(jsonPath("$.detail").value("Muitas tentativas de login. Tente de novo em 3 minutos."));

        verify(sessao, never()).iniciar(any(), any(), any());
    }

    @Test
    void entrarSemCamposRetorna400() throws Exception {
        mockMvc.perform(post(URL_ENTRAR).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[?(@.campo == 'email')]").exists())
                .andExpect(jsonPath("$.erros[?(@.campo == 'senha')]").exists());
        verify(loginService, never()).entrar(any(), any());
    }

    @Test
    void entrarTiraOsEspacosDasPontasDoEmail() throws Exception {
        when(loginService.entrar(eq(new EntrarRequest("ana@email.com", "uma senha longa")), any()))
                .thenReturn(new UsuarioResponse(ID, "ana@email.com", "Ana", "iniciais:cinza"));

        entrar("  ana@email.com ", "uma senha longa").andExpect(status().isOk());
    }

    @Test
    void sairRetorna204EEncerraASessao() throws Exception {
        mockMvc.perform(post("/api/v1/auth/sair"))
                .andExpect(status().isNoContent());

        verify(sessao).encerrar(any(), any());
    }

    @Test
    void aSenhaNaoApareceNoToStringDoEntrarRequest() {
        assertThat(new EntrarRequest("ana@email.com", "uma senha longa").toString())
                .contains("ana@email.com")
                .doesNotContain("uma senha longa")
                .doesNotContain("Ana");
    }

    private ResultActions entrar(String email, String senha) throws Exception {
        return mockMvc.perform(post(URL_ENTRAR).contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\": \"%s\", \"senha\": \"%s\"}".formatted(email, senha)));
    }

    private ResultActions cadastrar(String email, String senha) throws Exception {
        return mockMvc.perform(post(URL).contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\": \"%s\", \"senha\": \"%s\", \"nome\": \"Ana\"}".formatted(email, senha)));
    }

    private ResultActions cadastrarComNome(String nome) throws Exception {
        return mockMvc.perform(post(URL).contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\": \"ana@email.com\", \"senha\": \"uma senha longa\", \"nome\": \"%s\"}"
                        .formatted(nome)));
    }
}
