package io.github.igorpacheco1.guarda.conta;

import java.util.Set;

/**
 * O que a pessoa escolheu no "Adicionar ao calendário" (#304, ADR-0040).
 *
 * @param tipos         quais contas entram: a pagar, a receber ou as duas
 * @param valorNoTitulo {@code false} tira o valor do título (a agenda costuma aparecer na tela bloqueada)
 * @param detalhes      põe a categoria e as parcelas na descrição do evento
 * @param nome          o nome do calendário; vazio usa o padrão
 */
public record OpcoesDoCalendario(Set<TipoDeConta> tipos, boolean valorNoTitulo, boolean detalhes, String nome) {
}
