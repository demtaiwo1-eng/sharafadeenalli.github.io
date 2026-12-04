import unittest
from pathlib import Path
from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.common.by import By

class WhatsAppConsoleSmoke(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        options = Options()
        options.add_argument("--headless=new")
        options.add_argument("--no-sandbox")
        options.add_argument("--disable-dev-shm-usage")
        options.add_argument("--disable-gpu")
        cls.driver = webdriver.Chrome(options=options)

    @classmethod
    def tearDownClass(cls):
        cls.driver.quit()

    def test_whatsapp_console_is_present_and_consent_controls_are_visible(self):
        index = Path(__file__).resolve().parents[1] / "index.html"
        self.driver.get(index.as_uri())
        panel = self.driver.find_element(By.ID, "whatsapp-business-console")
        self.assertIn("WhatsApp Business inbox", panel.get_attribute("textContent"))
        self.assertEqual("password", self.driver.find_element(By.ID, "wa-admin-token").get_attribute("type"))
        self.assertIsNotNone(self.driver.find_element(By.ID, "wa-consent-source"))
        self.assertIsNotNone(self.driver.find_element(By.ID, "wa-reply-form"))
        self.assertIn("No bulk campaigns or unsolicited messaging", panel.get_attribute("textContent"))
