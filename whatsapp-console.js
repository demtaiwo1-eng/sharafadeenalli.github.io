(() => {
  "use strict";
  const API = (window.CAMPTECH_CONFIG?.API_BASE_URL || "").replace(/\/$/, "");
  const $ = (selector, root = document) => root.querySelector(selector);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
  let token = "";
  let activePhone = "";
  let templates = [];

  async function request(path, options = {}) {
    if (!API) throw new Error("API address is not configured.");
    const headers = { Accept: "application/json", Authorization: "Bearer " + token, ...(options.body ? { "Content-Type": "application/json" } : {}) };
    const response = await fetch(API + path, { ...options, headers, credentials: "omit", cache: "no-store" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.note || data.message || data.error || ("WhatsApp API returned " + response.status));
    return data;
  }

  function statusLine(text, bad = false) {
    const target = $("#wa-console-status");
    if (target) { target.textContent = text; target.dataset.state = bad ? "error" : "info"; }
  }

  function renderStatus(data) {
    const target = $("#wa-readiness");
    if (!target) return;
    const checks = [
      ["Business Account ID", data.businessAccountConfigured],
      ["Phone Number ID", data.phoneNumberConfigured],
      ["Cloud API token", data.accessTokenConfigured],
      ["Webhook verify token", data.webhookVerifyTokenConfigured],
      ["Meta app secret", data.appSecretConfigured],
      ["Database", data.databaseAvailable]
    ];
    target.innerHTML = '<div class="wa-status-head"><strong>' + (data.configured && data.databaseAvailable ? "WhatsApp setup is configured" : "WhatsApp setup needs attention") + '</strong><span class="wa-mode">Single CampTech account</span></div><div class="wa-checks">' +
      checks.map(([name, ok]) => '<span class="' + (ok ? "ok" : "missing") + '">' + (ok ? "✓ " : "○ ") + esc(name) + '</span>').join("") +
      '</div><p><strong>Meta callback:</strong> <code>' + esc(data.callbackUrl) + '</code></p><p><strong>Required permissions:</strong> ' + esc((data.requiredPermissions || []).join(", ")) + '</p><p class="wa-note">' + esc(data.note || "") + '</p>';
  }

  function renderConversations(items) {
    const target = $("#wa-conversations");
    if (!target) return;
    if (!items.length) { target.innerHTML = '<p class="wa-empty">No WhatsApp conversations have arrived yet.</p>'; return; }
    target.innerHTML = items.map(item => {
      const phone = String(item.phone_number || "");
      const active = phone === activePhone ? " active" : "";
      const consent = item.opted_out_at ? "Opted out" : item.opted_in_at ? "Opted in" : "Consent not recorded";
      return '<button class="wa-conversation' + active + '" type="button" data-wa-phone="' + esc(phone) + '"><strong>' + esc(item.display_name || phone) + '</strong><small>' + esc(phone) + ' · ' + esc(consent) + '</small><span>' + esc(item.last_message || "No messages") + '</span><small>' + esc(item.last_message_at ? new Date(item.last_message_at).toLocaleString() : "") + '</small></button>';
    }).join("");
    target.querySelectorAll("[data-wa-phone]").forEach(button => button.addEventListener("click", () => openConversation(button.dataset.waPhone)));
  }

  function renderMessages(items) {
    const target = $("#wa-messages");
    if (!target) return;
    if (!items.length) { target.innerHTML = '<p class="wa-empty">No messages in this conversation yet.</p>'; return; }
    target.innerHTML = items.map(item => '<article class="wa-message ' + (item.direction === "outbound" ? "outbound" : "inbound") + '"><p>' + esc(item.body || "[" + item.message_type + "]") + '</p><small>' + esc(item.direction) + ' · ' + esc(item.status || "unknown") + ' · ' + esc(item.created_at ? new Date(item.created_at).toLocaleString() : "") + '</small></article>').join("");
    target.scrollTop = target.scrollHeight;
  }

  async function loadConversations() {
    const data = await request("/v1/whatsapp/conversations");
    renderConversations(data.conversations || []);
  }

  async function openConversation(phone) {
    activePhone = phone;
    $("#wa-selected-phone").textContent = phone;
    const data = await request("/v1/whatsapp/conversations/" + encodeURIComponent(phone) + "/messages");
    renderMessages(data.messages || []);
    await loadConversations();
  }

  async function loadTemplates() {
    const data = await request("/v1/whatsapp/templates");
    templates = data.templates || [];
    const select = $("#wa-template");
    if (!select) return;
    const approved = templates.filter(item => item.status === "APPROVED");
    select.innerHTML = '<option value="">Choose an approved template</option>' + approved.map(item => '<option value="' + esc(item.name) + '" data-language="' + esc(item.language || "en") + '">' + esc(item.name) + ' (' + esc(item.language || "en") + ')</option>').join("");
    if (!approved.length) select.innerHTML = '<option value="">No approved templates returned by Meta</option>';
  }

  async function unlock() {
    token = $("#wa-admin-token").value.trim();
    if (!token) { statusLine("Enter the administrator connection key.", true); return; }
    try {
      const data = await request("/v1/whatsapp/status");
      renderStatus(data);
      $("#wa-tools").hidden = false;
      try { await loadConversations(); } catch (error) { statusLine("Inbox storage is not ready yet: " + error.message, true); }
      await loadTemplates().catch(error => statusLine("Templates unavailable until Meta credentials are configured: " + error.message, true));
      if (data.configured && data.databaseAvailable) statusLine("Secure WhatsApp console unlocked. The administrator key is held in memory only.");
    } catch (error) {
      token = "";
      $("#wa-tools").hidden = true;
      statusLine(error.message, true);
    }
  }

  async function recordConsent(event) {
    event.preventDefault();
    try {
      const form = event.currentTarget;
      await request("/v1/whatsapp/contacts/consent", {
        method: "POST",
        body: JSON.stringify({
          phoneNumber: $("#wa-consent-phone").value,
          displayName: $("#wa-consent-name").value,
          consentSource: $("#wa-consent-source").value
        })
      });
      form.reset();
      statusLine("Verified opt-in recorded for that contact.");
      await loadConversations();
    } catch (error) { statusLine(error.message, true); }
  }

  async function sendText(event) {
    event.preventDefault();
    if (!activePhone) { statusLine("Choose a conversation before replying.", true); return; }
    try {
      await request("/v1/whatsapp/messages", {
        method: "POST",
        body: JSON.stringify({ to: activePhone, type: "text", text: $("#wa-reply-text").value })
      });
      $("#wa-reply-text").value = "";
      statusLine("Message accepted by Meta. Delivery status will update from the webhook.");
      await openConversation(activePhone);
    } catch (error) { statusLine(error.message, true); }
  }

  async function sendTemplate() {
    if (!activePhone) { statusLine("Choose a conversation first.", true); return; }
    const select = $("#wa-template");
    const name = select.value;
    const language = select.selectedOptions[0]?.dataset.language || "en";
    if (!name) { statusLine("Select an approved template.", true); return; }
    try {
      await request("/v1/whatsapp/messages", {
        method: "POST",
        body: JSON.stringify({ to: activePhone, type: "template", templateName: name, language })
      });
      statusLine("Approved template accepted by Meta.");
      await openConversation(activePhone);
    } catch (error) { statusLine(error.message, true); }
  }

  function start() {
    const panel = $("#whatsapp-business-console");
    if (!panel) return;
    $("#wa-unlock").addEventListener("click", unlock);
    $("#wa-consent-form").addEventListener("submit", recordConsent);
    $("#wa-reply-form").addEventListener("submit", sendText);
    $("#wa-send-template").addEventListener("click", sendTemplate);
    $("#wa-refresh").addEventListener("click", async () => {
      try { await loadConversations(); if (activePhone) await openConversation(activePhone); statusLine("Inbox refreshed."); }
      catch (error) { statusLine(error.message, true); }
    });
    $("#wa-lock").addEventListener("click", () => {
      token = ""; activePhone = ""; $("#wa-admin-token").value = "";
      $("#wa-tools").hidden = true; $("#wa-readiness").innerHTML = "";
      statusLine("WhatsApp console locked. The administrator key was cleared from memory.");
    });
    $("#wa-admin-token").addEventListener("keydown", event => { if (event.key === "Enter") unlock(); });
    if (!API) statusLine("Set the CampTech API URL in config.js before connecting WhatsApp.", true);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})();
