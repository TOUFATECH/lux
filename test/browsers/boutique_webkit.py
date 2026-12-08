# Parcours d'achat de test/fixtures/boutique dans WebKit (moteur de Safari), via Selenium.
# xvfb-run -a python3 test/browsers/boutique_webkit.py   (serveur boutique sur le port 3460)
import time
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait, Select
from selenium.webdriver.support import expected_conditions as EC

import os
B = os.environ.get("LUX_URL", "http://localhost:3460")
opts = webdriver.WebKitGTKOptions(); opts.add_argument("--automation")
d = webdriver.WebKitGTK(options=opts); w = WebDriverWait(d, 10)
try:
    d.set_window_size(390, 844)
    d.get(B + "/")
    d.execute_script("window.__err=[];addEventListener('error',e=>__err.push(e.message));document.addEventListener('securitypolicyviolation',e=>__err.push('CSP '+e.violatedDirective))")
    img = w.until(EC.presence_of_element_located((By.CSS_SELECTOR, "main img")))
    w.until(lambda _: d.execute_script("return arguments[0].complete && arguments[0].naturalWidth>0", img))
    src = d.execute_script("return arguments[0].currentSrc", img)
    print("  ✓ accueil, image :", "avif" if "f=avif" in src else "webp" if "f=webp" in src else "origine (sans optimiseur)")
    errs = d.execute_script("return window.__err")
    titre = d.find_element(By.XPATH, "//h3[normalize-space()='iPhone 16 128 Go']")
    d.execute_script("arguments[0].scrollIntoView({block:'center'})", titre)
    titre.click()
    w.until(EC.text_to_be_present_in_element((By.TAG_NAME, "h1"), "iPhone 16 128 Go"))
    d.find_element(By.XPATH, "//button[contains(.,'Ajouter au panier')]").click()
    w.until(EC.url_contains("/panier"))
    w.until(EC.text_to_be_present_in_element((By.CSS_SELECTOR, "[data-testid=nb-panier]"), "1"))
    print("  ✓ panier :", d.find_element(By.CSS_SELECTOR, "[data-testid=total]").text, "— icône 1 article (cookie OK)")
    d.find_element(By.LINK_TEXT, "Commander").click()
    w.until(EC.text_to_be_present_in_element((By.TAG_NAME, "h1"), "Livraison"))
    for k, v in [("nom", "Fatima Ali"), ("email", "fatima@exemple.yt"), ("telephone", "0639 12 34 56"), ("adresse", "5 rue du Marché")]:
        d.find_element(By.ID, k).send_keys(v)
    Select(d.find_element(By.ID, "commune")).select_by_visible_text("Mamoudzou")
    time.sleep(1.6)
    d.find_element(By.XPATH, "//button[contains(.,'Continuer')]").click()
    w.until(EC.text_to_be_present_in_element((By.TAG_NAME, "h1"), "Paiement"))
    time.sleep(1.6)
    d.find_element(By.XPATH, "//button[contains(.,'Payer')]").click()
    w.until(EC.presence_of_element_located((By.CSS_SELECTOR, "[data-testid=confirmation]")))
    print("  ✓", d.find_element(By.CSS_SELECTOR, "[data-testid=confirmation]").text)
    print("Erreurs JS / CSP :", errs or "aucune")
finally:
    d.quit()
