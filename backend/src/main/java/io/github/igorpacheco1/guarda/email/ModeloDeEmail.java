package io.github.igorpacheco1.guarda.email;

import org.springframework.web.util.HtmlUtils;

import java.util.List;
import java.util.stream.Collectors;

/**
 * Monta os e-mails do Guardá, todos com a mesma cara (ADR-0043): saudação, parágrafos, um botão opcional
 * e o rodapé, em HTML e em texto puro.
 *
 * <p>O HTML é simples de propósito: estilos escritos em cada elemento, porque muitos programas de e-mail
 * ignoram o resto, e nenhuma imagem de fora, que seria bloqueada ou serviria para rastrear a pessoa. As
 * cores são as do tema claro do app.
 */
public final class ModeloDeEmail {

    private static final String RODAPE = "Este e-mail é automático e não recebe respostas.";

    private static final String HTML = """
            <!doctype html>
            <html lang="pt-BR">
            <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1">
            <title>{assunto}</title>
            </head>
            <body style="margin:0;padding:24px 12px;background:#faf9f7;color:#1d1e20;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5">
            <div style="max-width:480px;margin:0 auto;padding:24px;background:#ffffff;border:1px solid #e7e3de;border-radius:12px">
            <p style="margin:0 0 24px;font-size:20px;font-weight:bold;color:#b4501f">Guardá</p>
            {conteudo}
            </div>
            <p style="max-width:480px;margin:16px auto 0;font-size:13px;color:#55585e;text-align:center">{rodape}</p>
            </body>
            </html>
            """;

    private static final String PARAGRAFO = "<p style=\"margin:0 0 16px\">{texto}</p>";

    private static final String BOTAO = """
            <p style="margin:24px 0"><a href="{endereco}" style="display:inline-block;padding:12px 24px;background:#b4501f;color:#ffffff;font-weight:bold;text-decoration:none;border-radius:8px">{texto}</a></p>
            <p style="margin:0 0 16px;font-size:13px;color:#55585e">Se o botão não funcionar, copie este endereço no navegador:<br><span style="word-break:break-all">{endereco}</span></p>""";

    /**
     * O botão do e-mail.
     *
     * @param texto    o que ele diz, por exemplo "Confirmar meu e-mail"
     * @param endereco para onde ele leva
     */
    public record Botao(String texto, String endereco) {
    }

    private ModeloDeEmail() {
    }

    /** Um e-mail só com texto, como um aviso de que a senha mudou. */
    public static Email aviso(String para, String assunto, String nome, List<String> paragrafos) {
        return montar(para, assunto, nome, paragrafos, null, List.of());
    }

    /**
     * Um e-mail com um botão no meio.
     *
     * @param antes  parágrafos antes do botão
     * @param depois parágrafos depois do botão, como o prazo do link
     */
    public static Email comBotao(String para, String assunto, String nome, List<String> antes, Botao botao,
                                 List<String> depois) {
        return montar(para, assunto, nome, antes, botao, depois);
    }

    private static Email montar(String para, String assunto, String nome, List<String> antes, Botao botao,
                                List<String> depois) {
        // Quem criou a conta antes de o app pedir o nome (#193) não tem um.
        String saudacao = nome == null || nome.isBlank() ? "Olá!" : "Olá, " + nome.strip() + "!";

        StringBuilder texto = new StringBuilder(saudacao).append("\n\n").append(paragrafosEmTexto(antes));
        StringBuilder html = new StringBuilder(paragrafo(saudacao)).append('\n').append(paragrafosEmHtml(antes));
        if (botao != null) {
            texto.append(botao.texto()).append(":\n").append(botao.endereco()).append("\n\n");
            html.append(BOTAO
                    .replace("{endereco}", escapar(botao.endereco()))
                    .replace("{texto}", escapar(botao.texto()))).append('\n');
        }
        texto.append(paragrafosEmTexto(depois)).append("--\nGuardá\n").append(RODAPE).append('\n');
        html.append(paragrafosEmHtml(depois));

        // O conteúdo entra por último: um nome como "{rodape}" não vira parte do modelo.
        String pagina = HTML
                .replace("{assunto}", escapar(assunto))
                .replace("{rodape}", RODAPE)
                .replace("{conteudo}", html.toString().stripTrailing());
        return new Email(para, assunto, texto.toString(), pagina);
    }

    private static String paragrafosEmTexto(List<String> paragrafos) {
        return paragrafos.stream().map(paragrafo -> paragrafo + "\n\n").collect(Collectors.joining());
    }

    private static String paragrafosEmHtml(List<String> paragrafos) {
        return paragrafos.stream().map(texto -> paragrafo(texto) + "\n").collect(Collectors.joining());
    }

    private static String paragrafo(String texto) {
        return PARAGRAFO.replace("{texto}", escapar(texto));
    }

    /** O nome é escrito pela pessoa: sem isto, daria para colocar HTML (um link falso) num e-mail nosso. */
    private static String escapar(String texto) {
        return HtmlUtils.htmlEscape(texto, "UTF-8");
    }
}
