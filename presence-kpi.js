(() => {
  const API = (window.CAMPTECH_CONFIG?.API_BASE_URL || "").replace(/\/$/, "");
  const $ = selector => document.querySelector(selector);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));
  let token = "";
  const endpoint = "/v1/admin/presence";
  const supportedChecks = new Set(["verified_public_updates", "source_attribution", "public_activity_evidence"]);

  function status(message, error = false) {
    const el = $("#presence-kpi-status");
    if (el) { el.textContent = message; el.dataset.state = error ? "error" : "ok"; }
  }

  async function request(path, options = {}) {
    if (!API) throw new Error("API_BASE_URL is not configured");
    const response = await fetch(API + endpoint + path, {
      ...options,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
        ...(options.headers || {})
      }
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.note || body.error || ("API returned " + response.status));
    return body;
  }

  function lock(clear = true) {
    token = "";
    if (clear && $("#presence-admin-token")) $("#presence-admin-token").value = "";
    if ($("#presence-kpi-workspace")) $("#presence-kpi-workspace").hidden = true;
    if ($("#presence-kpi-score")) $("#presence-kpi-score").innerHTML = '<div class="empty-state">Unlock to load automatic evidence.</div>';
    if ($("#presence-kpi-evidence-list")) $("#presence-kpi-evidence-list").innerHTML = '<div class="empty-state">Workspace locked.</div>';
    status("Locked. Administrator key cleared from memory.");
  }

  async function renderScore(data) {
    const target = $("#presence-kpi-score");
    if (!target) return;
    const state = data.status === "fully_measured" ? "Fully measured" :
      data.status === "provisional" ? "Provisional — evidence gaps remain" : "Not measured";
    target.innerHTML =
      '<div class="presence-kpi-overview"><div><span class="presence-kpi-label">Evidence completeness score</span>' +
      '<div class="presence-kpi-number">' + Number(data.score).toFixed(1) + '<small>/100</small></div>' +
      '<div class="presence-kpi-meter"><i style="width:' + Math.max(0, Math.min(100, data.score)) + '%"></i></div>' +
      '<p class="presence-kpi-state">' + esc(state) + ' · Target ' + Number(data.target) + '%</p></div>' +
      '<div class="presence-kpi-stat"><b>' + Number(data.evidenceCoverage).toFixed(1) + '%</b><span>Evidence coverage</span>' +
      '<small>' + data.measuredCriteria + ' of ' + data.totalCriteria + ' criteria measured</small></div>' +
      '<div class="presence-kpi-stat"><b>' + (data.targetReached ? "Reached" : "Not reached") +
      '</b><span>Evidence score threshold</span><small>Target is a threshold, not a guarantee.</small></div></div>' +
      '<p class="presence-kpi-formula">' + esc(data.formula) + '</p>' +
      '<p class="presence-kpi-generated">Calculated ' + esc(new Date(data.generatedAt).toLocaleString()) + '</p>' +
      '<div class="presence-kpi-components">' + data.components.map(component =>
        '<article class="presence-kpi-component"><div class="presence-kpi-component-head"><div><h3>' +
        esc(component.title) + '</h3><small>' + Number(component.earnedPoints).toFixed(2) + ' / ' +
        Number(component.weight) + ' points · ' + component.measuredCriteria + '/' + component.totalCriteria +
        ' criteria evaluated</small></div><b>' + Number(component.score).toFixed(1) +
        '%</b></div><div class="presence-kpi-meter"><i style="width:' +
        Math.max(0, Math.min(100, component.score)) + '%"></i></div><div class="presence-kpi-criteria">' +
        component.criteria.map(item =>
          '<div class="presence-kpi-criterion"><div><strong>' + esc(item.title) + '</strong><small>' +
          esc(item.description) + '</small></div><span>' + Number(item.earnedPoints).toFixed(2) +
          '/' + Number(item.points).toFixed(2) + ' pts</span>' +
          (item.evidence
            ? '<div class="presence-kpi-proof"><a href="' + esc(item.evidence.evidenceUrl) +
              '" target="_blank" rel="noopener noreferrer">Evidence ↗</a><span>' +
              esc(item.evidence.verificationStatus.toUpperCase()) + ' · ' +
              Number(item.evidence.numerator) + '/' + Number(item.evidence.denominator) +
              ' · evaluated ' + esc(new Date(item.evidence.evaluatedAt).toLocaleString()) + '</span></div>'
            : '<div class="presence-kpi-proof pending">No current automatic PASS — 0 points</div>') +
          '</div>'
        ).join("") + '</div></article>'
      ).join("") + '</div>';
  }

  async function loadScore() {
    const data = await request("/score");
    await renderScore(data);
  }

  async function loadCriteria() {
    const result = await request("/criteria");
    const select = $("#presence-editorial-criterion");
    if (select) {
      const labels = {
        verified_public_updates: "Public updates with source URLs",
        source_attribution: "Public URL and substantive text",
        public_activity_evidence: "Subject-name and Oyo-context match"
      };
      select.innerHTML = [...supportedChecks].map(key =>
        '<option value="' + esc(key) + '">' + esc(labels[key]) + '</option>'
      ).join("");
    }
  }

  async function loadEvidence() {
    const result = await request("/evidence");
    const items = result.items || [];
    const target = $("#presence-kpi-evidence-list");
    if (!target) return;
    if (!items.length) {
      target.innerHTML = '<div class="empty-state">No automatic evidence runs yet. Run one of the checks above.</div>';
      return;
    }
    target.innerHTML = items.map(item =>
      '<article class="presence-kpi-evidence"><div><b>' + esc(item.criterionTitle) +
      '</b><span class="presence-kpi-badge ' + esc(item.verificationStatus) + '">' +
      esc(item.verificationStatus.toUpperCase()) + '</span></div><p>' + esc(item.evidenceNotes) +
      '</p><p><a href="' + esc(item.evidenceUrl) +
      '" target="_blank" rel="noopener noreferrer">Open source sample ↗</a> · ' +
      Number(item.numerator) + '/' + Number(item.denominator) + ' · observed ' +
      esc(new Date(item.observedAt).toLocaleDateString()) + ' · valid until ' +
      esc(new Date(item.validUntil).toLocaleDateString()) + '</p><small>Rule: ' +
      esc(item.ruleVersion || "legacy") + ' · evaluated ' +
      esc(item.evaluatedAt ? new Date(item.evaluatedAt).toLocaleString() : "not evaluated") +
      '</small><details><summary>Audit history</summary><div data-audit="' +
      esc(item.id) + '">Open to load append-only audit history.</div></details></article>'
    ).join("");
  }

  async function unlock() {
    token = ($("#presence-admin-token")?.value || "").trim();
    if (!token) { status("Enter the administrator key to continue.", true); return; }
    $("#presence-kpi-workspace").hidden = false;
    status("Connecting to the automatic KPI evaluator…");
    try {
      await Promise.all([loadScore(), loadEvidence(), loadCriteria()]);
      status("Automatic KPI workspace connected.");
    } catch (error) {
      lock(false);
      status(error.message, true);
    }
  }

  $("#presence-kpi-unlock")?.addEventListener("click", unlock);
  $("#presence-kpi-lock")?.addEventListener("click", () => lock(true));
  $("#presence-kpi-refresh")?.addEventListener("click", async () => {
    try {
      await Promise.all([loadScore(), loadEvidence()]);
      status("KPI score and automatic evidence refreshed.");
    } catch (error) { status(error.message, true); }
  });

  $("#presence-editorial-generate")?.addEventListener("click", async event => {
    const button = event.currentTarget;
    const criterionKey = $("#presence-editorial-criterion")?.value || "";
    if (!supportedChecks.has(criterionKey)) return status("Choose a supported automatic check.", true);
    button.disabled = true;
    status("Running the 30-day automatic structural check…");
    try {
      const result = await request("/from-editorial", {
        method: "POST",
        body: JSON.stringify({ criterionKey, submittedBy: "CampTech automatic evaluator" })
      });
      const outcome = result.evidence.verificationStatus.toUpperCase();
      status(outcome + " — " + result.sample.numerator + "/" + result.sample.denominator +
        " records passed the rule. " + (result.sample.passed ? "Criterion points awarded." : "Zero points awarded."));
      await Promise.all([loadEvidence(), loadScore()]);
    } catch (error) {
      status(error.message, true);
    } finally {
      button.disabled = false;
    }
  });

  $("#presence-kpi-evidence-list")?.addEventListener("click", async event => {
    const summary = event.target.closest("summary");
    if (!summary) return;
    const holder = summary.parentElement.querySelector("[data-audit]");
    if (!holder || holder.dataset.loaded) return;
    try {
      const result = await request("/audit/" + encodeURIComponent(holder.dataset.audit));
      holder.innerHTML = (result.items || []).map(row =>
        '<p>' + esc(row.action) + ' · ' + esc(row.actorLabel) + ' · ' +
        esc(new Date(row.createdAt).toLocaleString()) + '<br>' + esc(row.note) + '</p>'
      ).join("") || "No audit events.";
      holder.dataset.loaded = "1";
    } catch (error) { holder.textContent = error.message; }
  });

  lock(false);
})();
