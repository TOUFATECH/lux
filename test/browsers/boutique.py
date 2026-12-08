# Parcours d'achat de test/fixtures/boutique dans un vrai navigateur (Chrome via Playwright).
# Serveur : node bin/lux.js build test/fixtures/boutique && node bin/lux.js start test/fixtures/boutique --port 3460
import sys, time
from playwright.sync_api import sync_playwright

import os
B = os.environ.get("LUX_URL", "http://localhost:3460")
NAVIGATEURS = sys.argv[1:] or ["chromium"]
erreurs = []

with sync_playwright() as p:
    for nav in NAVIGATEURS:
        try:
            b = getattr(p, nav).launch()
        except Exception:
            print(f"[{nav}] non installé"); continue
        for nom, vp in [("mobile", {"width": 390, "height": 844}), ("ordi", {"width": 1280, "height": 900})]:
            ctx = b.new_context(viewport=vp)
            pg = ctx.new_page()
            pg.on("console", lambda m: m.type == "error" and erreurs.append(f"{nav}/{nom}: {m.text}"))
            pg.on("pageerror", lambda e: erreurs.append(f"{nav}/{nom}: {e}"))

            pg.goto(B + "/")
            imgs = pg.locator("main img")
            imgs.first.wait_for()
            pg.wait_for_load_state("networkidle")
            src = imgs.first.evaluate("i => i.currentSrc")
            ok = imgs.first.evaluate("i => i.complete && i.naturalWidth > 0")
            fmt = "avif" if "f=avif" in src else "webp" if "f=webp" in src else "origine (sans optimiseur)"
            print(f"{nav}/{nom} accueil : image chargée={ok}, format={fmt}, largeur={src.split("w=")[1].split("&")[0] if "w=" in src else "native"}")
            if nom == "mobile": pg.screenshot(path=f"/tmp/luxtest/boutique-accueil-{nom}.png", full_page=True)

            pg.click("text=iPhone 16 128 Go")
            pg.wait_for_selector("h1:has-text('iPhone 16 128 Go')")
            pg.click("button:has-text('Ajouter au panier')")  # tout de suite : lux-delay={0}
            pg.wait_for_url("**/panier")
            pg.wait_for_selector("[data-testid=nb-panier]:has-text('1')")
            print(f"{nav}/{nom} panier : {pg.get_by_test_id('total').inner_text()} — icône : {pg.get_by_test_id('nb-panier').inner_text()} article")
            if nom == "mobile": pg.screenshot(path=f"/tmp/luxtest/boutique-panier-{nom}.png", full_page=True)

            pg.click("text=Commander")
            pg.wait_for_selector("h1:has-text('Livraison')")
            pg.fill("#nom", "Fatima Ali"); pg.fill("#email", "fatima@exemple.yt")
            pg.fill("#telephone", "0639 12 34 56"); pg.fill("#adresse", "5 rue du Marché")
            pg.select_option("#commune", "Mamoudzou")
            time.sleep(1.6)  # un humain met plus d'1,5 s à remplir ce formulaire
            pg.click("button:has-text('Continuer')")
            pg.wait_for_selector("h1:has-text('Paiement')")
            if nom == "mobile": pg.screenshot(path=f"/tmp/luxtest/boutique-paiement-{nom}.png", full_page=True)
            time.sleep(1.6)
            pg.click("button:has-text('Payer')")
            pg.wait_for_selector("[data-testid=confirmation]")
            print(f"{nav}/{nom} confirmation : {pg.get_by_test_id('confirmation').inner_text()}")
            ctx.close()
        b.close()

print("erreurs console :", erreurs or "aucune")
sys.exit(1 if erreurs else 0)
