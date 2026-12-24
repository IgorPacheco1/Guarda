package io.github.igorpacheco1.guarda.auth;

import io.github.igorpacheco1.guarda.limites.LimiteDeCadastros;
import io.github.igorpacheco1.guarda.limites.LimiteExcedidoException;
import io.github.igorpacheco1.guarda.usuario.ContaCadastrada;
import io.github.igorpacheco1.guarda.usuario.EmailJaCadastradoException;
import io.github.igorpacheco1.guarda.usuario.UsuarioService;
import io.github.igorpacheco1.guarda.usuario.dto.CadastroRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/**
 * Criar conta com limite por IP (ADR-0035): confere o limite, cadastra, conta e manda o e-mail.
 *
 * <p>Tenha o e-mail conta ou não, a resposta é a mesma e a cota da rede é gasta do mesmo jeito: a
 * diferença só aparece na caixa de entrada do dono do e-mail (ADR-0043). Quem erra o formulário (400)
 * nem chega aqui e não gasta a cota.
 *
 * <p>Não é {@code @Transactional} de propósito: o e-mail só sai com a conta já gravada.
 */
@Service
@RequiredArgsConstructor
public class CadastroService {

    private final UsuarioService usuarioService;
    private final ConfirmacaoDeEmailService confirmacao;
    private final LimiteDeCadastros limite;

    /** @throws LimiteExcedidoException 429, antes de cadastrar, se este IP já criou contas demais */
    public void cadastrar(CadastroRequest request, String ip) {
        limite.esperaSeCheio(ip).ifPresent(espera -> {
            throw LimiteExcedidoException.deCadastros(espera);
        });
        // Aproveita para limpar, como o limite de login faz com as falhas vencidas.
        usuarioService.apagarNaoConfirmadas();
        ContaCadastrada conta;
        try {
            conta = usuarioService.cadastrar(request);
        } catch (EmailJaCadastradoException e) {
            // Toque duplo no botão: o outro pedido criou a conta e manda o link.
            limite.contar(ip);
            return;
        }
        limite.contar(ip);
        if (conta.confirmada()) {
            confirmacao.avisarQueJaTemConta(conta.email());
        } else {
            confirmacao.enviarLink(conta.id(), conta.email());
        }
    }
}
