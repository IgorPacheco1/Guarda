import { Link } from 'react-router'
import styles from './Conta.module.css'

/**
 * "Seus dados e privacidade" (#194): um texto curto sobre o que o app guarda. Desde a #340,
 * fala também da cópia para ver sem internet (ADR-0041). Desde a #217 é uma
 * tela própria (`/conta/privacidade`), com "Excluir minha conta" no fim. A política completa
 * fica em `/privacidade` (#367).
 */
export function DadosEPrivacidade() {
  return (
    <div className={styles.textoDosDetalhes}>
      <p>
        O Guardá guarda só o que você informa: seu nome, seu e-mail, a senha (de
        um jeito que nem nós conseguimos ler), suas categorias e seus
        lançamentos.
      </p>
      <p>
        Não pedimos foto, CPF nem dados de banco, e seus dados não são vendidos
        nem usados para anúncio. Neste aparelho ficam as suas preferências, os
        lançamentos que ainda não foram enviados (para lançar sem internet) e,
        com &quot;Ver sem internet&quot; ligado, uma cópia criptografada dos
        últimos 12 meses (para ver o Mês, a Busca e as Contas sem internet).
        Tudo isso é apagado quando você sai.
      </p>
      <p>
        Ao criar a conta e ao pedir uma senha nova, o Cloudflare confere se quem
        está pedindo é uma pessoa, e não um robô. Para isso, ele recebe dados do
        navegador e o endereço de internet, mas não o que você digita.
      </p>
      <p>
        Este é o resumo. O texto completo está na{' '}
        <Link to="/privacidade" className={styles.linkNoTexto}>
          Política de privacidade
        </Link>
        .
      </p>
      <p>Excluir a conta apaga tudo de uma vez, sem volta.</p>
    </div>
  )
}
