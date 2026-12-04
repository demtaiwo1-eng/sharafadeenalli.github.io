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

    def click_safely(self, element):
        self.driver.execute_script("arguments[0].scrollIntoView({block: 'center'}); arguments[0].click();", element)

    def open_dashboard(self):
        intro = self.driver.find_element(By.ID, "intro-page")
        if intro.is_displayed():
            self.click_safely(intro.find_element(By.CSS_SELECTOR, "[data-enter-dashboard]"))
        self.wait.until(EC.visibility_of_element_located((By.ID, "view-home")))
        self.wait.until(EC.presence_of_element_located((By.ID, "client-command-centre")))



    def test_geographic_source_coverage_controls_are_present(self):
        self.open_dashboard()
        panel = self.driver.find_element(By.CLASS_NAME, "geo-evidence-panel")
        panel_text = panel.get_attribute("textContent")
        self.assertIn("Geographic source mentions", panel_text)
        for label in ("33 LGAs", "14 Federal constituencies", "32 State constituencies", "3 Senatorial districts"):
            self.assertIn(label, panel_text)
        self.assertIsNotNone(self.driver.find_element(By.ID, "geo-evidence-list"))
        self.assertIn("not voter counts", panel_text.lower())
        self.screenshot("geographic-source-coverage.png")

    def test_apc_campaign_landing_has_published_manifesto_and_journey(self):
        intro = self.wait.until(EC.visibility_of_element_located((By.ID, "intro-page")))
        page_text = intro.get_attribute("textContent")
        self.assertIn("Senator Sharafadeen Abiodun Alli", page_text)
        self.assertIn("Oyo AHEAD: seven pillars, one plan.", page_text)
        self.assertIn("A PUBLIC-SERVICE JOURNEY", page_text)
        self.assertIn("17 APR 2026", page_text)
        for pillar in ("Autonomy for Local Governments", "Advancing Infrastructure", "Health",
                       "Education & Human Capital", "Economy, Investment & Jobs",
                       "Agriculture & Solid Minerals", "Defending Lives & Property"):
            self.assertIn(pillar, page_text)
        self.assertIn("APC", page_text)
        self.assertFalse(self.driver.find_element(By.ID, "client-command-centre").is_displayed())
        self.screenshot("apc-campaign-landing.png")

    def test_dashboard_is_apc_and_subject_scoped(self):
        self.open_dashboard()
        panel = self.wait.until(EC.visibility_of_element_located((By.ID, "client-command-centre")))
        self.assertFalse(self.driver.find_element(By.ID, "intro-page").is_displayed())
        self.assertIn("APC · BSA OYO", self.driver.find_element(By.CLASS_NAME, "brand").text)
        self.assertIn("APC · Sharafadeen Alli dashboard", self.driver.find_element(By.ID, "view-home").text)
        self.assertFalse(self.driver.find_elements(By.ID, "election-context"))
        self.assertFalse(self.driver.find_elements(By.ID, "election-field-list"))
        self.assertNotIn("Other candidates, parties & offices", self.driver.page_source)
        self.assertIn("Oyo public affairs at a glance", panel.text)
        self.screenshot("homepage-dashboard.png")

    def screenshot(self, name):
        self.driver.save_screenshot(str(ARTIFACTS / name))

    def test_homepage_loads_and_defaults_to_light(self):
        self.assertIn("Sharafadeen Alli", self.driver.title)
        self.assertEqual(
            "light",
            self.driver.find_element(By.TAG_NAME, "html").get_attribute("data-ephinta-theme"),
        )
        self.assertTrue(self.driver.find_element(By.ID, "intro-page").is_displayed())
        self.assertFalse(self.driver.find_element(By.ID, "client-command-centre").is_displayed())
        self.assertIn("Oyo AHEAD: seven pillars, one plan.", self.driver.find_element(By.ID, "intro-page").text)
        self.screenshot("homepage-light.png")

    def test_dashboard_opens_without_an_intro_or_extra_step(self):
        self.open_dashboard()
        self.assertIn("active", self.driver.find_element(By.ID, "view-home").get_attribute("class"))
        self.assertFalse(self.driver.find_element(By.ID, "intro-page").is_displayed())
        self.assertFalse(self.driver.find_element(By.ID, "return-intro").is_displayed() if self.driver.find_elements(By.ID, "return-intro") else False)

    def test_dashboard_uses_camptech_visual_system(self):
        self.open_dashboard()
        stylesheets = self.driver.execute_script(
            "return Array.from(document.styleSheets).map(s => s.href || '').join('\\n')"
        )
        self.assertIn("client-command-centre.css", stylesheets)
        sidebar_bg = self.driver.execute_script(
            "return getComputedStyle(document.querySelector('.sidebar')).backgroundImage"
        )
        self.assertIn("linear-gradient", sidebar_bg)
        self.assertTrue(self.driver.find_element(By.ID, "public-kpis").is_displayed())
        self.assertTrue(self.driver.find_element(By.ID, "public-topic-chart").is_displayed())
        self.assertTrue(self.driver.find_element(By.ID, "public-source-chart").is_displayed())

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
        for view in ("updates", "monitoring", "editorial"):
            link = self.driver.find_element(By.CSS_SELECTOR, '[data-view="' + view + '"]')
            self.driver.execute_script("arguments[0].click();", link)
            panel = self.driver.find_element(By.ID, "view-" + view)
            self.assertIn("active", panel.get_attribute("class"), view + " view did not activate")

    def test_api_connections_view_exposes_source_picker_controls(self):
        self.open_dashboard()
        self.assertEqual([], self.driver.find_elements(By.CSS_SELECTOR, '#sidebar nav [data-view="integrations"]'))
        self.assertNotIn("Settings", self.driver.find_element(By.ID, "sidebar").text)
        self.driver.execute_script("document.querySelectorAll('.view').forEach(v => v.classList.remove('active')); document.getElementById('view-integrations').classList.add('active');")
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
        self.assertEqual([], self.driver.find_elements(By.CSS_SELECTOR, '#sidebar nav [data-view="integrations"]'))
        self.driver.execute_script("document.querySelectorAll('.view').forEach(v => v.classList.remove('active')); document.getElementById('view-integrations').classList.add('active');")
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

    def test_client_dashboard_is_analytics_first(self):
        self.open_dashboard()
        panel = self.wait.until(EC.presence_of_element_located((By.ID, "client-command-centre")))
        self.assertIn("Oyo public affairs at a glance", panel.text)
        self.assertTrue(panel.find_element(By.ID, "public-kpis").is_displayed())
        for element_id in ("public-summary-text", "public-topic-chart", "public-source-chart", "public-trend-chart", "public-news-themes", "public-language-chart", "public-measurement-kpis", "public-research-summary", "public-evidence-report", "public-report-kpis", "public-report-platforms", "public-report-topics", "public-report-runs", "public-report-recommendations"):
            self.assertTrue(panel.find_element(By.ID, element_id).is_displayed(), element_id)
        self.assertNotIn("CampTech WhatsApp Business", panel.text)
        self.assertNotIn("Recently collected posts", panel.text)
        self.assertNotIn("Bluesky live search", panel.text)
        self.screenshot("client-command-centre.png")

    def test_customer_home_does_not_show_individual_stories_or_admin_tools(self):
        self.open_dashboard()
        panel = self.driver.find_element(By.ID, "client-command-centre")
        self.assertNotIn("CampTech WhatsApp Business", panel.text)
        self.assertNotIn("Recently collected posts", panel.text)
        self.assertNotIn("Monitoring team tools and source coverage", panel.text)
        self.assertTrue(panel.find_element(By.ID, "public-topic-chart").is_displayed())
        self.assertTrue(panel.find_element(By.ID, "public-source-chart").is_displayed())


    def test_public_post_url_submission_panel_is_present_and_secure(self):
        self.open_dashboard()
        self.driver.execute_script("document.querySelectorAll('.view').forEach(v => v.classList.remove('active')); document.getElementById('view-monitoring').classList.add('active');")
        panel = self.driver.find_element(By.ID, "public-url-submission")
        self.assertIn("Submit a public post URL", panel.get_attribute("textContent"))
        self.assertEqual("password", self.driver.find_element(By.ID, "url-submission-admin-token").get_attribute("type"))
        self.assertIsNotNone(self.driver.find_element(By.ID, "public-post-url-form"))
        self.assertIsNotNone(self.driver.find_element(By.ID, "url-submission-history"))
        self.assertIn("never counted as collected", panel.get_attribute("textContent"))

if __name__ == "__main__":
    unittest.main(verbosity=2)
