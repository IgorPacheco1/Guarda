package io.github.igorpacheco1.guarda.importacao;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.UUID;

/**
 * O identificador externo de um lançamento importado (coluna {@code transacao.id_externo}, V11,
 * #272, ADR-0038): um hash SHA-256 do que identifica o lançamento no banco.
 *
 * <p>Por que um hash, e não o identificador do banco: no OFX, o lançamento só é único junto com o
 * banco e a conta ({@code BANKID}, {@code ACCTID} e {@code FITID}), e o número da conta não pode
 * ficar gravado. O hash é sempre o mesmo para as mesmas partes, então reconhece a reimportação,
 * mas não deixa voltar às partes.
 *
 * <p>A pessoa entra no cálculo: o mesmo extrato importado por duas pessoas dá dois valores
 * diferentes, e quem visse o banco não conseguiria ligar os lançamentos de uma ao da outra.
 */
public final class IdExterno {

    /**
     * Separa as partes antes do hash (o caractere "separador de unidade" do ASCII, que não aparece
     * em extratos). Sem ele, {@code "12" + "3"} e {@code "1" + "23"} dariam o mesmo texto.
     */
    private static final String SEPARADOR = "\u001F";

    private IdExterno() {
    }

    /**
     * O hash, em 64 caracteres hexadecimais minúsculos (o formato que a V11 aceita).
     *
     * @param usuarioId quem está importando
     * @param origem    de onde veio o lançamento, como {@code "ofx"} ou {@code "nubank-conta"}
     * @param partes    o que identifica o lançamento na origem (por exemplo, banco, conta e FITID)
     */
    public static String calcular(UUID usuarioId, String origem, String... partes) {
        StringBuilder texto = new StringBuilder(exigir(usuarioId == null ? null : usuarioId.toString()))
                .append(SEPARADOR).append(exigir(origem));
        if (partes.length == 0) {
            throw new IllegalArgumentException("O id externo precisa de ao menos uma parte.");
        }
        for (String parte : partes) {
            texto.append(SEPARADOR).append(exigir(parte));
        }
        return HexFormat.of().formatHex(sha256().digest(texto.toString().getBytes(StandardCharsets.UTF_8)));
    }

    /** Parte vazia deixaria dois lançamentos diferentes com o mesmo hash: melhor recusar. */
    private static String exigir(String parte) {
        if (parte == null || parte.isBlank()) {
            throw new IllegalArgumentException("Parte do id externo vazia.");
        }
        return parte.strip();
    }

    private static MessageDigest sha256() {
        try {
            return MessageDigest.getInstance("SHA-256");
        } catch (NoSuchAlgorithmException e) {
            // Todo Java tem SHA-256 (é obrigatório pela especificação): não acontece.
            throw new IllegalStateException(e);
        }
    }
}
