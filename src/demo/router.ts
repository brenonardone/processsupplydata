/* Demonstração offline (npm run demo): o arquivo abre direto do disco
 * (file://), onde o BrowserRouter não funciona -- o caminho da página é o do
 * arquivo. Este módulo substitui "react-router-dom" só no build da demo
 * (vite.demo.config.ts) e entrega o HashRouter no lugar do BrowserRouter
 * (rotas viram index.html#/dashboard). O resto do pacote segue igual. */
export * from "react-router-dom";
export { HashRouter as BrowserRouter } from "react-router-dom";
