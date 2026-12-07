package io.github.igorpacheco1.guarda.importacao;

import java.util.List;

/**
 * O resultado de ler um extrato (#273): os lançamentos, na ordem do arquivo, e o nome da origem
 * para a tela de revisão mostrar ("OFX do banco 0260", "Nubank, conta").
 */
public record ExtratoLido(String origem, List<LancamentoLido> lancamentos) {
}
