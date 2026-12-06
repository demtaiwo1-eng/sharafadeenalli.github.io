import os
import sys
from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC

URL = os.environ.get(
    "CAMPTECH_DASHBOARD_URL",
    "https://demtaiwo1-eng.github.io/sharafadeenalli.github.io/"
)

options = Options()
options.add_argument("--headless=new")
options.add_argument("--no-sandbox")
options.add_argument("--disable-dev-shm-usage")
options.add_argument("--window-size=1440,1000")
options.set_capability("goog:loggingPrefs", {"browser": "ALL"})

driver = webdriver.Chrome(options=options)
try:
    driver.set_page_load_timeout(45)
    driver.get(URL)
    wait = WebDriverWait(driver, 30)
    enter_button = wait.until(EC.visibility_of_element_located((By.CSS_SELECTOR, "[data-enter-dashboard]")))
    driver.execute_script("arguments[0].scrollIntoView({block: 'center'});", enter_button)
    wait.until(EC.element_to_be_clickable((By.CSS_SELECTOR, "[data-enter-dashboard]"))).click()
    editorial_link = wait.until(EC.visibility_of_element_located((By.CSS_SELECTOR, '[data-view="editorial"]')))
    driver.execute_script("arguments[0].scrollIntoView({block: 'center'});", editorial_link)
    wait.until(EC.element_to_be_clickable((By.CSS_SELECTOR, '[data-view="editorial"]'))).click()

    title = wait.until(EC.visibility_of_element_located((By.ID, "presence-kpi-title")))
    panel = driver.find_element(By.CSS_SELECTOR, ".presence-kpi-panel")
    panel_text = driver.execute_script(
        "return document.querySelector('.presence-kpi-panel').textContent"
    )

    assert "75% TARGET SCORE" in title.text, "KPI target heading is missing"
    assert "Automatic pass/fail checks" in panel_text, "Automatic evaluator controls are missing"
    assert driver.find_element(By.ID, "presence-kpi-workspace").get_attribute("hidden") is not None, "KPI workspace should start locked"
    run_button = driver.find_element(By.ID, "presence-editorial-generate")
    run_button_text = driver.execute_script("return arguments[0].textContent", run_button)
    assert "RUN PASS / FAIL" in run_button_text, "Automatic evaluator action is missing"
    assert "review queue" not in panel_text.lower(), "KPI still exposes a reviewer queue"
    assert "Submit evidence for human review" not in panel_text, "Manual reviewer submission remains visible"
    assert driver.find_elements(By.CSS_SELECTOR, "[data-presence-review]") == [], "Reviewer action controls still exist"
    assert driver.find_elements(By.ID, "presence-kpi-evidence-form") == [], "Manual evidence form still exists"

    resources = driver.execute_script(
        "return performance.getEntriesByType('resource').map(x => x.name)"
    )
    assert any(name.endswith("/presence-kpi.js") for name in resources), "KPI dashboard script did not load"

    script_errors = [
        entry["message"] for entry in driver.get_log("browser")
        if entry.get("level") == "SEVERE" and "presence-kpi.js" in entry.get("message", "")
    ]
    assert not script_errors, "KPI JavaScript errors: " + " | ".join(script_errors)

    print("PASS: public dashboard loaded")
    print("PASS: KPI target heading and automatic pass/fail action are visible")
    print("PASS: no KPI human-review controls or manual evidence form")
    print("PASS: presence-kpi.js loaded without browser syntax/runtime errors")
    print("URL:", driver.current_url)
except Exception as exc:
    print("FAIL:", str(exc), file=sys.stderr)
    raise
finally:
    driver.quit()
