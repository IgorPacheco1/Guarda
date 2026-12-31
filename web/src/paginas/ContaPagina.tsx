import {
  CalendarClock,
  Compass,
  CreditCard,
  Download,
  FileText,
  HardDrive,
  Info,
  KeyRound,
  Scale,
  ShieldCheck,
  Upload,
} from 'lucide-react'
import type { Usuario } from '../api/tipos.ts'
import { CabecalhoPagina } from '../componentes/CabecalhoPagina.tsx'
import { CartaoDoPerfil } from '../conta/CartaoDoPerfil.tsx'
import styles from '../conta/Conta.module.css'
import { EstatisticasDoPerfil } from '../conta/EstatisticasDoPerfil.tsx'
import { LinhaDaConta } from '../conta/LinhaDaConta.tsx'
import { Preferencias } from '../conta/Preferencias.tsx'
import { SairDaConta } from '../conta/SairDaConta.tsx'
import { useEstatisticas } from '../conta/useEstatisticas.ts'
import { useSessao } from '../sessao/useSessao.ts'

/**
 * "Conta" como perfil (#194), no layout do protótipo (#217): o cartão com avatar, nome e e-mail,
 * os números da pessoa, listas com ícones (preferências do aparelho, segurança e privacidade,
 * sobre o app) e o botão de sair. Excluir a conta fica dentro de "Seus dados e privacidade".
 */
export function ContaPagina() {
  const { estado, atualizarUsuario } = useSessao()
  // A rota é protegida, então aqui sempre há alguém; a conferência é para o TypeScript.
  if (estado.situacao !== 'logado') return null

  return (
    <>
      <CabecalhoPagina titulo="Conta" />
      <div className={styles.conta}>
        {estado.confirmada ? (
          <PerfilConfirmado
            aoMudar={atualizarUsuario}
            usuario={estado.usuario}
          />
        ) : (
          <>
            <CartaoDoPerfil
              usuario={estado.usuario}
              podeEditar={false}
              aoMudar={atualizarUsuario}
            />
            {/* Enquanto a conferência ao abrir está no caminho (#326), não há o que avisar. */}
            {!estado.conferindo && (
              <p className={styles.texto} role="status">
                Sem conexão: sua sessão será conferida quando a internet voltar.
                Os lançamentos ficam guardados no aparelho até lá.
              </p>
            )}
          </>
        )}

        {/* Contas a pagar e a receber (#305): pedem internet, e a própria tela avisa se faltar. */}
        <section className={styles.lista} aria-label="Contas">
          <LinhaDaConta
            icone={CalendarClock}
            cor="laranja"
            titulo="Contas a pagar e a receber"
            subtitulo="Aluguel, internet, salário e o que mais vencer"
            para="/contas"
          />
          {/* Cartões de crédito (#406, ADR-0045). */}
          <LinhaDaConta
            icone={CreditCard}
            cor="roxo"
            titulo="Cartões de crédito"
            subtitulo="Faturas, datas e limite"
            para="/cartoes"
          />
        </section>

        {/* Trazer o extrato do banco (#277) e levar os dados para fora (#269). */}
        <section className={styles.grupo} aria-labelledby="secao-seus-dados">
          <h2 id="secao-seus-dados" className={styles.tituloDoGrupo}>
            Seus dados
          </h2>
          <div className={styles.lista}>
            <LinhaDaConta
              icone={Upload}
              cor="turquesa"
              titulo="Importar extrato"
              subtitulo="OFX de qualquer banco ou CSV do Nubank"
              para="/conta/importar"
            />
            <LinhaDaConta
              icone={Download}
              cor="anil"
              titulo="Exportar meus dados"
              subtitulo="Tudo em planilha, num arquivo .zip"
              para="/conta/exportar"
            />
            {/* A cópia para ver sem internet (#340, ADR-0041). */}
            <LinhaDaConta
              icone={HardDrive}
              cor="laranja"
              titulo="Dados neste aparelho"
              subtitulo="Ver sem internet e o que fica guardado aqui"
              para="/conta/aparelho"
            />
          </div>
        </section>

        {/* Preferências são só do aparelho: funcionam até sem conexão (#195). */}
        <Preferencias />

        <section className={styles.grupo} aria-labelledby="secao-seguranca">
          <h2 id="secao-seguranca" className={styles.tituloDoGrupo}>
            Segurança e privacidade
          </h2>
          <div className={styles.lista}>
            {/* Trocar a senha fala com o servidor: só com a sessão confirmada. */}
            {estado.confirmada && (
              <LinhaDaConta
                icone={KeyRound}
                cor="azul"
                titulo="Trocar senha"
                para="/conta/senha"
              />
            )}
            <LinhaDaConta
              icone={ShieldCheck}
              cor="verde"
              titulo="Seus dados e privacidade"
              subtitulo="Como o app protege suas finanças"
              para="/conta/privacidade"
            />
          </div>
        </section>

        <section className={styles.lista} aria-label="Sobre o Guardá">
          <LinhaDaConta
            icone={Compass}
            cor="laranja"
            titulo="O que o Guardá faz"
            subtitulo="Todas as funções, num lugar só"
            para="/conta/funcoes"
          />
          <LinhaDaConta
            icone={Scale}
            cor="roxo"
            titulo="Política de privacidade"
            subtitulo="Quais dados guardamos, para quê e por quanto tempo"
            para="/privacidade"
          />
          <LinhaDaConta
            icone={FileText}
            cor="turquesa"
            titulo="Termos de uso"
            para="/termos"
          />
          <LinhaDaConta
            icone={Info}
            cor="cinza"
            titulo="Sobre o Guardá"
            subtitulo={`Versão ${__VERSAO_DO_APP__}`}
          />
        </section>

        <SairDaConta />
      </div>
    </>
  )
}

/** A parte que fala com o servidor: o perfil editável e as estatísticas. */
function PerfilConfirmado({
  usuario,
  aoMudar,
}: {
  usuario: Usuario
  aoMudar: (usuario: Usuario) => void
}) {
  const estatisticas = useEstatisticas()
  return (
    <>
      <CartaoDoPerfil
        usuario={usuario}
        desde={
          estatisticas.dados.situacao === 'pronto'
            ? estatisticas.dados.estatisticas.desde
            : undefined
        }
        podeEditar
        aoMudar={aoMudar}
      />
      <EstatisticasDoPerfil
        dados={estatisticas.dados}
        aoTentarDeNovo={estatisticas.tentarDeNovo}
      />
    </>
  )
}
