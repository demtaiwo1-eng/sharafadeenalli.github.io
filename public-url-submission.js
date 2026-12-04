(() => {
  const API = (window.CAMPTECH_CONFIG?.API_BASE_URL || "").replace(/\/$/, "");
  const $ = (selector) => document.querySelector(selector);
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));
  let adminToken = "";

  function setStatus(message, state = "info") {
    const target = $("#public-post-url-status");
    if (!target) return;
    target.textContent = message;
    target.dataset.state = state;
  }

  async function api(path, options = {}) {
    if (!API) throw new Error("CampTech API is not configured.");
    const response = await fetch(API + path, {
      ...options,
      headers: {
        Accept: "application/json",
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(adminToken ? { Authorization: "Bearer " + adminToken } : {}),
        ...(options.headers || {})
      }
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || ("Service returned " + response.status));
    return payload;
  }

  const labels = {
    submitted: "Submitted", processing: "Processing", collected: "Collected",
    relevant_match: "Relevant match", no_match: "No match", duplicate: "Duplicate",
    permission_denied: "Permission denied", unsupported_url: "Unsupported URL",
    collection_failed: "Collection failed"
  };

  function renderHistory(items) {
    const target = $("#url-submission-history");
    if (!target) return;
    if (!items.length) {
      target.innerHTML = '<div class="empty-state">No public URLs have been submitted yet.</div>';
      return;
    }
    target.innerHTML = items.map((item) => {
      const state = String(item.status || "submitted");
      const note = item.note || "";
      return '<article class="url-submission-item">' +
        '<div class="url-submission-item-head"><strong>' + escapeHtml(labels[state] || state) +
        '</strong><time>' + escapeHtml(item.submittedAt ? new Date(item.submittedAt).toLocaleString() : "Date unavailable") +
        '</time></div><a href="' + escapeHtml(item.submittedUrl) +
        '" target="_blank" rel="noopener noreferrer">' + escapeHtml(item.submittedUrl) +
        '</a><p>' + escapeHtml(note || item.matchReason || "No additional provider detail.") +
        '</p>' + (item.matchConfidence != null ? '<small>Match confidence: ' +
        escapeHtml(Math.round(Number(item.matchConfidence) * 100) + "%") + '</small>' : "") +
        '</article>';
    }).join("");
  }

  async function refreshHistory() {
    if (!adminToken) {
      $("#url-submission-history").innerHTML = '<div class="empty-state">Unlock the submission history first.</div>';
      return false;
    }
    try {
      const result = await api("/v1/admin/monitoring/url-submissions?limit=50");
      renderHistory(result.items || []);
      return true;
    } catch (error) {
      setStatus(error.message, "error");
      return false;
    }
  }

  $("#url-submission-unlock")?.addEventListener("click", async () => {
    const value = $("#url-submission-admin-token")?.value?.trim() || "";
    if (!value) return setStatus("Enter the administrator key first.", "error");
    adminToken = value;
    $("#url-submission-admin-token").value = "";
    const unlocked = await refreshHistory();
    if (!unlocked) {
      adminToken = "";
      return;
    }
    setStatus("Administrator access is active for this page session. The key is held in memory only.", "success");
  });

  $("#url-submission-lock")?.addEventListener("click", () => {
    adminToken = "";
    if ($("#url-submission-admin-token")) $("#url-submission-admin-token").value = "";
    $("#url-submission-history").innerHTML = '<div class="empty-state">Submission history is locked.</div>';
    setStatus("Locked. The administrator key has been cleared from page memory.", "info");
  });

  $("#public-post-url-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!adminToken) return setStatus("Unlock administrator access before submitting a URL.", "error");
    const input = $("#public-post-url");
    const url = input?.value?.trim() || "";
    if (!url) return setStatus("Enter a public post URL.", "error");
    const button = $("#public-post-url-submit");
    if (button) button.disabled = true;
    setStatus("Submitting URL and checking the source through its authorized API…");
    try {
      const result = await api("/v1/admin/monitoring/url-submissions", {
        method: "POST",
        body: JSON.stringify({ url })
      });
      setStatus((labels[result.status] || result.status) + ": " + (result.note || "The source check finished."), result.status === "relevant_match" ? "success" : "info");
      await refreshHistory();
      if (result.status === "relevant_match" || result.status === "duplicate") input.value = "";
    } catch (error) {
      setStatus(error.message, "error");
    } finally {
      if (button) button.disabled = false;
    }
  });

  $("#url-submission-refresh")?.addEventListener("click", refreshHistory);
})();
