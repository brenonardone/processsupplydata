/** Embute a página original "Controle Geral GLP" (server/views/dashboard.html)
 * via iframe -- ela carrega os dados sozinha via fetch em /api/dashboard/*
 * usando o cookie de sessão já presente no navegador (mesma origem). Layout
 * e comportamento ficam idênticos ao dashboard estático original; só a
 * origem dos dados mudou.
 *
 * Sem `height` explícito de propósito: `height: 100%`/`calc(100vh - Npx)`
 * dependem de um ancestral com altura definida, e a topbar do app pode
 * quebrar em mais de uma linha (mobile) mudando de altura -- isso já
 * colapsou o iframe pra 0px numa tentativa anterior. Em vez disso,
 * `.wrap-full` é flex e o iframe é o único filho, então o "stretch" padrão
 * do flexbox (`align-items: stretch`) já estica ele pra preencher a altura
 * disponível sem precisar resolver porcentagem nenhuma. */
export default function ControleGeral() {
  return (
    <iframe
      src="/paginas/controle-geral"
      title="Controle Geral GLP"
      style={{ width: "100%", flex: 1, border: "none", display: "block" }}
      allow="fullscreen"
      allowFullScreen
    />
  );
}
