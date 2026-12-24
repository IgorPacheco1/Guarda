package io.github.igorpacheco1.guarda.auth;

import io.github.igorpacheco1.guarda.config.LinksProperties;
import io.github.igorpacheco1.guarda.email.Email;
import io.github.igorpacheco1.guarda.email.EnvioDeEmails;
import io.github.igorpacheco1.guarda.email.ModeloDeEmail;
import io.github.igorpacheco1.guarda.email.ModeloDeEmail.Botao;
import io.github.igorpacheco1.guarda.usuario.UsuarioService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

/**
 * Confirmação de e-mail (ADR-0043, #364): manda o link, manda de novo e confirma.
 *
 * <p>Os e-mails daqui não usam o nome da pessoa: quem cadastra pode ter digitado o e-mail de outra, e o
 * nome viraria um jeito de mandar um texto qualquer a um desconhecido em nome do Guardá.
 */
@Service
@RequiredArgsConstructor
public class ConfirmacaoDeEmailService {

    private final TokensDeEmail tokens;
    private final UsuarioService usuarioService;
    private final EnvioDeEmails envio;
    private final LinksProperties links;

    /**
     * Manda um link novo, que substitui o anterior. Se este endereço já recebeu e-mails demais, não faz
     * nada: trocar o token sem mandar o e-mail mataria o último link que chegou.
     *
     * <p>Não é {@code @Transactional} de propósito: o e-mail só sai com o token já gravado.
     */
    public void enviarLink(UUID usuarioId, String email) {
        if (!envio.aceita(email)) {
            return;
        }
        String token = tokens.criar(usuarioId, TipoDeToken.CONFIRMAR_EMAIL, links.validadeDaConfirmacao());
        envio.enviar(emailDeConfirmacao(email, token));
    }

    /** Sem conta, ou com a conta já confirmada, não faz nada, e quem chamou não fica sabendo. */
    public void reenviar(String email) {
        usuarioService.buscarSemConfirmacao(email)
                .ifPresent(usuario -> enviarLink(usuario.id(), usuario.email()));
    }

    /**
     * Confirma o e-mail de quem recebeu o link. Não abre a sessão: se outra pessoa criou a conta com este
     * e-mail, a senha é dela, e quem confirmou não pode cair numa conta que os dois acessam.
     *
     * @throws LinkInvalidoException o link não existe, já foi usado ou venceu
     */
    @Transactional
    public void confirmar(String token) {
        usuarioService.confirmarEmail(tokens.usar(token, TipoDeToken.CONFIRMAR_EMAIL));
    }

    /** Alguém tentou criar uma conta com um e-mail que já tem uma: só o dono do e-mail fica sabendo. */
    public void avisarQueJaTemConta(String email) {
        envio.enviar(ModeloDeEmail.comBotao(email, "Você já tem uma conta no Guardá", null,
                List.of("Tentaram criar uma conta com este e-mail, mas ele já tem uma. Se foi você, é só entrar "
                        + "com a senha que já usa. Não lembra dela? Toque em \"Esqueci a senha\" na tela de entrar."),
                new Botao("Entrar no Guardá", links.enderecoDoApp() + "/entrar"),
                List.of("Se não foi você, pode ignorar este e-mail: nada mudou na sua conta.")));
    }

    private Email emailDeConfirmacao(String email, String token) {
        // O token vai depois do "#": o navegador não manda essa parte ao servidor, então ela não fica
        // no log de ninguém pelo caminho.
        String endereco = links.enderecoDoApp() + "/confirmar-email#" + token;
        return ModeloDeEmail.comBotao(email, "Confirme seu e-mail no Guardá", null,
                List.of("Falta só um passo para usar o Guardá: confirmar que este e-mail é seu."),
                new Botao("Confirmar meu e-mail", endereco),
                List.of("O link vale por " + links.validadeDaConfirmacao().toHours() + " horas e só funciona uma vez.",
                        "Se você não criou uma conta no Guardá, ignore este e-mail."));
    }
}
