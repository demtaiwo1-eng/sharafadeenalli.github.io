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
      
      <section class="cc-live-search" aria-live="polite">
        <div><span class="eyebrow">RAPID PUBLIC-POST SCANNER</span><strong>Bluesky live search</strong><small id="cc-live-search-detail">Waiting for first scan…</small></div>
        <span id="cc-live-search-state" class="cc-status">Starting</span>
      </section>
<div class="cc-kpis" id="cc-kpis"><div class="cc-loading">Preparing your monitoring brief…</div></div>
<section class="cc-recent-feed" aria-labelledby="cc-recent-title">
        <div class="cc-section-head"><div><span class="eyebrow">LATEST MATCHES</span><h3 id="cc-recent-title">Recently collected posts</h3><p id="cc-feed-updated">Waiting for the latest public records…</p></div><span class="cc-feed-live"><i></i> Auto refresh · 5 sec</span></div>
        <div id="cc-recent-posts" class="cc-recent-posts"><div class="cc-loading">Loading recent public posts…</div></div>
      </section>
      <section class="cc-whatsapp" aria-labelledby="cc-whatsapp-title">
        <div class="cc-whatsapp-head"><div><span class="eyebrow">BUSINESS MESSAGING</span><h3 id="cc-whatsapp-title">CampTech WhatsApp Business</h3><p>One CampTech business account · inbound messages · delivery status · approved templates</p></div><span id="cc-whatsapp-status" class="cc-status">Checking connection…</span></div>
        <div id="cc-whatsapp-readiness" class="cc-whatsapp-readiness">Checking Cloud API configuration…</div>
        <details class="cc-whatsapp-admin"><summary>Open the private WhatsApp inbox</summary>
          <p>Enter the server admin token only when you are authorised. It is kept in this page's memory and is not saved to browser storage.</p>
          <label for="cc-whatsapp-token">CampTech admin API token</label>
          <input id="cc-whatsapp-token" type="password" autocomplete="off" spellcheck="false" placeholder="Paste the private admin token">
          <button type="button" class="btn secondary" id="cc-whatsapp-load">Load recent conversations</button>
          <div id="cc-whatsapp-inbox" aria-live="polite"><p>Inbox is private and will load after admin authentication.</p></div>
        </details>
      </section>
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
    $("#cc-whatsapp-load",panel).addEventListener("click",loadWhatsAppInbox);
    loadWhatsAppStatus();
    loadLiveSearchStatus();
    loadRecentPosts();
    setInterval(loadLiveSearchStatus,5000);
    setInterval(loadRecentPosts,5000);
    setInterval(loadWhatsAppStatus,30000);
    setInterval(loadBrief,15000);
    panel.addEventListener("click",event=>{
      const link=event.target.closest("[data-go]");
      if(link){event.preventDefault();document.querySelector('[data-view="integrations"]')?.click();}
    });
    loadBrief();
  }


  async function loadLiveSearchStatus(){
    const state=$("#cc-live-search-state"),detail=$("#cc-live-search-detail");
    if(!state||!detail)return;
    try{
      const data=await get("/v1/monitoring/live-search-status");
      const label=String(data.status||"unknown").replaceAll("_"," ");
      state.textContent=label;
      state.className="cc-status "+(data.status==="succeeded"?"cc-status-succeeded":data.status==="rate_limited"?"cc-status-partial":"cc-status-failed");
      detail.textContent=(data.lastCheckedAt?"Last scan "+new Date(data.lastCheckedAt).toLocaleTimeString():"Waiting for scan")+" · "+number(data.postsReturned)+" matching results · "+number(data.newPosts)+" new records"+(data.retryAfterMs? " · backoff "+Math.ceil(data.retryAfterMs/1000)+"s":"");
    }catch(error){state.textContent="Unavailable";state.className="cc-status cc-status-failed";detail.textContent=error.message;}
  }
  async function loadRecentPosts(){
    const target=$("#cc-recent-posts"),stamp=$("#cc-feed-updated");
    if(!target)return;
    try{
      const data=await get("/v1/monitoring/collected?limit=8");
      const rows=data.items||[];
      target.innerHTML=rows.length?rows.map(row=>{
        const source=String(row.platform||"public source").replaceAll("_"," ");
        const excerpt=String(row.text||"").trim();
        const url=row.sourceUrl&&(String(row.sourceUrl).startsWith("https://")||String(row.sourceUrl).startsWith("http://"))?row.sourceUrl:"";
        return '<article class="cc-post-card"><div class="cc-post-meta"><span>'+esc(source)+'</span><time>'+esc(row.publishedAt?new Date(row.publishedAt).toLocaleString():"Date unavailable")+'</time></div><p>'+esc(excerpt.length>420?excerpt.slice(0,417)+"…":excerpt)+'</p><div class="cc-post-foot"><span>'+esc(row.authorHandle||"Public post")+'</span>'+(url?'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">View original ↗</a>':"")+'</div></article>';
      }).join(""):'<div class="cc-empty-feed">No matching public posts have been collected yet. The feed will populate as authorised sources return records.</div>';
      if(stamp)stamp.textContent="Updated "+new Date(data.generatedAt||Date.now()).toLocaleTimeString()+" · "+number(rows.length)+" shown";
    }catch(error){
      target.innerHTML='<div class="cc-empty-feed">Recent posts are temporarily unavailable: '+esc(error.message)+'</div>';
      if(stamp)stamp.textContent="Feed unavailable";
    }
  }
  async function loadWhatsAppStatus(){
    const status=$("#cc-whatsapp-status"),target=$("#cc-whatsapp-readiness");
    if(!status||!target)return;
    try{
      const data=await get("/v1/whatsapp/status");
      const ready=Boolean(data.configured);
      status.textContent=ready?"Cloud API configured":"Setup required";
      status.className="cc-status "+(ready?"cc-status-succeeded":"cc-status-partial");
      target.innerHTML='<p><strong>Phone number ID:</strong> '+(data.phoneNumberConfigured?"configured":"missing")+' · <strong>WABA ID:</strong> '+(data.businessAccountConfigured?"configured":"missing")+' · <strong>Access token:</strong> '+(data.accessTokenConfigured?"configured":"missing")+' · <strong>Webhook:</strong> '+(data.webhookConfigured?"configured":"missing")+'</p><p>Graph API '+esc(data.graphVersion||"")+' · Callback <code>'+esc(data.callbackUrl||"")+'</code></p><p>Inbound webhook storage is enabled when the additive database migration and Meta subscription are active. Outbound messages require recorded recipient opt-in; free-form replies also require an open 24-hour service window.</p>';
    }catch(error){
      status.textContent="Status unavailable";status.className="cc-status cc-status-failed";
      target.textContent="WhatsApp readiness could not be checked: "+error.message;
    }
  }
  async function loadWhatsAppInbox(){
    const token=$("#cc-whatsapp-token")?.value||"",target=$("#cc-whatsapp-inbox");
    if(!target)return;
    if(!token){target.textContent="Enter the private admin API token to authenticate.";return;}
    target.textContent="Loading private conversations…";
    try{
      const response=await fetch(API+"/v1/whatsapp/inbox?limit=40",{headers:{Accept:"application/json",Authorization:"Bearer "+token}});
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(data.error||"Inbox request failed ("+response.status+")");
      const rows=data.items||[];
      target.innerHTML=rows.length?rows.map(row=>'<article class="cc-whatsapp-conversation"><div><strong>'+esc(row.profile_name||row.wa_id)+'</strong><small>'+esc(row.wa_id)+' · '+esc(row.delivery_status||"no message")+'</small></div><p>'+esc(row.text_body||("["+esc(row.message_type||"message")+"]"))+'</p><small>'+esc(row.message_at?new Date(row.message_at).toLocaleString():"Time unavailable")+' · '+(row.opted_in?"opt-in recorded":"no opt-in recorded")+'</small></article>').join(""):'<p>No WhatsApp conversations have arrived yet.</p>';
    }catch(error){target.textContent="Could not load the private inbox: "+error.message;}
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
