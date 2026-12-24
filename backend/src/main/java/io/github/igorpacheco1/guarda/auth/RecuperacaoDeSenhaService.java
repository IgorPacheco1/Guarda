package io.github.igorpacheco1.guarda.auth;

import io.github.igorpacheco1.guarda.config.LinksProperties;
import io.github.igorpacheco1.guarda.email.EnvioDeEmails;
import io.github.igorpacheco1.guarda.email.ModeloDeEmail;
import io.github.igorpacheco1.guarda.email.ModeloDeEmail.Botao;
import io.github.igorpacheco1.guarda.limites.LimiteDePedidosDeSenha;
import io.github.igorpacheco1.guarda.limites.LimiteExcedidoException;
import io.github.igorpacheco1.guarda.usuario.UsuarioService;
import io.github.igorpacheco1.guarda.usuario.dto.UsuarioResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;

/**
 * "Esqueci a senha" (ADR-0043, #365): manda o link e troca a senha por ele.
 *
 * <p>Não é {@code @Transactional} de propósito: os e-mails só saem, e as sessões só acabam, com os dados
 * já gravados.
 */
@Service
@RequiredArgsConstructor
public class RecuperacaoDeSenhaService {

    private final UsuarioService usuarioService;
    private final TokensDeEmail tokens;
    private final TrocaDeSenhaPeloLink troca;
    private final EnvioDeEmails envio;
    private final SessoesDaConta sessoes;
    private final LimiteDePedidosDeSenha limiteDePedidos;
    private final LimiteDeTentativas tentativasDeLogin;
    private final LinksProperties links;

    /**
     * Manda o link, se o e-mail tiver conta. Quem chamou não fica sabendo se tinha, e todo pedido conta no
     * limite do IP. Vale também para a conta ainda não confirmada: abrir este link prova a mesma coisa.
     *
     * @throws LimiteExcedidoException 429, este IP já pediu demais
     */
    public void pedir(String email, String ip) {
        limiteDePedidos.contar(ip).ifPresent(espera -> {
            throw LimiteExcedidoException.dePedidosDeSenha(espera);
        });
        usuarioService.buscarPorEmail(email).ifPresent(this::enviarLink);
    }

    /**
     * Troca a senha, encerra <b>todas</b> as sessões da conta e avisa por e-mail. Não deixa a pessoa
     * logada: ela entra com a senha nova.
     *
     * @throws LinkInvalidoException o link não existe, já foi usado ou venceu
     */
    public void trocar(String token, String novaSenha) {
        UsuarioResponse usuario = troca.trocar(token, novaSenha);
        sessoes.encerrarTodas(usuario.id());
        // Quem errou a senha até ser bloqueado consegue entrar logo com a nova.
        tentativasDeLogin.registrarSucesso(usuario.email());
        envio.enviar(ModeloDeEmail.comBotao(usuario.email(), "Sua senha do Guardá foi trocada", null,
                List.of("A senha da sua conta acabou de ser trocada, e todos os aparelhos saíram dela. Se foi "
                        + "você, é só entrar com a senha nova."),
                new Botao("Entrar no Guardá", links.enderecoDoApp() + "/entrar"),
                List.of("Se não foi você, alguém pode ter acesso ao seu e-mail. Troque a senha dele e depois use "
                        + "\"Esqueci a senha\" no Guardá.")));
    }

    private void enviarLink(UsuarioResponse usuario) {
        // Acima do limite do endereço, trocar o token sem mandar o e-mail mataria o último link que chegou.
        if (!envio.aceita(usuario.email())) {
            return;
        }
        String token = tokens.criar(usuario.id(), TipoDeToken.TROCAR_SENHA, links.validadeDaTrocaDeSenha());
        envio.enviar(ModeloDeEmail.comBotao(usuario.email(), "Crie uma senha nova no Guardá", null,
                List.of("Recebemos um pedido para trocar a senha da sua conta."),
                // O token vai depois do "#", que o navegador não manda ao servidor.
                new Botao("Criar senha nova", links.enderecoDoApp() + "/nova-senha#" + token),
                List.of("O link vale por " + links.validadeDaTrocaDeSenha().toMinutes()
                                + " minutos e só funciona uma vez.",
                        "Se não foi você, ignore este e-mail: sua senha continua a mesma.")));
    }
}
