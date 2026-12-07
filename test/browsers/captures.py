# Revue visuelle : captures de toutes les pages (démo :3456, boutique :3460), mobile + ordi,
# avec contrôles automatiques (débordement, images cassées, alt, h1, erreurs, petites cibles).
# Les captures vont dans /tmp/shots/.
# Captures de toutes les pages, mobile + ordi, avec contrôles automatiques :
# débordement horizontal, images cassées, erreurs console, cibles tactiles trop petites.
import sys, time, json
from playwright.sync_api import sync_playwright

SITES = {
  "boutique": ("http://localhost:3460", ["/", "/produits", "/produits?categorie=internet", "/produits/iphone-16",
               "/produits/samsung-a55", "/panier", "/cgv", "/retractation", "/mentions-legales", "/confidentialite", "/page-inexistante"]),
  "demo": ("http://localhost:3456", ["/", "/a-propos", "/javascript", "/blog/bonjour", "/docs/a/b", "/page-inexistante"]),
}
import os; os.makedirs("/tmp/shots", exist_ok=True)
rapport = []
with sync_playwright() as p:
  b = p.chromium.launch()
  for site, (base, pages) in SITES.items():
    for vp_name, vp in [("mobile", {"width": 390, "height": 844}), ("ordi", {"width": 1280, "height": 900})]:
      ctx = b.new_context(viewport=vp, bypass_csp=False)
      pg = ctx.new_page()
      errs = []
      pg.on("console", lambda m: m.type == "error" and errs.append(m.text))
      pg.on("pageerror", lambda e: errs.append(str(e)))
      for path in pages:
        errs.clear()
        pg.goto(base + path); pg.wait_for_load_state("networkidle")
        name = f"{site}-{vp_name}-{path.strip('/').replace('/', '_').replace('?', '_').replace('=', '-') or 'accueil'}"
        pg.screenshot(path=f"/tmp/shots/{name}.png", full_page=True)
        checks = pg.evaluate("""() => {
          const over = document.documentElement.scrollWidth > innerWidth + 1;
          const broken = [...document.images].filter(i => i.complete && i.naturalWidth === 0).map(i => i.currentSrc || i.src);
          const small = [...document.querySelectorAll('a, button, input, select')].filter(e => {
            const r = e.getBoundingClientRect(); return r.width > 0 && (r.height < 24 || r.width < 24);
          }).map(e => (e.textContent || e.name || e.tagName).trim().slice(0, 30));
          const noAlt = [...document.images].filter(i => !i.hasAttribute('alt')).length;
          const h1 = document.querySelectorAll('h1').length;
          return { over, broken, small: [...new Set(small)], noAlt, h1, title: document.title };
        }""")
        rapport.append({"page": name, **checks, "erreurs": list(errs)})
      ctx.close()
  b.close()
for r in rapport:
  pb = []
  if r["over"]: pb.append("DÉBORDEMENT horizontal")
  if r["broken"]: pb.append(f"images cassées {r['broken']}")
  if r["noAlt"]: pb.append(f"{r['noAlt']} img sans alt")
  if r["h1"] != 1: pb.append(f"{r['h1']} h1")
  if r["erreurs"]: pb.append(f"erreurs {r['erreurs'][:2]}")
  if r["small"]: pb.append(f"petites cibles {r['small'][:6]}")
  print(f"{'⚠' if pb else '✓'} {r['page']:45} « {r['title']} » {' | '.join(pb)}")

# Parcours : panier plein, erreur de livraison, paiement, confirmation (mobile + ordi)
with sync_playwright() as p:
  b = p.chromium.launch()
  for vp_name, vp in [("mobile", {"width": 390, "height": 844}), ("ordi", {"width": 1280, "height": 900})]:
    pg = b.new_page(viewport=vp)
    base = "http://localhost:3460"
    pg.goto(base + "/produits/iphone-16"); pg.click("button:has-text('Ajouter au panier')"); pg.wait_for_url("**/panier")
    pg.goto(base + "/produits/coque-iphone"); pg.fill("#quantite", "2"); pg.click("button:has-text('Ajouter au panier')"); pg.wait_for_url("**/panier")
    pg.wait_for_load_state("networkidle")
    pg.screenshot(path=f"/tmp/shots/flux-{vp_name}-1-panier.png", full_page=True)
    pg.click("text=Commander"); pg.fill("#nom", "Fatima Ali"); pg.fill("#email", "fatima@"); pg.fill("#telephone", "0639 12 34 56")
    pg.fill("#adresse", "5 rue du Marché"); pg.select_option("#commune", "Mamoudzou"); time.sleep(1.6)
    pg.click("button:has-text('Continuer')"); pg.wait_for_selector(".erreur")
    pg.screenshot(path=f"/tmp/shots/flux-{vp_name}-2-livraison-erreur.png", full_page=True)
    pg.fill("#email", "fatima@exemple.yt"); pg.click("button:has-text('Continuer')"); pg.wait_for_selector("h1:has-text('Paiement')")
    pg.screenshot(path=f"/tmp/shots/flux-{vp_name}-3-paiement.png", full_page=True)
    time.sleep(1.6); pg.click("button:has-text('Payer')"); pg.wait_for_selector("[data-testid=confirmation]")
    pg.screenshot(path=f"/tmp/shots/flux-{vp_name}-4-confirmation.png", full_page=True)
    print(f"✓ parcours {vp_name} capturé")
    pg.close()
  b.close()
