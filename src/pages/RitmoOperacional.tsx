/** Embute a página original "Ritmo Operacional" (server/views/ritmo.html)
 * via iframe -- ver ControleGeral.tsx para a mesma lógica. */
export default function RitmoOperacional() {
  return (
    <iframe
      src="/paginas/ritmo-operacional"
      title="Ritmo Operacional"
      style={{ width: "100%", flex: 1, border: "none", display: "block" }}
      allow="fullscreen"
      allowFullScreen
    />
  );
}
