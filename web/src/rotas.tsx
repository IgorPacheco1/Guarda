import { createBrowserRouter, type RouteObject } from 'react-router'
import { Layout } from './layout/Layout.tsx'
import { AdicionarAoCalendarioPagina } from './paginas/AdicionarAoCalendarioPagina.tsx'
import { AparelhoPagina } from './paginas/AparelhoPagina.tsx'
import { ApresentacaoPagina } from './paginas/ApresentacaoPagina.tsx'
import { BuscarPagina } from './paginas/BuscarPagina.tsx'
import { CartoesPagina } from './paginas/CartoesPagina.tsx'
import { CategoriasPagina } from './paginas/CategoriasPagina.tsx'
import { ComoBaixarExtratoPagina } from './paginas/ComoBaixarExtratoPagina.tsx'
import { ConfiraSeuEmailPagina } from './paginas/ConfiraSeuEmailPagina.tsx'
import { ConfirmarEmailPagina } from './paginas/ConfirmarEmailPagina.tsx'
import { ContaPagina } from './paginas/ContaPagina.tsx'
import { ContasPagina } from './paginas/ContasPagina.tsx'
import { CriarContaPagina } from './paginas/CriarContaPagina.tsx'
import { EditarLancamentoPagina } from './paginas/EditarLancamentoPagina.tsx'
import { EntrarPagina } from './paginas/EntrarPagina.tsx'
import { EsqueciASenhaPagina } from './paginas/EsqueciASenhaPagina.tsx'
import { ExportarPagina } from './paginas/ExportarPagina.tsx'
import { FaturaPagina } from './paginas/FaturaPagina.tsx'
import { FormularioDeCartaoPagina } from './paginas/FormularioDeCartaoPagina.tsx'
import { FormularioDeContaPagina } from './paginas/FormularioDeContaPagina.tsx'
import { FormularioDeMetaPagina } from './paginas/FormularioDeMetaPagina.tsx'
import { FuncoesPagina } from './paginas/FuncoesPagina.tsx'
import { ImportarPagina } from './paginas/ImportarPagina.tsx'
import { LancarPagina } from './paginas/LancarPagina.tsx'
import { MesPagina } from './paginas/MesPagina.tsx'
import { MetaPagina } from './paginas/MetaPagina.tsx'
import { NovaSenhaPagina } from './paginas/NovaSenhaPagina.tsx'
import { PaginaNaoEncontrada } from './paginas/PaginaNaoEncontrada.tsx'
import { PlanejarPagina } from './paginas/PlanejarPagina.tsx'
import { PoliticaDePrivacidadePagina } from './paginas/PoliticaDePrivacidadePagina.tsx'
import { PrivacidadePagina } from './paginas/PrivacidadePagina.tsx'
import { TermosDeUsoPagina } from './paginas/TermosDeUsoPagina.tsx'
import { TrocarSenhaPagina } from './paginas/TrocarSenhaPagina.tsx'
import { VisaoGeralPagina } from './paginas/VisaoGeralPagina.tsx'
import { RotaProtegida } from './sessao/RotaProtegida.tsx'

/**
 * Mapa de endereços do app. As telas de antes do login (entrar, criar conta, confirmar o e-mail, senha nova) ficam de fora; as outras
 * ficam atrás da RotaProtegida (só quem está logado vê) e dentro do Layout, que desenha a
 * navegação inferior; o conteúdo de cada uma aparece no lugar do <Outlet /> do Layout (ADR-0027).
 *
 * A tela inicial ("/") é a de lançamento: registrar um gasto é a ação principal do app.
 * Decisão provisória da #26, a revisar.
 *
 * As rotas ficam separadas do roteador para os testes montarem o app num endereço qualquer
 * (src/testes/renderizar.tsx).
 */
export const rotas: RouteObject[] = [
  { path: '/entrar', element: <EntrarPagina /> },
  { path: '/criar-conta', element: <CriarContaPagina /> },
  { path: '/confira-seu-email', element: <ConfiraSeuEmailPagina /> },
  // /confirmar-email e /nova-senha vão nos e-mails (pacote auth do backend): mudou aqui, muda lá.
  { path: '/confirmar-email', element: <ConfirmarEmailPagina /> },
  { path: '/esqueci-a-senha', element: <EsqueciASenhaPagina /> },
  { path: '/nova-senha', element: <NovaSenhaPagina /> },
  // Abrem com ou sem login (#367).
  { path: '/privacidade', element: <PoliticaDePrivacidadePagina /> },
  { path: '/termos', element: <TermosDeUsoPagina /> },
  // Tela cheia, sem a navegação (#433).
  {
    path: '/apresentacao',
    element: (
      <RotaProtegida semApresentacao>
        <ApresentacaoPagina />
      </RotaProtegida>
    ),
  },
  {
    path: '/',
    element: (
      <RotaProtegida>
        <Layout />
      </RotaProtegida>
    ),
    children: [
      { index: true, element: <LancarPagina /> },
      { path: 'mes', element: <MesPagina /> },
      { path: 'visao-geral', element: <VisaoGeralPagina /> },
      { path: 'planejar', element: <PlanejarPagina /> },
      { path: 'planejar/metas/nova', element: <FormularioDeMetaPagina /> },
      { path: 'planejar/metas/:id', element: <MetaPagina /> },
      {
        path: 'planejar/metas/:id/editar',
        element: <FormularioDeMetaPagina />,
      },
      { path: 'buscar', element: <BuscarPagina /> },
      { path: 'categorias', element: <CategoriasPagina /> },
      { path: 'conta', element: <ContaPagina /> },
      { path: 'conta/senha', element: <TrocarSenhaPagina /> },
      { path: 'conta/privacidade', element: <PrivacidadePagina /> },
      { path: 'conta/funcoes', element: <FuncoesPagina /> },
      { path: 'conta/exportar', element: <ExportarPagina /> },
      { path: 'conta/importar', element: <ImportarPagina /> },
      {
        path: 'conta/importar/como-baixar',
        element: <ComoBaixarExtratoPagina />,
      },
      { path: 'conta/aparelho', element: <AparelhoPagina /> },
      { path: 'lancamentos/:id', element: <EditarLancamentoPagina /> },
      { path: 'contas', element: <ContasPagina /> },
      { path: 'contas/nova', element: <FormularioDeContaPagina /> },
      { path: 'contas/calendario', element: <AdicionarAoCalendarioPagina /> },
      { path: 'contas/:id', element: <FormularioDeContaPagina /> },
      { path: 'cartoes', element: <CartoesPagina /> },
      { path: 'cartoes/novo', element: <FormularioDeCartaoPagina /> },
      { path: 'cartoes/:id', element: <FaturaPagina /> },
      { path: 'cartoes/:id/editar', element: <FormularioDeCartaoPagina /> },
      { path: '*', element: <PaginaNaoEncontrada /> },
    ],
  },
]

/**
 * Roteador do app de verdade, que lê o endereço da barra do navegador. `basename`: o app pode
 * estar numa subpasta (a demonstração no GitHub Pages fica em /Guarda/, #162); no app normal
 * é a raiz.
 */
export const roteador = createBrowserRouter(rotas, {
  basename: import.meta.env.BASE_URL.replace(/\/$/, '') || '/',
})
