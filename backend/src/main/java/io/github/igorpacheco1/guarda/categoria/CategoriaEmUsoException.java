package io.github.igorpacheco1.guarda.categoria;

import org.springframework.http.HttpStatus;
import org.springframework.web.ErrorResponseException;

/**
 * 409: a categoria ainda tem lançamentos ou contas (#302), então não pode ser excluída (FKs com
 * ON DELETE RESTRICT). Apagá-la deixaria o histórico e as contas sem classificação.
 */
public class CategoriaEmUsoException extends ErrorResponseException {

    public CategoriaEmUsoException() {
        super(HttpStatus.CONFLICT);
        setTitle("Categoria em uso");
        setDetail("A categoria tem lançamentos ou contas e não pode ser excluída.");
    }
}
