# Test navigateur de LUX sur Chrome, Firefox et Safari (WebKit).
# Sur ton PC : pip install playwright && python3 -m playwright install
# puis, avec le serveur d'exemple lancé sur le port 3456 :
#   python3 test/browsers/navigateur.py                    → les 3 navigateurs
#   python3 test/browsers/navigateur.py firefox webkit     → seulement ceux-là
import sys
from playwright.sync_api import sync_playwright
B = "http://localhost:3456"
NAVIGATEURS = sys.argv[1:] or ["chromium", "firefox", "webkit"]
errs = []
with sync_playwright() as p:
  for nav in NAVIGATEURS:
    try:
        b = getattr(p, nav).launch()
    except Exception as e:
        print(f"[{nav}] non installé ici : lance « python3 -m playwright install {nav} »"); continue
    print(f"=== {nav} ===")
    for name, vp in [("mobile", {"width": 390, "height": 844}), ("ordi", {"width": 1280, "height": 900})]:
        pg = b.new_page(viewport=vp)
        pg.on("console", lambda m: m.type == "error" and "422" not in m.text and errs.append(m.text))
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(B + "/")
        pg.wait_for_selector("lux-island[data-mounted]")
        pg.get_by_label("Augmenter").click(); pg.get_by_label("Augmenter").click(); pg.get_by_label("Diminuer").click()
        print(name, "compteur:", pg.get_by_test_id("count").inner_text(), "| texte:", pg.locator("lux-island p").first.inner_text())
        pg.fill("#nom", "Ali")
        pg.click("button[type=submit]")
        pg.wait_for_selector("[data-testid=reponse]:has-text('Merci')")
        print(name, "formulaire:", pg.get_by_test_id("reponse").inner_text())
        pg.fill("#nom", "")
        pg.click("button[type=submit]")
        pg.wait_for_selector("[data-testid=reponse]:has-text('obligatoire')")
        print(name, "validation:", pg.get_by_test_id("reponse").inner_text())
        pg.screenshot(path=f"/tmp/luxtest/{name}.png", full_page=True)
        # Formulaire sans JS (action) + page JavaScript
        pg.goto(B + "/a-propos"); pg.wait_for_timeout(1600)
        pg.fill("#email", "test@toufatech.com"); pg.click("text=S'inscrire")
        pg.wait_for_selector("[data-testid=action]")
        print(name, "action:", pg.get_by_test_id("action").inner_text())
        pg.goto(B + "/javascript"); pg.wait_for_selector("lux-island[data-mounted]")
        h1 = pg.get_by_test_id("heure").inner_text(); pg.wait_for_timeout(1100)
        print(name, "page .jsx, horloge qui tourne:", h1 != pg.get_by_test_id("heure").inner_text())
        pg.close()
    b.close()
print("erreurs console:", errs or "aucune")
if errs: sys.exit(1)
