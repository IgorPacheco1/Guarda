package io.github.igorpacheco1.guarda.auth;

import org.springframework.http.HttpStatus;
import org.springframework.web.ErrorResponseException;

/**
 * O link do e-mail não serve. O app escolhe o que mostrar pelo status: {@code 404} não existe ou foi
 * trocado por outro, {@code 409} já foi usado, {@code 410} venceu. Só chega ao 409 e ao 410 quem tem um
 * token de verdade, então a diferença não revela nada a quem tenta adivinhar.
 */
public class LinkInvalidoException extends ErrorResponseException {

    private LinkInvalidoException(HttpStatus status, String titulo, String detalhe) {
        super(status);
        setTitle(titulo);
        setDetail(detalhe);
    }

    public static LinkInvalidoException desconhecido() {
        return new LinkInvalidoException(HttpStatus.NOT_FOUND, "Link inválido",
                "Este link não é válido. Se você pediu outro depois dele, use o mais recente.");
    }

    public static LinkInvalidoException jaUsado() {
        return new LinkInvalidoException(HttpStatus.CONFLICT, "Link já usado", "Este link já foi usado.");
    }

    public static LinkInvalidoException vencido() {
        return new LinkInvalidoException(HttpStatus.GONE, "Link vencido", "Este link venceu. Peça outro.");
    }
}
