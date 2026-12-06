(() => {
  "use strict";
  const API=(window.CAMPTECH_CONFIG?.API_BASE_URL||"").replace(/\/$/,"");
  const $=id=>document.getElementById(id);
  const root=$("workforce-root");
  if(!root)return;
  let token=null,user=null,agents=[],users=[],assignments=[],fieldReports=[];
  const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const date=value=>value?new Date(value).toLocaleString():"Not set";
  const privileged=()=>user&&["owner","admin","director"].includes(user.role);
  const reviewer=()=>user&&["owner","admin","reviewer"].includes(user.role);
  async function request(path,options={}) {
    if(!API)throw new Error("CampTech API address is not configured.");
    const headers={"Accept":"application/json",...(options.body?{"Content-Type":"application/json"}:{}),...(token?{"Authorization":"Bearer "+token}:{}) ,...(options.headers||{})};
    const response=await fetch(API+"/v1/workforce"+path,{...options,headers,cache:"no-store"});
    const data=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(data.error||"Request failed ("+response.status+")");
    return data;
  }
  function notice(message,type="info") {
    const el=$("wf-notice");if(!el)return;
    el.textContent=message;el.dataset.type=type;el.hidden=false;
  }
  function authScreen(status) {
    root.innerHTML=`<div class="wf-auth-card">
      <div class="wf-kicker">CAMPTECH · PRIVATE OPERATIONS</div>
      <h2>Workforce Command Centre</h2>
      <p>Restricted to authorised CampTech team members. Sign in to manage assignments, delivery evidence and independent reviews.</p>
      <div id="wf-auth-notice" class="wf-notice" role="status" hidden></div>
      ${status.initialized?`
        <form id="wf-login-form" class="wf-form">
          <label>Email address<input name="email" type="email" autocomplete="username" required></label>
          <label>Password<input name="password" type="password" autocomplete="current-password" minlength="12" required></label>
          <label>Authenticator code or recovery code <small>(required after two-factor setup)</small><input name="mfaCode" type="text" inputmode="text" autocomplete="one-time-code" maxlength="24" placeholder="6-digit code or recovery code"></label>
          <button class="wf-primary" type="submit">Sign in securely</button>
        </form>`:status.bootstrapEnabled?`
        <form id="wf-bootstrap-form" class="wf-form">
          <p class="wf-setup-note">First-time setup. Use the existing CampTech administrator API key from the private Render environment settings to create the first owner account. The key is not saved.</p>
          <label>Existing CampTech administrator key<input name="bootstrapToken" type="password" autocomplete="off" required></label>
          <label>Owner name<input name="displayName" maxlength="120" autocomplete="name" required></label>
          <label>Owner email<input name="email" type="email" autocomplete="email" required></label>
          <label>Create a strong password<input name="password" type="password" minlength="12" autocomplete="new-password" required></label>
          <button class="wf-primary" type="submit">Create private owner account</button>
        </form>`:`
        <div class="wf-setup-note">The first owner account has not been created. A CampTech administrator must configure the existing ADMIN_API_TOKEN in the API environment before first-time setup can proceed.</div>`}
      <small class="wf-security-note">Sessions expire after 8 hours. The sign-in token stays in memory and is cleared when you sign out or reload this page.</small>
    </div>`;
    const form=$("wf-login-form");
    if(form)form.addEventListener("submit",async event=>{
      event.preventDefault();const button=form.querySelector("button");button.disabled=true;
      try{const data=await request("/login",{method:"POST",body:JSON.stringify(Object.fromEntries(new FormData(form)))});await continueAfterAuth(data);}
      catch(error){const n=$("wf-auth-notice");n.hidden=false;n.textContent=error.message;}
      finally{button.disabled=false;}
    });
    const setup=$("wf-bootstrap-form");
    if(setup)setup.addEventListener("submit",async event=>{
      event.preventDefault();const button=setup.querySelector("button");button.disabled=true;
      try{
        const values=Object.fromEntries(new FormData(setup));const bootstrapToken=values.bootstrapToken;delete values.bootstrapToken;
        const response=await fetch(API+"/v1/workforce/bootstrap",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+bootstrapToken,"Accept":"application/json"},body:JSON.stringify(values),cache:"no-store"});
        const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||"Owner setup failed");
        await continueAfterAuth(data);
      }catch(error){const n=$("wf-auth-notice");n.hidden=false;n.textContent=error.message;}
      finally{button.disabled=false;}
    });
  }
  async function continueAfterAuth(data) {
    token=data.token;user=data.user;
    if(user?.mfaEnabled===false){await renderMfaEnrollment();return;}
    await loadWorkspace();
  }
  async function renderMfaEnrollment() {
    root.innerHTML='<div class="wf-auth-card"><div class="wf-kicker">ACCOUNT SECURITY · REQUIRED</div><h2>Set up two-factor authentication</h2><p>Protect your CampTech account with an authenticator app. This step is required before accessing workforce records.</p><div id="wf-mfa-notice" class="wf-notice" role="status" hidden></div><p>Preparing your private setup key…</p></div>';
    try{
      const setup=await request("/mfa/setup",{method:"POST",body:JSON.stringify({})});
      root.innerHTML='<div class="wf-auth-card">'+
        '<div class="wf-kicker">ACCOUNT SECURITY · REQUIRED</div>'+
        '<h2>Set up two-factor authentication</h2>'+
        '<p>Add a new account in your authenticator app. Choose manual setup and enter this key.</p>'+
        '<div class="wf-setup-note"><strong>Account</strong><br>'+esc(user.email)+'<br><strong>Setup key</strong><br><code id="wf-mfa-secret">'+esc(setup.secret)+'</code><br><small>This temporary key expires in '+Number(setup.expiresInMinutes||15)+' minutes.</small></div>'+
        '<button id="wf-copy-mfa-secret" class="wf-secondary" type="button">Copy setup key</button>'+
        '<form id="wf-mfa-enable-form" class="wf-form"><label>6-digit authenticator code<input name="code" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required></label><button class="wf-primary" type="submit">Verify and enable two-factor authentication</button></form>'+
        '<div id="wf-mfa-notice" class="wf-notice" role="status" hidden></div></div>';
      $("wf-copy-mfa-secret")?.addEventListener("click",async()=>{
        try{await navigator.clipboard.writeText(setup.secret);const n=$("wf-mfa-notice");n.hidden=false;n.textContent="Setup key copied. Add it to your authenticator app.";}
        catch{const n=$("wf-mfa-notice");n.hidden=false;n.textContent="Copy is unavailable. Select and copy the setup key manually.";}
      });
      const form=$("wf-mfa-enable-form");
      form.addEventListener("submit",async event=>{
        event.preventDefault();const button=form.querySelector("button");button.disabled=true;
        try{
          const data=await request("/mfa/enable",{method:"POST",body:JSON.stringify({code:new FormData(form).get("code")})});
          renderRecoveryCodes(data.recoveryCodes||[]);
        }catch(error){const n=$("wf-mfa-notice");n.hidden=false;n.textContent=error.message;}
        finally{button.disabled=false;}
      });
    }catch(error){
      root.innerHTML='<div class="wf-auth-card"><div class="wf-kicker">ACCOUNT SECURITY · REQUIRED</div><h2>Two-factor setup is unavailable</h2><p>'+esc(error.message)+'</p><p class="wf-setup-note">The API administrator must configure the private WORKFORCE_MFA_ENCRYPTION_KEY in Render before team access can be enabled.</p></div>';
    }
  }
  function renderRecoveryCodes(codes) {
    const safeCodes=(codes||[]).map(esc);
    root.innerHTML='<div class="wf-auth-card"><div class="wf-kicker">ACCOUNT SECURITY · RECOVERY</div><h2>Save your recovery codes</h2>'+
      '<p>Two-factor authentication is enabled. Each recovery code can be used once if you lose access to your authenticator. These codes will not be shown again.</p>'+
      '<div class="wf-recovery-codes"><code>'+safeCodes.join("<br>")+'</code></div>'+
      '<button id="wf-copy-recovery-codes" class="wf-secondary" type="button">Copy recovery codes</button>'+
      '<label class="wf-recovery-confirm"><input id="wf-recovery-saved" type="checkbox" required> I have saved these recovery codes somewhere secure.</label>'+
      '<button id="wf-continue-workforce" class="wf-primary" type="button" disabled>Continue to Workforce Centre</button></div>';
    $("wf-copy-recovery-codes")?.addEventListener("click",async()=>{
      try{await navigator.clipboard.writeText((codes||[]).join("\n"));$("wf-copy-recovery-codes").textContent="Recovery codes copied";}
      catch{$("wf-copy-recovery-codes").textContent="Copy unavailable — select the codes above manually";}
    });
    $("wf-recovery-saved")?.addEventListener("change",event=>{$("wf-continue-workforce").disabled=!event.target.checked;});
    $("wf-continue-workforce")?.addEventListener("click",async()=>{user.mfaEnabled=true;await loadWorkspace();});
  }
  function statusBadge(status){return '<span class="wf-status wf-status-'+esc(status)+'">'+esc(String(status||"unknown").replaceAll("_"," "))+'</span>';}
  function assignmentCard(item) {
    const canWork=privileged()||Number(item.assigned_user_id)===user.id;
    const canReview=reviewer()&&item.status==="submitted"&&Number(item.created_by)!==user.id&&Number(item.assigned_user_id)!==user.id;
    const report=item.latest_report;
    return `<article class="wf-assignment">
      <div class="wf-assignment-top"><div><span class="wf-priority">${esc(item.priority)} priority</span><h3>${esc(item.title)}</h3></div>${statusBadge(item.status)}</div>
      <p>${esc(item.description)}</p>
      <div class="wf-assignment-meta"><span>Agent: ${esc(item.agent_name||"Not assigned")}</span><span>Staff: ${esc(item.assignee_name||"Not assigned")}</span><span>Due: ${esc(date(item.due_at))}</span></div>
      <div class="wf-criteria"><strong>Acceptance criteria</strong><ul>${(Array.isArray(item.acceptance_criteria)?item.acceptance_criteria:[]).map(x=>"<li>"+esc(x)+"</li>").join("")}</ul></div>
      ${report?`<div class="wf-report"><strong>Latest delivery report · ${esc(date(report.created_at))}</strong><p>${esc(report.summary)}</p><p>${esc(report.outcome)}</p>${report.commit_sha?"<code>Commit "+esc(report.commit_sha)+"</code>":""}${(report.evidence||[]).map(url=>'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">Evidence ↗</a>').join(" ")}</div>`:""}
      ${canWork&&["queued","in_progress","blocked","changes_requested"].includes(item.status)?`
        <div class="wf-actions">
          <button type="button" class="wf-secondary" data-wf-status="in_progress" data-id="${item.id}">Start / continue</button>
          <button type="button" class="wf-secondary" data-wf-status="blocked" data-id="${item.id}">Mark blocked</button>
        </div>
        <form class="wf-report-form" data-report-id="${item.id}">
          <strong>Submit completion report</strong>
          <label>Summary<input name="summary" maxlength="4000" required></label>
          <label>Outcome and work completed<textarea name="outcome" rows="3" maxlength="12000" required></textarea></label>
          <label>Evidence URLs (one per line)<textarea name="evidence" rows="2" placeholder="GitHub PR, test run, deployment or screenshot URL"></textarea></label>
          <label>Commit SHA (optional)<input name="commitSha" pattern="[a-fA-F0-9]{40}" maxlength="40"></label>
          <button class="wf-primary" type="submit">Submit for independent review</button>
        </form>`:""}
      ${canReview?`
        <form class="wf-review-form" data-review-id="${item.id}">
          <strong>Independent review</strong>
          <label>Decision<select name="decision"><option value="approved">Approve</option><option value="changes_requested">Request changes</option><option value="rejected">Reject</option></select></label>
          <label>Review notes<textarea name="notes" rows="2" required minlength="5"></textarea></label>
          <button class="wf-primary" type="submit">Record review</button>
        </form>`:""}
    </article>`;
  }
  async function loadWorkspace() {
    const [overviewData,agentData,assignmentData,fieldData]=await Promise.all([request("/overview"),request("/agents"),request("/assignments"),request("/field-reports")]);
    agents=agentData.items||[];assignments=assignmentData.items||[];fieldReports=fieldData.items||[];
    if(privileged()) {try{users=(await request("/users")).items||[];}catch{users=[];}}
    renderWorkspace(overviewData);
  }
  function fieldReportCard(item) {
    const canReview=reviewer()&&item.status==="submitted"&&Number(item.submittedById)!==user.id;
    let html='<article class="wf-assignment"><div class="wf-assignment-top"><div><span class="wf-priority">FIELD REPORT · '+esc(item.category)+'</span><h3>'+esc(item.lga)+(item.ward?' · '+esc(item.ward):'')+'</h3></div>'+statusBadge(item.status)+'</div>';
    html+='<p>'+esc(item.description)+'</p><div class="wf-assignment-meta"><span>Submitted by: '+esc(item.submittedBy||"Team member")+'</span><span>Submitted: '+esc(date(item.createdAt))+'</span></div>';
    if(item.sourceUrl)html+='<p><a href="'+esc(item.sourceUrl)+'" target="_blank" rel="noopener noreferrer">Supporting source ↗</a></p>';
    if(item.reviewNote)html+='<div class="wf-report"><strong>Review note</strong><p>'+esc(item.reviewNote)+'</p><small>'+esc(item.reviewedBy||"Reviewer")+' · '+esc(date(item.reviewedAt))+'</small></div>';
    if(canReview)html+='<form class="wf-field-review-form" data-field-review-id="'+item.id+'"><strong>Independent field-report review</strong><label>Decision<select name="decision"><option value="verified">Verify report</option><option value="changes_requested">Request clarification</option><option value="rejected">Reject report</option></select></label><label>Review notes<textarea name="notes" rows="2" required minlength="5"></textarea></label><button class="wf-primary" type="submit">Record review</button></form>';
    return html+'</article>';
  }
  function renderWorkspace(overview) {
    root.innerHTML=`
      <div class="wf-workspace-head"><div><span class="wf-kicker">PRIVATE · CAMPTECH ONLY</span><h2>Workforce Command Centre</h2><p>Assignments, evidence, independent review and delivery control.</p></div><div class="wf-user-chip"><strong>${esc(user.displayName)}</strong><small>${esc(user.role)}</small><button id="wf-logout" class="wf-secondary" type="button">Sign out</button></div></div>
      <div id="wf-notice" class="wf-notice" role="status" hidden></div>
      <div class="wf-metrics">
        <article><span>Assignments</span><strong>${Number(overview.totalAssignments||0)}</strong></article>
        <article><span>In progress</span><strong>${Number(overview.assignments?.in_progress||0)}</strong></article>
        <article><span>Awaiting review</span><strong>${Number(overview.awaitingReview||0)}</strong></article>
        <article><span>Specialist profiles</span><strong>${Number(overview.activeAgents||0)}</strong></article>
      </div>
      <section class="wf-panel"><div class="wf-panel-heading"><div><span class="wf-kicker">ACCOUNT SECURITY</span><h3>Change your password</h3></div></div>
        <form id="wf-password-form" class="wf-form wf-form-grid">
          <label>Current password<input name="currentPassword" type="password" autocomplete="current-password" required></label>
          <label>New password<input name="newPassword" type="password" minlength="12" autocomplete="new-password" required></label>
          <label>Confirm new password<input name="confirmPassword" type="password" minlength="12" autocomplete="new-password" required></label>
          <button class="wf-primary" type="submit">Update password</button>
        </form>
        <small class="wf-footnote">Changing your password revokes your other active sessions. Use at least 12 characters.</small>
      </section>
      ${privileged()? `
      <section class="wf-panel"><div class="wf-panel-heading"><div><span class="wf-kicker">WORK PLANNING</span><h3>Create an assignment</h3></div></div>
        <form id="wf-assignment-form" class="wf-form wf-assignment-create">
          <label>Assignment title<input name="title" maxlength="180" required></label>
          <label>Objective and scope<textarea name="description" rows="3" maxlength="5000" required></textarea></label>
          <label>Acceptance criteria<textarea name="acceptanceCriteria" rows="4" placeholder="One measurable criterion per line" required></textarea></label>
          <div class="wf-form-grid"><label>AI specialist role<select name="assignedAgentId"><option value="">No AI role</option>${agents.map(a=>'<option value="'+esc(a.id)+'">'+esc(a.title)+'</option>').join("")}</select></label>
          <label>Human team member<select name="assignedUserId"><option value="">No named staff member</option>${users.map(u=>'<option value="'+esc(u.id)+'">'+esc(u.display_name||u.displayName)+' · '+esc(u.role)+'</option>').join("")}</select></label>
          <label>Priority<select name="priority"><option value="normal">Normal</option><option value="high">High</option><option value="critical">Critical</option><option value="low">Low</option></select></label></div>
          <button class="wf-primary" type="submit">Create CampTech assignment</button>
          <small>AI role profiles define specialist responsibilities; an assignment is not evidence that an autonomous agent has executed it. Completion requires a report and review.</small>
        </form>
      </section>`:""}
      ${user.role!=="viewer" ? '<section class="wf-panel"><div class="wf-panel-heading"><div><span class="wf-kicker">FIELD INTELLIGENCE</span><h3>Submit a field report</h3></div></div><form id="wf-field-report-form" class="wf-form wf-assignment-create"><label>Report type<select name="category" required><option value="">Choose a category</option><option>Event update</option><option>Infrastructure or service issue</option><option>Public information correction</option><option>Safety observation</option><option>Other observation</option></select></label><div class="wf-form-grid"><label>LGA / area<input name="lga" maxlength="100" required placeholder="e.g. Ibadan North"></label><label>Ward / community<input name="ward" maxlength="100" placeholder="Optional"></label></div><label>What did you observe?<textarea name="description" rows="4" minlength="20" maxlength="3000" required placeholder="Separate direct observations from information reported by others."></textarea></label><label>Supporting source URL (optional)<input name="sourceUrl" type="url" maxlength="2048" placeholder="https://"></label><label class="wf-consent"><input type="checkbox" name="accuracyConfirmed" required> I confirm this report is accurate to the best of my knowledge and does not intentionally expose private personal information.</label><button class="wf-primary" type="submit">Submit secure field report</button><small>Reports are stored in the CampTech database, attributed to your account and available for independent review.</small></form></section>' : ""}
      <section class="wf-panel"><div class="wf-panel-heading"><div><span class="wf-kicker">FIELD RECORD</span><h3>Submitted field reports</h3></div></div><div class="wf-assignment-list">${fieldReports.length?fieldReports.map(fieldReportCard).join(""):'<div class="wf-empty">No submitted field reports are recorded yet.</div>'}</div></section>
      <section class="wf-panel"><div class="wf-panel-heading"><div><span class="wf-kicker">DELIVERY PIPELINE</span><h3>CampTech assignments</h3></div><button id="wf-refresh" class="wf-secondary" type="button">Refresh</button></div>
        <div class="wf-assignment-list">${assignments.length?assignments.map(assignmentCard).join(""):'<div class="wf-empty">No assignments have been created yet.</div>'}</div>
      </section>
      <section class="wf-panel"><div class="wf-panel-heading"><div><span class="wf-kicker">SPECIALIST CAPABILITY</span><h3>AI professional roles</h3></div></div>
        <div class="wf-agent-grid">${agents.map(a=>'<article class="wf-agent"><span>'+esc(a.specialty)+'</span><h4>'+esc(a.title)+'</h4><p>'+esc(a.seniorityStandard)+'</p><small>'+esc((a.capabilities||[]).join(" · "))+'</small></article>').join("")}</div>
        <p class="wf-footnote">These are capability specifications, not claims that an AI system has a human career history, professional licence or 200 verified product launches. Human legal, clinical and research judgements remain with qualified people.</p>
      </section>
      ${privileged()? `
      <section class="wf-panel"><div class="wf-panel-heading"><div><span class="wf-kicker">ACCESS CONTROL</span><h3>Team accounts</h3></div></div>
        <form id="wf-user-form" class="wf-form wf-form-grid"><label>Team member name<input name="displayName" maxlength="120" required></label><label>Email<input name="email" type="email" required></label><label>Role<select name="role"><option value="specialist">Specialist</option><option value="reviewer">Independent reviewer</option><option value="director">Director</option><option value="viewer">Read-only viewer</option>${user.role==="owner"?'<option value="admin">Administrator</option>':""}</select></label><button class="wf-primary" type="submit">Create account</button></form>
        <div id="wf-user-list" class="wf-user-list">${users.map(u=>'<div><span><strong>'+esc(u.display_name||u.displayName)+'</strong><small>'+esc(u.email)+' · '+esc(u.role)+'</small></span><span>'+(u.is_active===false?"Inactive":"Active")+'</span></div>').join("")}</div>
      </section>`:""}
      ${reviewer()?'<section class="wf-panel"><div class="wf-panel-heading"><div><span class="wf-kicker">AUDIT TRAIL</span><h3>Recent governance events</h3></div><button id="wf-audit-refresh" class="wf-secondary" type="button">Load audit</button></div><div id="wf-audit-list" class="wf-audit-list"><p class="wf-empty">Audit entries load on request.</p></div></section>':""}
    `;
    $("wf-logout").addEventListener("click",logout);
    $("wf-refresh").addEventListener("click",refresh);
    const passwordForm=$("wf-password-form");
    if(passwordForm)passwordForm.addEventListener("submit",changePassword);
    const assignmentForm=$("wf-assignment-form");
    if(assignmentForm)assignmentForm.addEventListener("submit",createAssignment);
    const fieldReportForm=$("wf-field-report-form");
    if(fieldReportForm)fieldReportForm.addEventListener("submit",submitFieldReport);
    root.querySelectorAll(".wf-field-review-form").forEach(form=>form.addEventListener("submit",submitFieldReportReview));
    const userForm=$("wf-user-form");
    if(userForm)userForm.addEventListener("submit",createUser);
    const auditButton=$("wf-audit-refresh");
    if(auditButton)auditButton.addEventListener("click",loadAudit);
    root.querySelectorAll("[data-wf-status]").forEach(button=>button.addEventListener("click",async()=>{
      try{await request("/assignments/"+button.dataset.id,{method:"PATCH",body:JSON.stringify({status:button.dataset.wfStatus})});await refresh();}
      catch(error){notice(error.message,"error");}
    }));
    root.querySelectorAll(".wf-report-form").forEach(form=>form.addEventListener("submit",submitReport));
    root.querySelectorAll(".wf-review-form").forEach(form=>form.addEventListener("submit",submitReview));
  }
  async function changePassword(event) {
    event.preventDefault();const form=event.currentTarget,values=Object.fromEntries(new FormData(form));
    if(values.newPassword!==values.confirmPassword){notice("The new passwords do not match.","error");return;}
    try{
      await request("/change-password",{method:"POST",body:JSON.stringify({currentPassword:values.currentPassword,newPassword:values.newPassword})});
      form.reset();notice("Password changed. Other active sessions have been revoked.","success");
    }catch(error){notice(error.message,"error");}
  }
  async function submitFieldReport(event) {
    event.preventDefault();const form=event.currentTarget,values=Object.fromEntries(new FormData(form));
    values.accuracyConfirmed=values.accuracyConfirmed==="on";
    try {
      await request("/field-reports",{method:"POST",body:JSON.stringify(values)});
      form.reset();await refresh();
      notice("Field report saved centrally and added to the review record.","success");
    } catch(error){notice(error.message,"error");}
  }
  async function submitFieldReportReview(event) {
    event.preventDefault();const form=event.currentTarget;
    try {
      await request("/field-reports/"+form.dataset.fieldReviewId+"/reviews",{method:"POST",body:JSON.stringify(Object.fromEntries(new FormData(form)))});
      await refresh();notice("Field report review recorded in the audit trail.","success");
    } catch(error){notice(error.message,"error");}
  }
  async function createAssignment(event) {
    event.preventDefault();const form=event.currentTarget,values=Object.fromEntries(new FormData(form));
    const criteria=values.acceptanceCriteria.split("\n").map(x=>x.trim()).filter(Boolean);
    if(!values.assignedAgentId&&!values.assignedUserId){notice("Assign the work to an AI specialist role or a team member.","error");return;}
    try{await request("/assignments",{method:"POST",body:JSON.stringify({...values,acceptanceCriteria:criteria,assignedUserId:values.assignedUserId||null,assignedAgentId:values.assignedAgentId||null})});await refresh();notice("Assignment saved to the CampTech database.","success");}
    catch(error){notice(error.message,"error");}
  }
  async function createUser(event) {
    event.preventDefault();const form=event.currentTarget;
    try {
      const result=await request("/users",{method:"POST",body:JSON.stringify(Object.fromEntries(new FormData(form)))});
      form.reset();await loadWorkspace();
      notice("Account created for "+result.user.email+". Temporary password (shown once): "+result.temporaryPassword,"success");
    } catch(error){notice(error.message,"error");}
  }
  async function submitReport(event) {
    event.preventDefault();const form=event.currentTarget,values=Object.fromEntries(new FormData(form));
    const evidence=values.evidence.split("\n").map(x=>x.trim()).filter(Boolean);
    try{await request("/assignments/"+form.dataset.reportId+"/reports",{method:"POST",body:JSON.stringify({...values,evidence,commitSha:values.commitSha||null,testResults:{reportedBy:"workforce-ui"}})});await refresh();notice("Report submitted and placed in the independent review queue.","success");}
    catch(error){notice(error.message,"error");}
  }
  async function submitReview(event) {
    event.preventDefault();const form=event.currentTarget;
    try{await request("/assignments/"+form.dataset.reviewId+"/reviews",{method:"POST",body:JSON.stringify(Object.fromEntries(new FormData(form)))});await refresh();notice("Independent review recorded in the audit trail.","success");}
    catch(error){notice(error.message,"error");}
  }
  async function loadAudit() {
    try{const result=await request("/audit");$("wf-audit-list").innerHTML=(result.items||[]).map(item=>'<div><strong>'+esc(item.action)+'</strong><span>'+esc(item.actor||"System")+' · '+esc(date(item.createdAt))+'</span></div>').join("")||'<p class="wf-empty">No audit events recorded.</p>';}
    catch(error){notice(error.message,"error");}
  }
  async function refresh() {
    try{await loadWorkspace();notice("CampTech workforce data refreshed.","success");}
    catch(error){notice(error.message,"error");}
  }
  async function logout() {
    try{await request("/logout",{method:"POST"});}catch{}
    token=null;user=null;agents=[];users=[];assignments=[];fieldReports=[];
    await init();
  }
  async function init() {
    try {
      const status=await fetch(API+"/v1/workforce/status",{headers:{"Accept":"application/json"},cache:"no-store"}).then(async r=>{const data=await r.json();if(!r.ok)throw new Error(data.error||"Status unavailable");return data;});
      authScreen(status);
    } catch(error) {
      root.innerHTML='<div class="wf-auth-card"><h2>Workforce service unavailable</h2><p>'+esc(error.message)+'</p><p>Check the CampTech API deployment and database connection.</p></div>';
    }
  }
  init();
})();