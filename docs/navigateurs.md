# Navigateurs compatibles

Le JavaScript des îlots est compilé pour **Safari 15+ (iPhone iOS 15 et plus récents), Firefox 78+, Chrome et Edge 88+**.
Les fonctions récentes (navigation instantanée, préchargement) sont simplement ignorées par les navigateurs qui ne les connaissent pas : la page marche normalement, juste sans l'accélération.

| Navigateur | Testé | Résultat |
|---|---|---|
| Chrome / Edge (Chromium), mobile et ordi | ✅ Playwright | Tout passe, aucune erreur JS ni CSP |
| Safari (moteur WebKit 2.52) | ✅ WebKitGTK + Selenium | Tout passe, aucune erreur JS ni CSP |
| Firefox | ⚠️ Pas encore testé en vrai (téléchargement bloqué dans l'environnement de test) | À lancer sur ton PC avec la commande ci-dessous |

Le test couvre : compteur, formulaire vers l'API, action sans JavaScript, honeypot invisible, page `.jsx`, navigation et bouton retour, page 404, affichage mobile sans débordement.

```bash
# Sur ton PC, avec le serveur d'exemple lancé :
npm run build && node bin/lux.js dev test/fixtures/demo --port 3456
pip install playwright && python3 -m playwright install
python3 test/browsers/navigateur.py                 # Chrome + Firefox + Safari (WebKit)
xvfb-run -a python3 test/browsers/webkit.py         # Linux : WebKitGTK via Selenium
```

En mode `lux dev`, les limites par route (`rateLimit`) sont relâchées pour que tu puisses tester tes formulaires à volonté. Elles s'appliquent normalement en production.
