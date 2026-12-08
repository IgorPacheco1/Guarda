package io.github.igorpacheco1.guarda.conta;

import org.springframework.http.HttpStatus;
import org.springframework.web.ErrorResponseException;

/** 404: o vencimento pedido não tem pagamento para desfazer (nunca foi pago, ou já foi desfeito). */
public class PagamentoNaoEncontradoException extends ErrorResponseException {

    public PagamentoNaoEncontradoException() {
        super(HttpStatus.NOT_FOUND);
        setTitle("Pagamento não encontrado");
        setDetail("Este vencimento não tem pagamento para desfazer.");
    }
}
