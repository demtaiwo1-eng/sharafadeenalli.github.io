(() => {
  "use strict";
  const API=(window.CAMPTECH_CONFIG?.API_BASE_URL||"").replace(/\/$/,"");
  const $=(selector,root=document)=>root.querySelector(selector);
  const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const number=value=>Number(value||0).toLocaleString();
  const pct=value=>Number(value||0).toFixed(1)+"%";
  async function get(path){
    if(!API) throw new Error("API address is not configured");
    const response=await fetch(API+path,{headers:{Accept:"application/json"}});
    if(!response.ok) throw new Error("Monitoring service returned "+response.status);
    return response.json();
  }
  function detailsWrap(elements,summary,id){
    const present=elements.map(selector=>$(selector)).filter(Boolean);
    if(!present.length||$("#"+id))return;
    const box=document.createElement("details");
    box.className="cc-advanced-details";
    box.id=id;
    const label=document.createElement("summary");
    label.textContent=summary;
    box.append(label);
    present[0].parentNode.insertBefore(box,present[0]);
    present.forEach(element=>box.append(element));
  }
  function installCommandCentre(){
    const home=$("#view-home");
    if(!home||$("#client-command-centre"))return;
    const panel=document.createElement("section");
    panel.className="client-command-centre";
    panel.id="client-command-centre";
    panel.setAttribute("aria-labelledby","client-command-title");
    panel.innerHTML=`
      <div class="cc-heading">
        <div><span class="eyebrow">YOUR MONITORING BRIEF</span><h2 id="client-command-title">What is happening, and what needs attention?</h2><p>Plain-language summary of collected public information. Numbers describe accessible records, not everyone’s views.</p></div>
        <button class="btn secondary" type="button" id="cc-refresh">Refresh brief</button>
      </div>
      <div class="cc-kpis" id="cc-kpis"><div class="cc-loading">Preparing your monitoring brief…</div></div>
      <div class="cc-advice-head"><h3>Recommended next steps</h3><span id="cc-generated">Waiting for live data</span></div>
      <div class="cc-recommendations" id="cc-recommendations"><div class="cc-loading">Checking evidence and source health…</div></div>
      <details class="cc-team-details" id="cc-team-details">
        <summary>Monitoring team tools and source coverage</summary>
        <div class="cc-watchlist" id="cc-watchlist"><p>Checking the public Page watchlist…</p></div>
        <div class="cc-webhook" id="cc-webhook"><p>Checking Meta webhook readiness…</p></div>
        <div class="cc-insights" id="cc-insights"><p>Checking selected Page Insights…</p></div>
        <div class="cc-source-health" id="cc-source-health"><p>Checking source health…</p></div>
        <p class="cc-privacy-note">A watched Page is checked only through Meta’s permitted Graph API access. Public Pages you do not manage require Meta Page Public Content Access approval. No automatic liking, following or artificial engagement is used.</p>
        <p><a href="#integrations" data-go="integrations">Open account connections and source settings →</a></p>
      </details>`;
    const heading=$(".dashboard-heading",home);
    if(heading)heading.insertAdjacentElement("afterend",panel);else home.prepend(panel);
    $("#cc-refresh",panel).addEventListener("click",loadBrief);
    panel.addEventListener("click",event=>{
      const link=event.target.closest("[data-go]");
      if(link){event.preventDefault();document.querySelector('[data-view="integrations"]')?.click();}
    });
    loadBrief();
  }
  function recommendation(title,body,level="info"){
    return '<article class="cc-recommendation cc-'+level+'"><span class="cc-level">'+(level==="urgent"?"Needs attention":level==="watch"?"Watch":"Insight")+'</span><div><h4>'+esc(title)+'</h4><p>'+esc(body)+'</p></div></article>';
  }
  async function loadBrief(){
    const kpis=$("#cc-kpis"),advice=$("#cc-recommendations"),stamp=$("#cc-generated");
    if(!kpis||!advice)return;
    kpis.innerHTML='<div class="cc-loading">Refreshing the monitoring brief…</div>';
    advice.innerHTML="";
    try{
      const [performance,coverage,watchlist,webhook]=await Promise.all([
        get("/v1/monitoring/performance?days=30"),
        get("/v1/monitoring/coverage"),
        get("/v1/monitoring/page-watchlist"),
        get("/v1/monitoring/webhook-readiness")
      ]);
      const sample=performance.sample||{},metrics=performance.metrics||{};
      const providers=coverage.providers||[];
      const successful=providers.filter(item=>item.status==="succeeded").length;
      const sourceRate=providers.length?successful/providers.length*100:0;
      const publicFacebook=providers.find(item=>item.platform==="facebook")?.diagnostics||{};
      const watched=Number(watchlist.count||0);
      const recent=Number(metrics.recent7Posts||0);
      const previous=Number(metrics.previous7Posts||0);
      const growth=metrics.discussionGrowthPct==null?null:Number(metrics.discussionGrowthPct);
      kpis.innerHTML=[
        ['Collected posts',number(sample.posts),'Last 30 days'],
        ['Mention velocity',Number(metrics.mentionVelocityPerDay||0).toFixed(2)+'/day','Average collected posts per day'],
        ['Comments collected',number(sample.comments),'From accessible sources'],
        ['Questions in comments',pct(metrics.questionSharePct),'Question-mark indicators'],
        ['Source checks succeeding',providers.length?pct(sourceRate):'—',successful+' of '+providers.length+' sources']
      ].map(item=>'<article class="cc-kpi"><span>'+esc(item[0])+'</span><strong>'+esc(item[1])+'</strong><small>'+esc(item[2])+'</small></article>').join("");
      const items=[];
      if(!Number(sample.posts||0)) items.push(recommendation("Build the evidence base","No matching post records were returned in this 30-day sample. Confirm that approved sources are connected and that scheduled collection is running.","watch"));
      else if(Number(metrics.questionSharePct||0)>35) items.push(recommendation("Prepare a clear public FAQ",pct(metrics.questionSharePct)+" of collected comments contain question marks. Review the source-linked questions and prepare factual answers with dates and primary-source links.","watch"));
      if(Number(sample.posts||0)>=10&&Number(metrics.commentCoveragePct||0)<20) items.push(recommendation("Check comment access","Fewer than one in five collected posts has a stored comment. Confirm the relevant provider comment permissions and compare only sources with equivalent access.","watch"));
      if(growth!==null&&recent+previous>0&&growth>=30) items.push(recommendation("Review the recent discussion increase","The number of collected posts in the latest seven days is up "+growth.toFixed(1)+"% against the previous seven days. Inspect the underlying topics and verify claims before publishing a response.","watch"));
      if(providers.length&&sourceRate<80) items.push(recommendation("Restore source coverage",successful+" of "+providers.length+" configured sources succeeded on their latest recorded run. Check expired authorisations, permissions, quotas and provider errors.","urgent"));
      if(watched===0) items.push(recommendation("Set up a public Facebook Page watchlist","Add approved public Page IDs to META_WATCH_PAGE_IDS in the backend environment. Pages not managed by the connected account require Meta Page Public Content Access approval.","info"));
      else if(Number(publicFacebook.publicPagesChecked||0)<watched||Number(publicFacebook.publicPageErrors||0)>0) items.push(recommendation("Review public Page access",Number(publicFacebook.publicPagesChecked||0)+" of "+watched+" configured Pages were read on the latest Facebook run. If access fails, request Meta Page Public Content Access and reconnect after approval.","urgent"));
      if(!items.length) items.push(recommendation("Continue evidence-led monitoring","Current checks do not show a threshold breach. Keep reviewing source-linked records and update the brief as new data arrives."));
      advice.innerHTML=items.join("");
      stamp.textContent="Updated "+new Date().toLocaleTimeString();
      const ids=watchlist.pageIds||[];
      $("#cc-webhook").innerHTML='<h4>Meta event notifications</h4><p><strong>Callback URL:</strong> <code>'+esc(webhook.callbackUrl)+'</code></p><p>Verification token: <strong>'+(webhook.verificationTokenConfigured?'configured':'not configured')+'</strong> · Meta app secret: <strong>'+(webhook.appSecretConfigured?'configured':'not configured')+'</strong> · System User token: <strong>'+(webhook.systemUserTokenConfigured?'configured':'not configured')+'</strong></p><p>Subscribe the Meta app to Facebook Page <code>feed</code> events and Instagram <code>comments</code>/<code>mentions</code> events. The Page or professional account must also be subscribed and Meta must approve the relevant permissions.</p><p>Set a long random <code>META_WEBHOOK_VERIFY_TOKEN</code> privately in Render. Do not paste it into this dashboard or chat. Webhook events trigger a fresh permitted collection; they do not bypass provider permissions.</p><p><a href="https://github.com/demtaiwo1-eng/sharafadeenalli/blob/main/META_MONITORING_SETUP.md" target="_blank" rel="noopener noreferrer">Open the Meta setup guide →</a></p>';
      $("#cc-watchlist").innerHTML=watched?'<p><strong>'+watched+' Page IDs configured</strong></p><div class="cc-page-ids">'+ids.map(id=>'<code>'+esc(id)+'</code>').join("")+'</div><p>To change this list, edit <code>META_WATCH_PAGE_IDS</code> in the backend service environment and redeploy. IDs are configuration only; they do not prove that Meta has approved access.</p>':'<p><strong>No public Pages are on the watchlist yet.</strong></p><p>In the backend service environment, set <code>META_WATCH_PAGE_IDS</code> to comma-separated public Facebook Page IDs. Keep this list focused on Pages relevant to the monitoring brief.</p>';
      const facebookDiagnostics=providers.find(item=>item.platform==="facebook")?.diagnostics||{};
      const pageInsights=facebookDiagnostics.pageInsights||[];
      $("#cc-insights").innerHTML='<h4>Owned Facebook Page performance</h4>'+(pageInsights.length?pageInsights.map(item=>'<article class="cc-insights-card"><strong>'+esc(item.pageName)+'</strong><span>'+number(item.mediaViews)+' media views</span><span>'+number(item.uniqueMediaViews)+' unique views</span><span>'+number(item.postEngagements)+' post engagements</span><span>Engagement per unique view: '+(item.engagementPerUniqueViewPct==null?'—':pct(item.engagementPerUniqueViewPct))+'</span><small>Latest followers value: '+esc(item.latestFollows??'not returned')+' · '+esc(item.period)+'</small></article>').join(""):'<p>No selected Page Insights have been collected. Set <code>META_INSIGHTS_PAGE_IDS</code> to IDs of Pages you manage and can perform the ANALYZE task on. This is separate from public Page monitoring.</p>')+'<p>Meta requires <code>read_insights</code>, <code>pages_read_engagement</code> and the Page ANALYZE task. Insights are only available for eligible Pages with at least 100 likes; most metrics update daily.</p>';
      $("#cc-source-health").innerHTML='<p>Median response time: not available until the collector can distinguish an authorised Page response from another commenter. Subject-wide interaction rate: not available for public watchlist posts; owned Page engagement per unique view appears above when Insights access is approved.</p>'+(providers.length?providers.map(item=>{
        const d=item.diagnostics||{};
        const label=item.platform==="facebook"&&d.publicPagesConfigured?Number(d.publicPagesChecked||0)+" of "+Number(d.publicPagesConfigured)+" public Pages checked":"";
        return '<div class="cc-source-row"><strong>'+esc(item.platform)+'</strong><span class="cc-status cc-status-'+esc(item.status||"unknown")+'">'+esc(String(item.status||"unknown").replaceAll("_"," "))+'</span><small>'+esc(label||Number(item.postsSeen||0)+" matching records saved · "+Number(item.errors||0)+" errors")+'</small></div>';
      }).join(""):'<p>No collection runs have been recorded yet.</p>');
    }catch(error){
      kpis.innerHTML='<div class="cc-loading">The live summary is unavailable: '+esc(error.message)+'. The main dashboard remains available; check the API connection.</div>';
      advice.innerHTML=recommendation("Check the monitoring service","Refresh after the API and database connection are available.","watch");
      stamp.textContent="Live data unavailable";
    }
  }
  function simplifyAdvancedAreas(){
    detailsWrap(["#view-monitoring .provider-coverage","#view-monitoring .recent-panel"],"Source diagnostics and collected records","cc-monitoring-diagnostics");
    detailsWrap(["#view-monitoring .keyword-insights-panel","#view-monitoring .discourse-analytics"],"Advanced analytics for monitoring teams","cc-advanced-analytics");
    detailsWrap(["#view-integrations .personal-session-panel","#view-integrations .integration-toolbar","#view-integrations #integration-groups"],"Additional platform and manual research tools","cc-platform-tools");
  }
  function start(){
    installCommandCentre();
    simplifyAdvancedAreas();
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});else start();
})();
