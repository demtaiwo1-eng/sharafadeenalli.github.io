from pathlib import Path
from selenium.webdriver.common.by import By

def test_whatsapp_console_is_present_and_privacy_controls_are_visible(driver):
    driver.get("file://" + str((Path(__file__).resolve().parents[1] / "index.html")))
    panel = driver.find_element(By.ID, "whatsapp-business-console")
    assert "WhatsApp Business inbox" in panel.text
    assert driver.find_element(By.ID, "wa-admin-token").get_attribute("type") == "password"
    assert driver.find_element(By.ID, "wa-consent-source")
    assert driver.find_element(By.ID, "wa-reply-form")
    assert "No bulk campaigns or unsolicited messaging" in panel.text
