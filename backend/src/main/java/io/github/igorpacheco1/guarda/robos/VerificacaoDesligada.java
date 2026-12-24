package io.github.igorpacheco1.guarda.robos;

import java.util.Optional;

/** Deixa todos passarem. Só no desenvolvimento e nos testes: nenhum serviço de fora é chamado. */
class VerificacaoDesligada implements VerificacaoDeRobos {

    @Override
    public Optional<String> chaveDoSite() {
        return Optional.empty();
    }

    @Override
    public void exigirPessoa(String prova) {
        // Desligada: nada a conferir.
    }
}
