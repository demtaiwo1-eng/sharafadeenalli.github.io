(() => {
  const API=(window.CAMPTECH_CONFIG?.API_BASE_URL||"").replace(/\/$/,"");
  const $=selector=>document.querySelector(selector);
  const esc=value=>String(value??"").replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
  let token="", criteria=[];
  const endpoint="/v1/admin/presence";
  function status(message,error=false){const el=$("#presence-kpi-status");if(el){el.textContent=message;el.dataset.state=error?"error":"ok";}}
  async function request(path,options={}){
    if(!API)throw new Error("API_BASE_URL is not configured");
    const response=await fetch(API+endpoint+path,{...options,headers:{Accept:"application/json","Content-Type":"application/json",Authorization:"Bearer "+token,...(options.headers||{})}});
    const body=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(body.note||body.error||("API returned "+response.status));
    return body;
  }
  function unlock(){
    token=$("#presence-admin-token").value.trim();
    if(!token){status("Enter the administrator key to continue.",true);return;}
    $("#presence-kpi-workspace").hidden=false;
    status("Checking KPI evidence and loading the audit workspace…");
    Promise.all([loadScore(),loadEvidence(),loadCriteria()]).then(()=>status("Presence KPI workspace connected.")).catch(error=>{lock(false);status(error.message,true);});
  }
  function lock(clear=true){
    token="";
    if(clear)$("#presence-admin-token").value="";
    $("#presence-kpi-workspace").hidden=true;
    $("#presence-kpi-score").innerHTML='<div class="empty-state">Unlock to load verified evidence.</div>';
    $("#presence-kpi-evidence-list").innerHTML='<div class="empty-state">Workspace locked.</div>';
    status("Locked. Administrator key cleared from memory.");
  }
  function renderScore(data){
    const target=$("#presence-kpi-score");
    const state=data.status==="fully_measured"?"Fully measured":data.status==="provisional"?"Provisional — evidence gaps remain":"Not measured";
    target.innerHTML='<div class="presence-kpi-overview"><div><span class="presence-kpi-label">Audited presence score</span><div class="presence-kpi-number">'+Number(data.score).toFixed(1)+'<small>/100</small></div><div class="presence-kpi-meter"><i style="width:'+Math.max(0,Math.min(100,data.score))+'%"></i></div><p class="presence-kpi-state">'+esc(state)+' · Target '+Number(data.target)+'%</p></div><div class="presence-kpi-stat"><b>'+Number(data.evidenceCoverage).toFixed(1)+'%</b><span>Evidence coverage</span><small>'+data.measuredCriteria+' of '+data.totalCriteria+' criteria measured</small></div><div class="presence-kpi-stat"><b>'+(data.targetReached?"Reached":"Not reached")+'</b><span>75% threshold</span><small>Target is a threshold, not a guarantee.</small></div></div><p class="presence-kpi-formula">'+esc(data.formula)+'</p><p class="presence-kpi-generated">Calculated '+esc(new Date(data.generatedAt).toLocaleString())+'</p><div class="presence-kpi-components">'+data.components.map(component=>'<article class="presence-kpi-component"><div class="presence-kpi-component-head"><div><h3>'+esc(component.title)+'</h3><small>'+component.earnedPoints.toFixed(2)+' / '+component.weight+' points · '+component.measuredCriteria+'/'+component.totalCriteria+' criteria evidenced</small></div><b>'+component.score.toFixed(1)+'%</b></div><div class="presence-kpi-meter"><i style="width:'+Math.max(0,Math.min(100,component.score))+'%"></i></div><div class="presence-kpi-criteria">'+component.criteria.map(item=>'<div class="presence-kpi-criterion"><div><strong>'+esc(item.title)+'</strong><small>'+esc(item.description)+'</small></div><span>'+item.earnedPoints.toFixed(2)+'/'+Number(item.points).toFixed(2)+' pts</span>'+(item.evidence?'<div class="presence-kpi-proof"><a href="'+esc(item.evidence.evidenceUrl)+'" target="_blank" rel="noopener noreferrer">Evidence ↗</a><span>'+Number(item.evidence.numerator)+' / '+Number(item.evidence.denominator)+' · verified by '+esc(item.evidence.verifiedBy)+' · valid until '+esc(new Date(item.evidence.validUntil).toLocaleDateString())+'</span></div>':'<div class="presence-kpi-proof pending">No current verified evidence — 0 points</div>')+'</div>').join("")+'</div></article>').join("")+'</div>';
  }
  async function loadScore(){const data=await request("/score");renderScore(data);}
  async function loadCriteria(){
    const result=await request("/criteria");criteria=result.items||[];
    $("#presence-criterion").innerHTML=criteria.map(item=>'<option value="'+esc(item.criterionKey)+'" data-freshness-days="'+Number(item.freshnessDays)+'">'+esc(item.title)+' ('+Number(item.points)+' pts)</option>').join("");
  }
  async function loadEvidence(){
    const result=await request("/evidence"),items=result.items||[];
    const target=$("#presence-kpi-evidence-list");
    if(!items.length){target.innerHTML='<div class="empty-state">No evidence submitted yet. Add an evidence record above; it contributes zero until reviewed and verified.</div>';return;}
    target.innerHTML=items.map(item=>'<article class="presence-kpi-evidence"><div><b>'+esc(item.criterionTitle)+'</b><span class="presence-kpi-badge '+esc(item.verificationStatus)+'">'+esc(item.verificationStatus)+'</span></div><p>'+esc(item.evidenceNotes)+'</p><p><a href="'+esc(item.evidenceUrl)+'" target="_blank" rel="noopener noreferrer">Open evidence source ↗</a> · '+Number(item.numerator)+' / '+Number(item.denominator)+' · observed '+esc(new Date(item.observedAt).toLocaleDateString())+' · valid until '+esc(new Date(item.validUntil).toLocaleDateString())+'</p>'+(item.verificationStatus==="pending"?'<div class="presence-kpi-review"><label>Reviewer name<input data-reviewer="'+esc(item.id)+'" maxlength="120" placeholder="Your name / role"></label><label>Review note<input data-review-note="'+esc(item.id)+'" maxlength="1000" placeholder="Why this evidence is valid or rejected (10+ characters)"></label><button class="btn secondary" type="button" data-presence-review="'+esc(item.id)+'" data-decision="verified">Verify</button><button class="btn text-btn" type="button" data-presence-review="'+esc(item.id)+'" data-decision="rejected">Reject</button></div>':'<small>Submitted by '+esc(item.submittedBy)+' · reviewed by '+esc(item.verifiedBy||"—")+'</small>')+'<details><summary>Audit trail</summary><div data-audit="'+esc(item.id)+'">Open to load immutable review history.</div></details></article>').join("");
  }
  $("#presence-kpi-unlock")?.addEventListener("click",unlock);
  $("#presence-kpi-lock")?.addEventListener("click",()=>lock(true));
  $("#presence-kpi-refresh")?.addEventListener("click",()=>Promise.all([loadScore(),loadEvidence()]).then(()=>status("KPI and evidence refreshed.")).catch(e=>status(e.message,true)));
  $("#presence-kpi-evidence-form")?.addEventListener("submit",async event=>{
    event.preventDefault();const form=new FormData(event.target);
    const body=Object.fromEntries(form.entries());
    body.numerator=Number(body.numerator);body.denominator=Number(body.denominator);
    body.observedAt=new Date(body.observedAt).toISOString();body.validUntil=new Date(body.validUntil+"T23:59:59").toISOString();
    try{await request("/evidence",{method:"POST",body:JSON.stringify(body)});event.target.reset();$("#presence-observed-at").value=new Date().toISOString().slice(0,10);$("#presence-valid-until").value=new Date(Date.now()+7*86400000).toISOString().slice(0,10);status("Evidence submitted for human review. It has not increased the score yet.");await loadEvidence();}
    catch(error){status(error.message,true);}
  });
  $("#presence-editorial-generate")?.addEventListener("click",async event=>{
    const button=event.currentTarget;
    const criterionKey=$("#presence-editorial-criterion")?.value||"";
    const submittedBy=$('#presence-kpi-evidence-form [name="submittedBy"]')?.value.trim()||"CampTech editorial operator";
    button.disabled=true;
    status("Calculating evidence from the complete rolling 30-day editorial sample…");
    try{
      const result=await request("/from-editorial",{method:"POST",body:JSON.stringify({criterionKey,submittedBy})});
      status("Pending KPI evidence created from "+result.sample.numerator+"/"+result.sample.denominator+" editorial records. It contributes zero until independently reviewed.");
      await Promise.all([loadEvidence(),loadScore()]);
    }catch(error){status(error.message,true);}
    finally{button.disabled=false;}
  });
  $("#presence-kpi-evidence-list")?.addEventListener("click",async event=>{
    const button=event.target.closest("[data-presence-review]");
    if(button){
      const id=button.dataset.presenceReview,reviewer=$('[data-reviewer="'+id+'"]')?.value.trim()||"",note=$('[data-review-note="'+id+'"]')?.value.trim()||"";
      try{await request("/evidence/"+encodeURIComponent(id)+"/review",{method:"POST",body:JSON.stringify({decision:button.dataset.decision,reviewerLabel:reviewer,note})});status("Evidence review recorded in the audit log.");await Promise.all([loadScore(),loadEvidence()]);}
      catch(error){status(error.message,true);}return;
    }
    const summary=event.target.closest("summary");
    if(summary){const details=summary.parentElement,holder=details.querySelector("[data-audit]");if(holder&&!holder.dataset.loaded){try{const result=await request("/audit/"+encodeURIComponent(holder.dataset.audit));holder.innerHTML=(result.items||[]).map(row=>'<p>'+esc(row.action)+' · '+esc(row.actorLabel)+' · '+esc(new Date(row.createdAt).toLocaleString())+'<br>'+esc(row.note)+'</p>').join("")||"No audit events.";holder.dataset.loaded="1";}catch(error){holder.textContent=error.message;}}}
  });
  $("#presence-observed-at").value=new Date().toISOString().slice(0,10);
  $("#presence-valid-until").value=new Date(Date.now()+14*86400000).toISOString().slice(0,10);
  lock(false);
})();