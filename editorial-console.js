(() => {
  const API=(window.CAMPTECH_CONFIG?.API_BASE_URL||"").replace(/\/$/,"");
  const $=selector=>document.querySelector(selector);
  const esc=value=>String(value??"").replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
  let token="";
  let selectedPosts=[];
  function status(message,error=false){const el=$("#editorial-status");if(el){el.textContent=message;el.dataset.state=error?"error":"ok";}}
  async function request(path,options={}){
    if(!API)throw new Error("API_BASE_URL is not configured");
    const response=await fetch(API+path,{...options,headers:{Accept:"application/json","Content-Type":"application/json",Authorization:"Bearer "+token,...(options.headers||{})}});
    const body=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(body.note||body.error||("API returned "+response.status));
    return body;
  }
  function unlock(){
    token=$("#editorial-admin-token").value.trim();
    if(!token){status("Enter the administrator key to continue.",true);return;}
    $("#editorial-review-panel").hidden=false;
    $("#editorial-programme-panel").hidden=false;
    $("#editorial-programmes-panel").hidden=false;
    status("Checking access and loading the editorial queue…");
    Promise.all([loadQueue(),loadProgrammes()]).then(()=>status("Editorial workspace connected.")).catch(error=>{lock(false);status(error.message,true);});
  }
  function lock(clear=true){
    token="";
    if(clear)$("#editorial-admin-token").value="";
    ["#editorial-review-panel","#editorial-programme-panel","#editorial-programmes-panel"].forEach(selector=>$(selector).hidden=true);
    $("#editorial-queue").innerHTML='<div class="empty-state">Unlock the workspace to load real collected records.</div>';
    $("#editorial-programmes").innerHTML='<div class="empty-state">Workspace locked.</div>';
    selectedPosts=[];
    renderPostSelect();
    status("Locked. Administrator key cleared from memory.");
  }
  function renderPostSelect(){
    const select=$("#editorial-post-select");
    if(!select)return;
    const choices=selectedPosts.filter(post=>post.reviewDecision==="verified"&&post.selectedForPromotion);
    select.innerHTML='<option value="">Choose a verified post</option>'+choices.map(post=>'<option value="'+esc(post.id)+'">'+esc(post.platform)+' · '+esc(post.text.slice(0,90))+'</option>').join("");
  }
  async function reviewPost(id,decision,selected){
    const evidence=$("#evidence-"+id)?.value.trim()||"";
    const correction=$("#correction-"+id)?.value.trim()||"";
    if(evidence.length<12){status("Add a meaningful evidence note before saving the review.",true);return;}
    try{
      await request("/v1/admin/editorial/posts/"+encodeURIComponent(id)+"/review",{method:"POST",body:JSON.stringify({decision,evidenceNotes:evidence,correctionNotes:correction,selectedForPromotion:selected,reviewerLabel:"CampTech administrator"})});
      status("Human review saved.");
      await loadQueue();
    }catch(error){status(error.message,true);}
  }
  async function loadQueue(){
    const result=await request("/v1/admin/editorial/queue?limit=80");
    selectedPosts=result.items||[];
    const target=$("#editorial-queue");
    if(!selectedPosts.length){target.innerHTML='<div class="empty-state">No collected public posts are available for review.</div>';renderPostSelect();return;}
    target.innerHTML=selectedPosts.map(post=>{
      const quality=post.evidenceReadiness||{},checks=quality.checks||{};
      const checkHtml=Object.entries(checks).map(([key,value])=>'<span class="'+(value.passed?"pass":"pending")+'">'+esc(key.replace(/[A-Z]/g," $&"))+' '+value.score+'/'+value.max+'</span>').join("");
      const disabled=post.reviewDecision==="excluded"?' disabled':"";
      return '<article class="editorial-post"><div class="editorial-post-head"><div><span class="editorial-source">'+esc(post.platform)+' · '+esc(new Date(post.publishedAt).toLocaleString())+'</span><h3>'+esc(post.authorHandle||"Public source record")+'</h3></div><div class="editorial-score"><strong>'+Number(quality.score||0)+'</strong><small>/100 evidence</small></div></div><p class="editorial-post-text">'+esc(post.text)+'</p><p><a href="'+esc(post.sourceUrl)+'" target="_blank" rel="noopener noreferrer">Open original source ↗</a></p><div class="editorial-checks">'+checkHtml+'</div><p class="editorial-decision">Latest decision: <b>'+esc(post.reviewDecision||"unreviewed")+'</b> · '+esc(quality.label||"Needs review")+'</p><label>Evidence / fact-check notes<textarea id="evidence-'+esc(post.id)+'" rows="2" maxlength="3000" placeholder="Record source checks, corroboration and any uncertainty"></textarea></label><label>Correction note (optional)<textarea id="correction-'+esc(post.id)+'" rows="2" maxlength="3000" placeholder="Record corrections or context"></textarea></label><div class="editorial-actions"><button class="btn primary" type="button" data-review="'+esc(post.id)+'" data-decision="verified">Verify & select for promotion review</button><button class="btn secondary" type="button" data-review="'+esc(post.id)+'" data-decision="needs_revision">Needs revision</button><button class="btn secondary" type="button" data-review="'+esc(post.id)+'" data-decision="excluded">Exclude</button></div></article>';
    }).join("");
    renderPostSelect();
  }
  async function loadProgrammes(){
    const result=await request("/v1/admin/editorial/programmes");
    const target=$("#editorial-programmes");
    const programmes=result.programmes||[];
    if(!programmes.length){target.innerHTML='<div class="empty-state">No 14-day tracking records yet. Verify and select a post to create the first record.</div>';return;}
    target.innerHTML=programmes.map(item=>{
      const budget=Number(item.approvedBudget||0),spend=Number(item.totalSpend||0),remaining=Math.max(0,budget-spend),percent=budget?Math.min(100,spend/budget*100):0;
      const dailyRows=(item.dailyMetrics||[]).map(day=>'<tr><td>'+esc(day.metricDate)+'</td><td>'+Number(day.reach||0).toLocaleString()+'</td><td>'+Number(day.impressions||0).toLocaleString()+'</td><td>'+Number(day.clicks||0).toLocaleString()+'</td><td>'+Number(day.interactions||0).toLocaleString()+'</td><td>'+esc(item.currency)+' '+Number(day.spend||0).toFixed(2)+'</td></tr>').join('');
      const dailyTable=dailyRows?'<div class="editorial-daily-wrap"><h4>Daily results</h4><table class="editorial-daily"><thead><tr><th>Date</th><th>Reach</th><th>Impressions</th><th>Clicks</th><th>Interactions</th><th>Spend</th></tr></thead><tbody>'+dailyRows+'</tbody></table></div>':'<p class="editorial-reference">No daily results have been entered yet.</p>';
      return '<article class="editorial-programme"><div class="editorial-programme-head"><div><span class="editorial-source">'+esc(item.status)+' · '+esc(item.startsOn)+' to '+esc(item.endsOn)+'</span><h3>'+esc(item.title)+'</h3><p>'+esc(item.postExcerpt||"")+'</p><a href="'+esc(item.sourceUrl)+'" target="_blank" rel="noopener noreferrer">Original post ↗</a></div><strong>'+esc(item.currency)+' '+budget.toLocaleString()+'</strong></div><div class="editorial-budget"><span>Spend: '+esc(item.currency)+' '+spend.toFixed(2)+'</span><span>Remaining: '+esc(item.currency)+' '+remaining.toFixed(2)+'</span><div><i style="width:'+percent+'%"></i></div></div><div class="editorial-kpis"><span>Reach <b>'+Number(item.reach||0).toLocaleString()+'</b></span><span>Impressions <b>'+Number(item.impressions||0).toLocaleString()+'</b></span><span>Clicks <b>'+Number(item.clicks||0).toLocaleString()+'</b></span><span>Interactions <b>'+Number(item.interactions||0).toLocaleString()+'</b></span></div><p class="editorial-reference">External ad reference: '+esc(item.externalAdReference||"Not recorded")+'</p>'+dailyTable+'<details><summary>Record daily results / update status</summary><form class="editorial-metric-form" data-metric="'+esc(item.id)+'"><label>Metric date<input type="date" name="metricDate" required></label><label>Reach<input type="number" name="reach" min="0" step="1" value="0" required></label><label>Impressions<input type="number" name="impressions" min="0" step="1" value="0" required></label><label>Clicks<input type="number" name="clicks" min="0" step="1" value="0" required></label><label>Interactions<input type="number" name="interactions" min="0" step="1" value="0" required></label><label>Spend today<input type="number" name="spend" min="0" step="0.01" value="0" required></label><button class="btn secondary" type="submit">Save daily metrics</button></form><form class="editorial-status-form" data-status="'+esc(item.id)+'"><label>Status<select name="status"><option '+(item.status==="planned"?"selected":"")+' value="planned">Planned</option><option '+(item.status==="live"?"selected":"")+' value="live">Live</option><option '+(item.status==="paused"?"selected":"")+' value="paused">Paused</option><option '+(item.status==="completed"?"selected":"")+' value="completed">Completed</option></select></label><label>External ad reference<input name="externalAdReference" value="'+esc(item.externalAdReference||"")+'" placeholder="Required when marking live"></label><button class="btn secondary" type="submit">Save status</button></form></details></article>';
    }).join("");
  }
  $("#editorial-unlock")?.addEventListener("click",unlock);
  $("#editorial-lock")?.addEventListener("click",()=>lock(true));
  $("#editorial-refresh")?.addEventListener("click",()=>loadQueue().then(()=>status("Review queue refreshed.")).catch(e=>status(e.message,true)));
  $("#editorial-programmes-refresh")?.addEventListener("click",()=>loadProgrammes().then(()=>status("Programme records refreshed.")).catch(e=>status(e.message,true)));
  $("#editorial-queue")?.addEventListener("click",event=>{
    const button=event.target.closest("[data-review]");
    if(!button)return;
    reviewPost(button.dataset.review,button.dataset.decision,button.dataset.decision==="verified");
  });
  $("#editorial-programme-form")?.addEventListener("submit",async event=>{
    event.preventDefault();
    const postId=$("#editorial-post-select").value;
    if(!postId){status("Select a verified post first.",true);return;}
    const body={postId,title:$("#editorial-programme-title").value,startsOn:$("#editorial-start-date").value,approvedBudget:Number($("#editorial-budget").value),currency:$("#editorial-currency").value,approvedBy:"CampTech administrator",adAuthorizationConfirmed:$("#editorial-authorised").checked,disclaimerConfirmed:$("#editorial-disclaimer").checked,policyReviewed:$("#editorial-policy").checked};
    try{await request("/v1/admin/editorial/programmes",{method:"POST",body:JSON.stringify(body)});event.target.reset();status("14-day tracking record created. No ad was launched.");await loadProgrammes();}
    catch(error){status(error.message,true);}
  });
  $("#editorial-programmes")?.addEventListener("submit",async event=>{
    event.preventDefault();
    const metric=event.target.closest("[data-metric]");
    const programme=event.target.closest("[data-status]");
    try{
      if(metric){const form=new FormData(metric);const body=Object.fromEntries(form.entries());["reach","impressions","clicks","interactions","spend"].forEach(key=>body[key]=Number(body[key]));await request("/v1/admin/editorial/programmes/"+encodeURIComponent(metric.dataset.metric)+"/metrics",{method:"POST",body:JSON.stringify(body)});status("Daily metrics saved.");await loadProgrammes();}
      else if(programme){const form=new FormData(programme);await request("/v1/admin/editorial/programmes/"+encodeURIComponent(programme.dataset.status)+"/status",{method:"PATCH",body:JSON.stringify(Object.fromEntries(form.entries()))});status("Programme status saved.");await loadProgrammes();}
    }catch(error){status(error.message,true);}
  });
  $("#editorial-start-date")?.setAttribute("min",new Date().toISOString().slice(0,10));
  lock(false);
})();