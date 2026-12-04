import os
import time
import unittest
from pathlib import Path

from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC


BASE_URL = os.environ.get("WEBSITE_URL", "http://127.0.0.1:4173/")
ARTIFACTS = Path("test-artifacts")


class SarafadeenBrowserReview(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        ARTIFACTS.mkdir(exist_ok=True)
        options = Options()
        options.add_argument("--headless=new")
        options.add_argument("--no-sandbox")
        options.add_argument("--disable-dev-shm-usage")
        options.add_argument("--window-size=1440,1000")
        options.add_argument("--disable-gpu")
        cls.driver = webdriver.Chrome(options=options)
        cls.driver.set_page_load_timeout(30)
        cls.wait = WebDriverWait(cls.driver, 10)

    @classmethod
    def tearDownClass(cls):
        if hasattr(cls, "driver"):
            cls.driver.quit()

    def setUp(self):
        self.driver.get(BASE_URL)
        self.wait.until(EC.visibility_of_element_located((By.ID, "intro-page")))

    def click_safely(self, element):
        self.driver.execute_script("arguments[0].scrollIntoView({block: 'center'}); arguments[0].click();", element)

    def open_dashboard(self):
        self.click_safely(self.driver.find_element(By.CSS_SELECTOR, "[data-enter-dashboard]"))
        self.wait.until(EC.visibility_of_element_located((By.ID, "view-home")))
        self.wait.until(lambda d: not d.find_element(By.ID, "intro-page").is_displayed())

    def test_landing_page_introduces_profile_team_and_manifesto(self):
        page = self.driver.find_element(By.ID, "intro-page")
        self.assertTrue(page.is_displayed())
        self.assertIn("Sharafadeen Abiodun Alli", page.text)
        self.assertIn("Oyo AHEAD", page.text)
        self.assertIn("Adesoji Adedeji", page.text)
        self.assertTrue(self.driver.find_element(By.CSS_SELECTOR, "[data-enter-dashboard]").is_displayed())
        self.screenshot("landing-page.png")

    def screenshot(self, name):
        self.driver.save_screenshot(str(ARTIFACTS / name))

    def test_homepage_loads_and_defaults_to_light(self):
        self.assertIn("Sharafadeen Alli", self.driver.title)
        self.assertEqual(
            "light",
            self.driver.find_element(By.TAG_NAME, "html").get_attribute("data-ephinta-theme"),
        )
        self.assertTrue(self.driver.find_element(By.ID, "intro-page").is_displayed())
        self.assertTrue(self.driver.find_element(By.CSS_SELECTOR, "[data-enter-dashboard]").is_displayed())
        self.screenshot("homepage-light.png")

    def test_dashboard_and_landing_page_are_one_connected_app(self):
        self.open_dashboard()
        self.assertIn("active", self.driver.find_element(By.ID, "view-home").get_attribute("class"))
        self.assertFalse(self.driver.find_element(By.ID, "intro-page").is_displayed())
        self.click_safely(self.driver.find_element(By.ID, "return-intro"))
        self.assertTrue(self.driver.find_element(By.ID, "intro-page").is_displayed())
        self.assertFalse(self.driver.find_element(By.ID, "view-home").is_displayed())
        self.open_dashboard()
        self.assertIn("active", self.driver.find_element(By.ID, "view-home").get_attribute("class"))

    def test_dashboard_uses_shared_landing_theme_tokens(self):
        self.open_dashboard()
        stylesheets = self.driver.execute_script(
            "return Array.from(document.styleSheets).map(s => s.href || '').join('\\n')"
        )
        self.assertIn("ephinta-global-theme-contract.css", stylesheets)
        self.assertIn("dashboard-theme.css", stylesheets)
        sidebar_bg = self.driver.execute_script(
            "return getComputedStyle(document.querySelector('.sidebar')).backgroundColor"
        )
        metric_bg = self.driver.execute_script(
            "return getComputedStyle(document.querySelector('.metric-card:not(.metric-primary)')).backgroundColor"
        )
        primary_metric_gradient = self.driver.execute_script(
            "return getComputedStyle(document.querySelector('.metric-primary')).backgroundImage"
        )
        self.assertEqual("rgb(255, 255, 255)", sidebar_bg)
        self.assertEqual("rgb(255, 255, 255)", metric_bg)
        self.assertIn("linear-gradient", primary_metric_gradient)
        self.assertFalse(self.driver.find_element(By.ID, "intro-page").is_displayed())

    def test_theme_toggle_switches_and_persists(self):
        self.open_dashboard()
        toggle = self.driver.find_element(By.ID, "theme-toggle")
        self.click_safely(toggle)
        self.assertEqual(
            "dark",
            self.driver.find_element(By.TAG_NAME, "html").get_attribute("data-ephinta-theme"),
        )
        self.driver.refresh()
        self.wait.until(
            lambda d: d.find_element(By.TAG_NAME, "html").get_attribute("data-ephinta-theme") == "dark"
        )
        self.screenshot("homepage-dark.png")
        self.click_safely(self.driver.find_element(By.ID, "theme-toggle"))
        self.assertEqual(
            "light",
            self.driver.find_element(By.TAG_NAME, "html").get_attribute("data-ephinta-theme"),
        )

    def test_navigation_opens_each_primary_view(self):
        self.open_dashboard()
        for view in ("updates", "monitoring", "operations", "field", "integrations"):
            link = self.driver.find_element(By.CSS_SELECTOR, '[data-view="' + view + '"]')
            self.driver.execute_script("arguments[0].click();", link)
            panel = self.driver.find_element(By.ID, "view-" + view)
            self.assertIn("active", panel.get_attribute("class"), view + " view did not activate")

    def test_api_connections_view_exposes_source_picker_controls(self):
        self.open_dashboard()
        self.driver.find_element(By.CSS_SELECTOR, '[data-view="integrations"]').click()
        self.assertTrue(self.driver.find_element(By.ID, "view-integrations").is_displayed())
        tools = self.driver.find_element(By.ID, "cc-platform-tools")
        self.click_safely(tools.find_element(By.TAG_NAME, "summary"))
        self.assertTrue(self.driver.find_element(By.ID, "select-all-integrations").is_displayed())
        self.assertTrue(self.driver.find_element(By.ID, "clear-integrations").is_displayed())
        self.assertTrue(self.driver.find_element(By.ID, "refresh-integrations").is_displayed())
        self.assertTrue(self.driver.find_element(By.ID, "oauth-readiness").is_displayed())
        self.assertTrue(self.driver.find_element(By.ID, "oauth-admin-token").is_displayed())
        self.assertTrue(self.driver.find_element(By.ID, "oauth-unlock").is_displayed())
        self.assertTrue(self.driver.find_element(By.ID, "oauth-provider-grid").is_displayed())
        self.screenshot("api-connections.png")


    def test_dashboard_typography_and_personal_account_workspace(self):
        self.open_dashboard()
        self.driver.find_element(By.CSS_SELECTOR, '[data-view="integrations"]').click()
        panel = self.driver.find_element(By.ID, "view-integrations")
        self.assertIn("Personal account research", panel.text)
        tools = panel.find_element(By.ID, "cc-platform-tools")
        self.click_safely(tools.find_element(By.TAG_NAME, "summary"))
        self.assertIn("Open your own social accounts", panel.text)
        for host in ("facebook.com", "instagram.com", "x.com", "youtube.com", "tiktok.com", "pinterest.com", "linkedin.com", "reddit.com"):
            self.assertTrue(
                panel.find_element(By.CSS_SELECTOR, 'a[href*="' + host + '"]').is_displayed(),
                host + " account link is missing",
            )
        self.assertIn("cannot read", panel.text.lower())
        font = self.driver.execute_script(
            "return getComputedStyle(document.querySelector('#view-integrations')).fontFamily"
        )
        self.assertIn("Inter", font)

    def test_field_report_form_validates_and_saves_local_draft(self):
        self.open_dashboard()
        self.driver.find_element(By.CSS_SELECTOR, '.sidebar [data-view="field"]').click()
        self.wait.until(lambda d: "active" in d.find_element(By.ID, "view-field").get_attribute("class"))
        form = self.wait.until(EC.visibility_of_element_located((By.ID, "field-form")))
        self.driver.find_element(By.NAME, "category").send_keys("Other observation")
        self.driver.find_element(By.NAME, "lga").send_keys("Ibadan North")
        self.driver.execute_script("""
            const field = document.querySelector('#field-form textarea[name="description"]');
            field.value = "Selenium browser review: a public streetlight was observed not working.";
            field.dispatchEvent(new Event("input", {bubbles: true}));
            field.dispatchEvent(new Event("change", {bubbles: true}));
        """)
        self.click_safely(self.driver.find_element(By.NAME, "accuracy"))
        self.click_safely(form.find_element(By.CSS_SELECTOR, 'button[type="submit"]'))
        self.wait.until(
            EC.text_to_be_present_in_element((By.ID, "local-reports"), "Selenium browser review")
        )
        self.assertIn("NOT SUBMITTED", self.driver.find_element(By.ID, "local-reports").text)


    def test_client_command_centre_is_clear_and_team_details_are_collapsed(self):
        self.open_dashboard()
        panel = self.wait.until(EC.presence_of_element_located((By.ID, "client-command-centre")))
        self.assertIn("What is happening, and what needs attention?", panel.text)
        self.assertTrue(panel.find_element(By.ID, "cc-kpis").is_displayed())
        team_details = panel.find_element(By.ID, "cc-team-details")
        self.assertFalse(team_details.get_attribute("open"))
        self.assertIn("Monitoring team tools and source coverage", team_details.text)
        self.screenshot("client-command-centre.png")



    def test_rapid_public_post_scanner_is_visible(self):
        self.open_dashboard()
        panel = self.wait.until(EC.presence_of_element_located((By.ID, "client-command-centre")))
        self.assertIn("Bluesky live search", panel.text)
        self.assertTrue(panel.find_element(By.ID, "cc-live-search-state").is_displayed())
        self.assertTrue(panel.find_element(By.ID, "cc-live-search-detail").is_displayed())

    def test_whatsapp_business_workspace_is_present_and_private(self):
        self.open_dashboard()
        panel = self.wait.until(EC.presence_of_element_located((By.ID, "client-command-centre")))
        whatsapp = panel.find_element(By.CSS_SELECTOR, ".cc-whatsapp")
        self.assertIn("CampTech WhatsApp Business", whatsapp.text)
        details = whatsapp.find_element(By.CSS_SELECTOR, "details.cc-whatsapp-admin")
        self.assertFalse(details.get_attribute("open"))
        self.assertEqual("password", details.find_element(By.ID, "cc-whatsapp-token").get_attribute("type"))
        self.click_safely(details.find_element(By.TAG_NAME, "summary"))
        self.assertTrue(details.find_element(By.ID, "cc-whatsapp-load").is_displayed())

if __name__ == "__main__":
    unittest.main(verbosity=2)
