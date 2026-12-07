package io.github.igorpacheco1.guarda.importacao;

/**
 * As colunas de um CSV que o Guardá não reconhece, indicadas pela pessoa na tela "Indicar as
 * colunas" (#274, #277). As posições começam em 0 (a primeira coluna é a 0). A data é reconhecida
 * sozinha ({@code dd/MM/aaaa}, {@code aaaa-MM-dd}...).
 *
 * @param despesaNegativa {@code true} quando a despesa vem com sinal de menos (o comum nas contas);
 *                        {@code false} quando vem positiva (o comum nas faturas de cartão)
 */
public record ColunasIndicadas(int data, int descricao, int valor, boolean despesaNegativa) {

    public ColunasIndicadas {
        if (data < 0 || descricao < 0 || valor < 0) {
            throw new ExtratoInvalidoException("As colunas indicadas precisam ser 0 ou mais.");
        }
        if (data == valor || data == descricao || descricao == valor) {
            throw new ExtratoInvalidoException("Data, descrição e valor precisam ser colunas diferentes.");
        }
    }
}
