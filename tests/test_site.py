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
            self.click_safely(intro.find_element(By.ID, "intro-menu-btn"))
            self.wait.until(EC.visibility_of_element_located((By.ID, "sidebar")))
            self.click_safely(self.driver.find_element(By.CSS_SELECTOR, '#sidebar [data-view="home"]'))
        self.wait.until(EC.visibility_of_element_located((By.ID, "view-home")))
        self.wait.until(EC.presence_of_element_located((By.ID, "metric-total")))
        self.wait.until(EC.presence_of_element_located((By.ID, "hashtag-feed")))



    def test_geographic_source_coverage_controls_are_present(self):
        self.open_dashboard()
        panel = self.driver.find_element(By.CLASS_NAME, "geo-evidence-panel")
        panel_text = panel.get_attribute("textContent")
        self.assertIn("GEOGRAPHIC SIGNALS", panel_text)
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
        self.assertIn("SHARAFADEEN ALLI.", page_text)
        self.assertTrue(self.driver.find_element(By.ID, "intro-menu-btn").is_displayed())
        self.assertTrue(self.driver.find_element(By.CSS_SELECTOR, "#intro-page [data-enter-dashboard]").is_displayed())
        self.assertIn("A PUBLIC-SERVICE JOURNEY", page_text)
        self.assertIn("17 APR 2026", page_text)
        for pillar in ("Autonomy for Local Governments", "Advancing Infrastructure", "Health",
                       "Education & Human Capital", "Economy, Investment & Jobs",
                       "Agriculture & Solid Minerals", "Defending Lives & Property"):
            self.assertIn(pillar, page_text)
        self.assertIn("APC", page_text)
        self.assertFalse(self.driver.find_elements(By.ID, "client-command-centre"))
        self.screenshot("apc-campaign-landing.png")


    def test_landing_visual_story_growth_target_and_dashboard_route(self):
        intro = self.wait.until(EC.visibility_of_element_located((By.ID, "intro-page")))
        self.assertEqual(3, len(intro.find_elements(By.CSS_SELECTOR, ".apc-story-grid img")))
        self.assertIn("75%", intro.get_attribute("textContent"))
        self.assertIn("paid reach separately", intro.get_attribute("textContent").lower())
        cta = intro.find_element(By.CSS_SELECTOR, "[data-enter-dashboard]")
        self.click_safely(cta)
        self.wait.until(lambda d: not d.find_element(By.ID, "intro-page").is_displayed())
        self.assertIn("active", self.driver.find_element(By.ID, "view-home").get_attribute("class"))

    def test_dashboard_is_apc_and_subject_scoped(self):
        self.open_dashboard()
        self.assertFalse(self.driver.find_element(By.ID, "intro-page").is_displayed())
        self.assertIn("APC · BSA OYO", self.driver.find_element(By.CLASS_NAME, "brand").text)
        self.assertIn("CAMPAIGN INTELLIGENCE", self.driver.find_element(By.ID, "view-home").text)
        self.assertIn("ONLINE PRESENCE · +75% TARGET", self.driver.find_element(By.ID, "view-home").text)
        self.assertIn("BASELINE PENDING", self.driver.find_element(By.ID, "view-home").text)
        self.assertFalse(self.driver.find_elements(By.ID, "election-context"))
        self.assertFalse(self.driver.find_elements(By.ID, "election-field-list"))
        self.assertNotIn("Other candidates, parties & offices", self.driver.page_source)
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
        self.assertFalse(self.driver.find_elements(By.ID, "client-command-centre"))
        self.assertIn("SHARAFADEEN ALLI.", self.driver.find_element(By.ID, "intro-page").text)
        self.screenshot("homepage-light.png")

    def test_dashboard_opens_without_an_intro_or_extra_step(self):
        self.open_dashboard()
        self.assertIn("active", self.driver.find_element(By.ID, "view-home").get_attribute("class"))
        self.assertFalse(self.driver.find_element(By.ID, "intro-page").is_displayed())
        self.assertTrue(self.driver.find_element(By.ID, "return-intro").is_displayed())

    def test_dashboard_uses_camptech_visual_system(self):
        self.open_dashboard()
        stylesheets = self.driver.execute_script(
            "return Array.from(document.styleSheets).map(s => s.href || '').join('\\n')"
        )
        self.assertIn("apc-bsa-frontdoor.css", stylesheets)
        self.assertIn("apc-graphic-menu.css", stylesheets)
        self.assertIn("apc-dashboard-visual.css", stylesheets)
        sidebar_bg = self.driver.execute_script(
            "return getComputedStyle(document.querySelector('.brand-mark')).backgroundImage"
        )
        self.assertIn("linear-gradient", sidebar_bg)
        self.assertTrue(self.driver.find_element(By.ID, "metric-total").is_displayed())
        self.assertTrue(self.driver.find_element(By.ID, "activity-chart").is_displayed())
        self.assertTrue(self.driver.find_element(By.ID, "platform-breakdown").is_displayed())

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
        self.assertEqual(1, len(self.driver.find_elements(By.CSS_SELECTOR, '#sidebar nav [data-view="integrations"]')))
        self.assertIn("Intelligence & analytics", self.driver.find_element(By.ID, "sidebar").text)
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
        self.assertEqual(1, len(self.driver.find_elements(By.CSS_SELECTOR, '#sidebar nav [data-view="integrations"]')))
        self.driver.execute_script("document.querySelectorAll('.view').forEach(v => v.classList.remove('active')); document.getElementById('view-integrations').classList.add('active');")
        panel = self.driver.find_element(By.ID, "view-integrations")
        self.assertIn("SOURCE CONNECTIONS", panel.text)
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

    def test_dashboard_home_is_subject_specific(self):
        self.open_dashboard()
        home = self.driver.find_element(By.ID, "view-home")
        self.assertIn("CAMPAIGN INTELLIGENCE", home.text)
        self.assertIn("Sharafadeen", home.text)
        for element_id in ("metric-total", "metric-day", "metric-hour", "metric-sources",
                           "activity-chart", "platform-breakdown", "hashtag-feed"):
            self.assertTrue(home.find_element(By.ID, element_id).is_displayed(), element_id)
        self.assertFalse(self.driver.find_elements(By.ID, "client-command-centre"))
        self.assertFalse(self.driver.find_elements(By.ID, "public-summary-text"))
        self.screenshot("subject-dashboard.png")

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
