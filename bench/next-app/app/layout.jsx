import "./globals.css";
export const metadata = { title: { template: "%s | LUX", default: "LUX — démo" }, description: "Appli d'exemple." };
export default function RootLayout({ children }) {
  return (<html lang="fr"><body>
    <header><strong>LUX</strong><nav><a href="/">Accueil</a> · <a href="/blog/bonjour">Blog</a></nav></header>
    <main>{children}</main><footer>Propulsé par LUX — TOUFATECH</footer>
  </body></html>);
}
