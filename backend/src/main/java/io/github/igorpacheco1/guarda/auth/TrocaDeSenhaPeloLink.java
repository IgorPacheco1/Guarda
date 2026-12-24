package io.github.igorpacheco1.guarda.auth;

import io.github.igorpacheco1.guarda.usuario.UsuarioService;
import io.github.igorpacheco1.guarda.usuario.dto.UsuarioResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

/**
 * A parte da nova senha que precisa valer inteira ou não valer: gastar o link e gravar a senha. Fica
 * separada do {@link RecuperacaoDeSenhaService} para o e-mail e o fim das sessões virem depois que o
 * banco confirmou.
 */
@Service
@RequiredArgsConstructor
class TrocaDeSenhaPeloLink {

    private final TokensDeEmail tokens;
    private final UsuarioService usuarioService;

    /** @throws LinkInvalidoException o link não existe, já foi usado ou venceu */
    @Transactional
    public UsuarioResponse trocar(String token, String novaSenha) {
        UUID id = tokens.usar(token, TipoDeToken.TROCAR_SENHA);
        // Quem abriu este link recebe os e-mails da conta: o de confirmação não é mais necessário.
        tokens.invalidarTodos(id);
        return usuarioService.definirSenha(id, novaSenha);
    }
}
