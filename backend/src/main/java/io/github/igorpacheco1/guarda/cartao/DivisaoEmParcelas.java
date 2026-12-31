package io.github.igorpacheco1.guarda.cartao;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Divide o valor de uma compra em parcelas, sem perder nem criar centavos (ADR-0045).
 *
 * <p>Todas as parcelas são iguais, arredondadas para baixo, e os centavos que sobram vão na primeira:
 * R$ 100,00 em 3x dá 33,34 + 33,33 + 33,33. A soma é sempre o valor da compra.
 */
public final class DivisaoEmParcelas {

    private DivisaoEmParcelas() {
    }

    public static List<BigDecimal> dividir(BigDecimal valor, int parcelas) {
        BigDecimal cada = valor.divide(BigDecimal.valueOf(parcelas), 2, RoundingMode.DOWN);
        BigDecimal primeira = valor.subtract(cada.multiply(BigDecimal.valueOf(parcelas - 1L)));
        List<BigDecimal> valores = new ArrayList<>(Collections.nCopies(parcelas, cada));
        valores.set(0, primeira.setScale(2, RoundingMode.UNNECESSARY));
        return valores;
    }
}
