package io.github.igorpacheco1.guarda.cartao;

import org.springframework.http.HttpStatus;
import org.springframework.web.ErrorResponseException;

/**
 * 409: o cartão tem compras, então não pode ser excluído (FK com ON DELETE RESTRICT). Sem ele, as
 * faturas antigas ficariam sem dono. O caminho é arquivar.
 */
public class CartaoComComprasException extends ErrorResponseException {

    public CartaoComComprasException() {
        super(HttpStatus.CONFLICT);
        setTitle("Cartão com compras");
        setDetail("Este cartão tem compras e não pode ser excluído. Arquive: ele some das escolhas, e as compras "
                + "continuam no histórico.");
    }
}
