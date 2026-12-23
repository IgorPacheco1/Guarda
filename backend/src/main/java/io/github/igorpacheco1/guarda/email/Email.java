package io.github.igorpacheco1.guarda.email;

/**
 * Um e-mail pronto para enviar, nas duas versões: HTML e texto puro, para quem não vê HTML. Montado
 * pelo {@link ModeloDeEmail}.
 *
 * @param para    endereço de quem recebe
 * @param assunto título do e-mail; aparece no log, então nunca leva dado pessoal nem link
 * @param texto   conteúdo em texto puro
 * @param html    o mesmo conteúdo em HTML
 */
public record Email(String para, String assunto, String texto, String html) {

    /** Sem o endereço nem o conteúdo, que pode ter um link secreto, para nunca irem parar no log. */
    @Override
    public String toString() {
        return "Email[assunto=" + assunto + "]";
    }
}
