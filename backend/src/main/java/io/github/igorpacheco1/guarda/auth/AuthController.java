package io.github.igorpacheco1.guarda.auth;

import io.github.igorpacheco1.guarda.limites.IpDeOrigem;
import io.github.igorpacheco1.guarda.robos.VerificacaoDeRobos;
import io.github.igorpacheco1.guarda.usuario.dto.CadastroRequest;
import io.github.igorpacheco1.guarda.usuario.dto.ConfirmarEmailRequest;
import io.github.igorpacheco1.guarda.usuario.dto.EntrarRequest;
import io.github.igorpacheco1.guarda.usuario.dto.EsqueciASenhaRequest;
import io.github.igorpacheco1.guarda.usuario.dto.NovaSenhaRequest;
import io.github.igorpacheco1.guarda.usuario.dto.ReenviarConfirmacaoRequest;
import io.github.igorpacheco1.guarda.usuario.dto.UsuarioResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Endpoints HTTP de autenticação (ADR-0020). Só cuida de HTTP; as regras ficam no
 * {@link CadastroService}, no {@link ConfirmacaoDeEmailService}, no {@link LoginService} e no
 * {@link RecuperacaoDeSenhaService}, com os limites de cada um.
 *
 * <p>Só entrar deixa a pessoa logada (sessão no servidor, cookie {@code HttpOnly}): a conta nova espera
 * a confirmação do e-mail (ADR-0043). Os erros de login são sempre os mesmos, sem pista do que estava
 * errado, e cadastrar ou pedir um link responde igual tenha o e-mail conta ou não.
 */
@Tag(name = "Autenticação", description = "Criar conta, confirmar o e-mail, entrar, sair e recuperar a senha.")
@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
public class AuthController {

    private final CadastroService cadastroService;
    private final ConfirmacaoDeEmailService confirmacao;
    private final LoginService loginService;
    private final RecuperacaoDeSenhaService recuperacao;
    private final SessaoDoUsuario sessao;
    private final VerificacaoDeRobos robos;

    @Operation(summary = "Token CSRF",
            description = "Devolve o token CSRF da sessão (criando uma sessão anônima se preciso). "
                    + "O app o guarda só em memória e o envia no cabeçalho indicado em todo POST, PUT e DELETE, "
                    + "inclusive no cadastro e no login. Busque outro após entrar.")
    @ApiResponse(responseCode = "200", description = "Token da sessão atual.")
    @GetMapping("/csrf")
    // O token vem da sessão (Spring Security), não do pedido: escondido da documentação para o
    // OpenAPI não anunciar um parâmetro "token" que não existe (ADR-0028).
    public CsrfResponse csrf(@Parameter(hidden = true) CsrfToken token) {
        return new CsrfResponse(token.getToken(), token.getHeaderName());
    }

    @Operation(summary = "Proteção contra robôs",
            description = "Diz se o cadastro e o \"esqueci a senha\" pedem a prova do Turnstile (ADR-0044) e com "
                    + "qual chave pública o app desenha o widget.")
    @ApiResponse(responseCode = "200", description = "A chave, ou null com a verificação desligada.")
    @GetMapping("/verificacao")
    public VerificacaoResponse verificacao() {
        return new VerificacaoResponse(robos.chaveDoSite().orElse(null));
    }

    @Operation(summary = "Cria uma conta",
            description = "Cria a conta e manda um link de confirmação para o e-mail; a pessoa só entra depois de "
                    + "abri-lo. O e-mail é único sem diferenciar maiúsculas. A senha tem de 8 caracteres a "
                    + "72 bytes e é guardada só como hash.")
    @ApiResponse(responseCode = "204", description = "Pedido aceito. A resposta é a mesma se o e-mail já tem "
            + "conta: nesse caso, quem recebe um aviso é o dono dele.")
    @ApiResponse(responseCode = "400", description = "Dados inválidos (lista `erros`) ou prova do Turnstile "
            + "recusada (sem `erros`).")
    @ApiResponse(responseCode = "403", description = "Token CSRF ausente ou inválido.")
    @ApiResponse(responseCode = "429", description = "Contas novas demais a partir deste IP. "
            + "O cabeçalho `Retry-After` diz em quantos segundos tentar de novo.")
    @ApiResponse(responseCode = "503", description = "Não deu para conferir a prova do Turnstile.")
    @PostMapping("/cadastro")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cadastrar(
            @Parameter(description = "A prova do widget do Turnstile. Obrigatória quando a verificação está ligada "
                    + "(ver `/auth/verificacao`); cada uma vale uma vez.")
            @RequestHeader(name = VerificacaoDeRobos.CABECALHO, required = false) String prova,
            @Valid @RequestBody CadastroRequest request, HttpServletRequest httpRequest) {
        // Depois da validação: um campo errado não gasta a prova.
        robos.exigirPessoa(prova);
        cadastroService.cadastrar(request, IpDeOrigem.de(httpRequest));
    }

    @Operation(summary = "Confirma o e-mail",
            description = "Recebe o token do link mandado no cadastro, válido por 24 horas e uma vez só. "
                    + "Não abre a sessão: depois de confirmar, a pessoa entra com a senha.")
    @ApiResponse(responseCode = "204", description = "E-mail confirmado.")
    @ApiResponse(responseCode = "400", description = "Dados inválidos (lista `erros`).")
    @ApiResponse(responseCode = "403", description = "Token CSRF ausente ou inválido.")
    @ApiResponse(responseCode = "404", description = "O link não existe ou foi substituído por um mais novo.")
    @ApiResponse(responseCode = "409", description = "O link já foi usado.")
    @ApiResponse(responseCode = "410", description = "O link venceu.")
    @PostMapping("/confirmar-email")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void confirmarEmail(@Valid @RequestBody ConfirmarEmailRequest request) {
        confirmacao.confirmar(request.token());
    }

    @Operation(summary = "Manda outro link de confirmação",
            description = "O link novo substitui o anterior. Há um limite de e-mails por hora para o mesmo "
                    + "endereço; acima dele, nada é enviado e o último link continua valendo.")
    @ApiResponse(responseCode = "204", description = "Pedido aceito. A resposta é a mesma se o e-mail não tem "
            + "conta ou já foi confirmado.")
    @ApiResponse(responseCode = "400", description = "Dados inválidos (lista `erros`).")
    @ApiResponse(responseCode = "403", description = "Token CSRF ausente ou inválido.")
    @PostMapping("/reenviar-confirmacao")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void reenviarConfirmacao(@Valid @RequestBody ReenviarConfirmacaoRequest request) {
        confirmacao.reenviar(request.email());
    }

    @Operation(summary = "Entra na conta",
            description = "Confere e-mail e senha e abre a sessão (cookie HttpOnly). Para e-mail inexistente "
                    + "e senha errada a resposta é a mesma. Busque um token CSRF novo depois de entrar.")
    @ApiResponse(responseCode = "200", description = "Login feito.")
    @ApiResponse(responseCode = "400", description = "Dados inválidos (lista `erros`).")
    @ApiResponse(responseCode = "401", description = "E-mail ou senha inválidos.")
    @ApiResponse(responseCode = "403", description = "E-mail ainda não confirmado (só com a senha certa), ou token "
            + "CSRF ausente ou inválido.")
    @ApiResponse(responseCode = "429", description = "Falhas demais para este e-mail ou IP. "
            + "O cabeçalho `Retry-After` diz em quantos segundos tentar de novo.")
    @PostMapping("/entrar")
    public UsuarioResponse entrar(@Valid @RequestBody EntrarRequest request,
                                  HttpServletRequest httpRequest, HttpServletResponse httpResponse) {
        UsuarioResponse usuario = loginService.entrar(request, IpDeOrigem.de(httpRequest));
        sessao.iniciar(usuario.id(), httpRequest, httpResponse);
        return usuario;
    }

    @Operation(summary = "Esqueci a senha: manda o link",
            description = "Manda para o e-mail um link para criar uma senha nova, válido por 30 minutos e uma vez "
                    + "só. Um link novo substitui o anterior.")
    @ApiResponse(responseCode = "204", description = "Pedido aceito. A resposta é a mesma se o e-mail não tem conta.")
    @ApiResponse(responseCode = "400", description = "Dados inválidos (lista `erros`) ou prova do Turnstile "
            + "recusada (sem `erros`).")
    @ApiResponse(responseCode = "403", description = "Token CSRF ausente ou inválido.")
    @ApiResponse(responseCode = "429", description = "Pedidos demais a partir deste IP. "
            + "O cabeçalho `Retry-After` diz em quantos segundos tentar de novo.")
    @ApiResponse(responseCode = "503", description = "Não deu para conferir a prova do Turnstile.")
    @PostMapping("/esqueci-a-senha")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void esqueciASenha(
            @Parameter(description = "A prova do widget do Turnstile. Obrigatória quando a verificação está ligada "
                    + "(ver `/auth/verificacao`); cada uma vale uma vez.")
            @RequestHeader(name = VerificacaoDeRobos.CABECALHO, required = false) String prova,
            @Valid @RequestBody EsqueciASenhaRequest request, HttpServletRequest httpRequest) {
        robos.exigirPessoa(prova);
        recuperacao.pedir(request.email(), IpDeOrigem.de(httpRequest));
    }

    @Operation(summary = "Esqueci a senha: grava a senha nova",
            description = "Recebe o token do link e a senha nova, com as mesmas regras do cadastro. Encerra todas "
                    + "as sessões da conta e confirma o e-mail, se faltava. Não abre a sessão: depois, a pessoa "
                    + "entra com a senha nova.")
    @ApiResponse(responseCode = "204", description = "Senha trocada.")
    @ApiResponse(responseCode = "400", description = "Dados inválidos (lista `erros`).")
    @ApiResponse(responseCode = "403", description = "Token CSRF ausente ou inválido.")
    @ApiResponse(responseCode = "404", description = "O link não existe ou foi substituído por um mais novo.")
    @ApiResponse(responseCode = "409", description = "O link já foi usado.")
    @ApiResponse(responseCode = "410", description = "O link venceu.")
    @PostMapping("/nova-senha")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void novaSenha(@Valid @RequestBody NovaSenhaRequest request) {
        recuperacao.trocar(request.token(), request.novaSenha());
    }

    @Operation(summary = "Sai da conta",
            description = "Encerra a sessão no servidor e expira o cookie. Sem sessão, também responde 204.")
    @ApiResponse(responseCode = "204", description = "Sessão encerrada.")
    @ApiResponse(responseCode = "403", description = "Token CSRF ausente ou inválido.")
    @PostMapping("/sair")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void sair(HttpServletRequest httpRequest, HttpServletResponse httpResponse) {
        sessao.encerrar(httpRequest, httpResponse);
    }
}
