package io.github.igorpacheco1.guarda.importacao;

import org.springframework.http.HttpStatusCode;
import org.springframework.web.ErrorResponseException;

import java.util.List;

/**
 * 422: o CSV não é de um banco que o Guardá reconhece, e a pessoa ainda não indicou as colunas
 * (#274). A resposta leva as primeiras linhas do arquivo ({@code primeirasLinhas}), para a tela
 * "Indicar as colunas" mostrar o que tem em cada uma.
 */
public class CsvNaoReconhecidoException extends ErrorResponseException {

    private final transient List<List<String>> primeirasLinhas;

    public CsvNaoReconhecidoException(List<List<String>> primeirasLinhas) {
        // 422 pelo número: o nome da constante mudou entre as versões do Spring.
        super(HttpStatusCode.valueOf(422));
        this.primeirasLinhas = List.copyOf(primeirasLinhas);
        setTitle("CSV não reconhecido");
        setDetail("Não reconhecemos o formato deste CSV. Indique as colunas de data, descrição e valor.");
        getBody().setProperty("primeirasLinhas", this.primeirasLinhas);
    }

    public List<List<String>> getPrimeirasLinhas() {
        return primeirasLinhas;
    }
}
