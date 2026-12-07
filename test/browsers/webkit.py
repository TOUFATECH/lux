# Test de LUX dans WebKit (le moteur de Safari), via WebKitGTK + Selenium.
# Lancer : xvfb-run -a python3 test/browsers/webkit.py   (serveur LUX sur le port 3456)
import time
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC

B = "http://localhost:3456"
opts = webdriver.WebKitGTKOptions()
opts.add_argument("--automation")
d = webdriver.WebKitGTK(options=opts)
wait = WebDriverWait(d, 10)
ok = lambda m: print("  ✓", m)

try:
    print("Navigateur :", d.capabilities.get("browserName"), d.capabilities.get("browserVersion"))
    ua = d.execute_script("return navigator.userAgent")
    print("User-Agent :", ua)

    # Erreurs JS et violations CSP capturées dans la page
    def watch():
        d.execute_script("""
          window.__err = [];
          addEventListener('error', e => __err.push('JS: ' + e.message));
          addEventListener('unhandledrejection', e => __err.push('Promesse: ' + e.reason));
          document.addEventListener('securitypolicyviolation', e => __err.push('CSP: ' + e.violatedDirective + ' ' + e.blockedURI));
        """)

    # 1. Accueil + compteur (îlot chargé tout de suite)
    d.get(B + "/")
    watch()
    wait.until(EC.presence_of_element_located((By.CSS_SELECTOR, "lux-island[data-mounted]")))
    time.sleep(0.3)
    plus = d.find_element(By.CSS_SELECTOR, "[aria-label=Augmenter]")
    moins = d.find_element(By.CSS_SELECTOR, "[aria-label=Diminuer]")
    plus.click(); plus.click(); moins.click()
    c = d.find_element(By.CSS_SELECTOR, "[data-testid=count]").text
    assert c == "4", c
    ok(f"compteur : 3 → {c}, double = {d.find_element(By.CSS_SELECTOR, 'lux-island p').text.split('double : ')[1]}")

    # 2. Formulaire → route API (îlot chargé au repos)
    wait.until(lambda _: len(d.find_elements(By.CSS_SELECTOR, "lux-island[data-mounted]")) == 2)
    d.find_element(By.ID, "nom").send_keys("Ali")
    d.find_element(By.CSS_SELECTOR, "button[type=submit]").click()
    wait.until(EC.text_to_be_present_in_element((By.CSS_SELECTOR, "[data-testid=reponse]"), "Merci"))
    ok("formulaire → API : " + d.find_element(By.CSS_SELECTOR, "[data-testid=reponse]").text)
    errs_home = d.execute_script("return window.__err")

    # 3. Action de formulaire sans JS + LUX Shield (honeypot invisible)
    d.get(B + "/a-propos")
    watch()
    hp = d.find_element(By.NAME, "lux_website")
    assert not hp.is_displayed(), "le honeypot doit être invisible"
    ok("honeypot présent et invisible")
    time.sleep(1.7)
    d.find_element(By.ID, "email").send_keys("safari@toufatech.com")
    d.find_element(By.XPATH, "//button[contains(., \"S'inscrire\")]").click()
    wait.until(EC.presence_of_element_located((By.CSS_SELECTOR, "[data-testid=action]")))
    ok("action sans JS : " + d.find_element(By.CSS_SELECTOR, "[data-testid=action]").text)
    errs_about = d.execute_script("return window.__err")

    # 4. Page en .jsx + horloge en .js (îlot chargé quand visible)
    d.get(B + "/javascript")
    watch()
    wait.until(EC.presence_of_element_located((By.CSS_SELECTOR, "lux-island[data-mounted]")))
    h1 = d.find_element(By.CSS_SELECTOR, "[data-testid=heure]").text
    time.sleep(1.2)
    h2 = d.find_element(By.CSS_SELECTOR, "[data-testid=heure]").text
    assert h1 != h2, (h1, h2)
    ok(f"page .jsx, horloge qui tourne : {h1} → {h2}")
    errs_js = d.execute_script("return window.__err")

    # 5. Navigation par lien, 404, retour arrière
    d.get(B + "/")
    d.find_element(By.LINK_TEXT, "À propos").click()
    wait.until(EC.title_contains("À propos"))
    d.back()
    wait.until(EC.title_contains("Accueil"))
    ok("navigation par liens + bouton retour")
    d.get(B + "/page-qui-nexiste-pas")
    assert "Page introuvable" in d.title
    ok("page 404 : " + d.title)

    # 6. Affichage mobile (iPhone) : pas de débordement horizontal
    d.set_window_size(390, 844)
    d.get(B + "/")
    over = d.execute_script("return document.documentElement.scrollWidth > window.innerWidth")
    assert not over, "débordement horizontal sur mobile"
    d.save_screenshot("/tmp/luxtest/webkit-mobile.png")
    ok("affichage mobile 390 px sans débordement")

    errs = (errs_home or []) + (errs_about or []) + (errs_js or [])
    print("Erreurs JS / CSP :", errs or "aucune")
finally:
    d.quit()
