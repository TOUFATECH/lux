import time, statistics, json
from playwright.sync_api import sync_playwright

def run(url, label, throttle):
    res = []
    with sync_playwright() as p:
        b = p.chromium.launch()
        for i in range(5):
            ctx = b.new_context(bypass_csp=True, viewport={"width": 390, "height": 844})
            pg = ctx.new_page()
            cdp = ctx.new_cdp_session(pg)
            cdp.send("Network.enable")
            if throttle:
                # 4G mobile moyen : 9 Mbit/s, 60 ms de latence, processeur 4x plus lent
                cdp.send("Network.emulateNetworkConditions", {"offline": False, "latency": 60,
                    "downloadThroughput": 9e6/8, "uploadThroughput": 1.5e6/8})
                cdp.send("Emulation.setCPUThrottlingRate", {"rate": 4})
            types, sizes = {}, {"js": 0, "total": 0}
            cdp.on("Network.responseReceived", lambda e: types.__setitem__(e["requestId"], e["type"]))
            def done(e):
                sizes["total"] += e["encodedDataLength"]
                if types.get(e["requestId"]) == "Script": sizes["js"] += e["encodedDataLength"]
            cdp.on("Network.loadingFinished", done)
            t0 = time.perf_counter()
            pg.goto(url, wait_until="commit")
            plus = pg.get_by_label("Augmenter"); count = pg.get_by_test_id("count")
            plus.wait_for()
            # Interactif = un clic sur « + » change vraiment le compteur
            while True:
                plus.click()
                if count.inner_text() != "3": break
                pg.wait_for_timeout(10)
            tti = (time.perf_counter() - t0) * 1000
            pg.wait_for_load_state("networkidle")
            fcp = pg.evaluate("performance.getEntriesByName('first-contentful-paint')[0]?.startTime")
            res.append({"fcp": fcp, "tti": tti, "js": sizes["js"], "total": sizes["total"]})
            ctx.close()
        b.close()
    med = lambda k: statistics.median(r[k] for r in res)
    print(f"{label:11} FCP {med('fcp'):6.0f} ms | interactif {med('tti'):6.0f} ms | JS {med('js')/1024:6.1f} Ko | total {med('total')/1024:6.1f} Ko")

CIBLES = [("Next.js", "http://localhost:3500/"), ("Nuxt (Vue)", "http://localhost:3502/"),
          ("Vue seul", "http://localhost:3503/"), ("LUX", "http://localhost:3501/")]
for throttle in (False, True):
    print("== Mobile 4G + CPU x4 ==" if throttle else "== Réseau local, sans bridage ==")
    for label, url in CIBLES:
        run(url, label, throttle)
