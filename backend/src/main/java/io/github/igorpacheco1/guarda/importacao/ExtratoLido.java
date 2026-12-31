package io.github.igorpacheco1.guarda.importacao;

import java.util.List;

/**
 * O resultado de ler um extrato (#273): os lançamentos, na ordem do arquivo, o nome da origem
 * para a tela de revisão mostrar ("OFX do banco 0260", "Nubank, conta") e se ele é da conta ou do cartão.
 */
public record ExtratoLido(String origem, Tipo tipo, List<LancamentoLido> lancamentos) {

    /** O que o próprio arquivo diz que é (#410). */
    public enum Tipo {
        CONTA,
        CARTAO,
        /** O arquivo não diz: um CSV com as colunas indicadas pela pessoa, por exemplo. */
        DESCONHECIDO
    }
}
