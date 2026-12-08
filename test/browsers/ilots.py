# Îlots dans un vrai navigateur : <For> (liste à clés, focus gardé), <Show>, model.
# Serveur : node bin/lux.js build test/fixtures/ilots && node bin/lux.js start test/fixtures/ilots --port 3801
import os, sys
from playwright.sync_api import sync_playwright

B = os.environ.get("LUX_URL", "http://localhost:3801")
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(); err = []
    pg.on("pageerror", lambda e: err.append(str(e)))
    pg.goto(B + "/"); pg.wait_for_function("document.querySelector('lux-island')?.dataset.mounted")
    pg.fill("li[data-id='2'] .champ", "garde-moi"); pg.click("#ajout")
    assert pg.eval_on_selector_all("#liste li", "l=>l.map(x=>x.dataset.id)") == ["3", "1", "2"]
    pg.evaluate("document.querySelector(\"li[data-id='2'] .champ\").focus(); document.getElementById('inverse').click()")
    assert pg.evaluate("document.activeElement === document.querySelector(\"li[data-id='2'] .champ\")"), "focus perdu"
    assert pg.input_value("li[data-id='2'] .champ") == "garde-moi", "saisie perdue"
    pg.click("#vider"); assert pg.is_visible("#vide")
    pg.fill("#texte", "Bonjour"); assert pg.text_content("#echo") == "Bonjour"
    pg.click("#raz"); assert pg.input_value("#texte") == "remis"
    pg.check("#case"); assert pg.text_content("#etat") == "oui"
    assert pg.input_value("#sel") == "b"; pg.select_option("#sel", "a"); assert pg.text_content("#choix") == "a"
    assert not err, err
    print("Îlots : OK (For, Show, model)")
    b.close()
