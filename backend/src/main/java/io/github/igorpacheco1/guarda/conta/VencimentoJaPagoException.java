package io.github.igorpacheco1.guarda.conta;

import org.springframework.http.HttpStatus;
import org.springframework.web.ErrorResponseException;

/**
 * 409: o vencimento já foi pago (ou recebido). Cada vencimento gera um lançamento só (ADR-0039);
 * para pagar de novo, primeiro desfaz o pagamento.
 */
public class VencimentoJaPagoException extends ErrorResponseException {

    public VencimentoJaPagoException() {
        super(HttpStatus.CONFLICT);
        setTitle("Vencimento já pago");
        setDetail("Este vencimento já foi pago ou recebido. Desfaça o pagamento para lançar de novo.");
    }
}
