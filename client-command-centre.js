(() => {
  "use strict";
  const API=(window.CAMPTECH_CONFIG?.API_BASE_URL||"").replace(/\/$/,"");
  const $=(selector,root=document)=>root.querySelector(selector);
  const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const number=value=>Number(value||0).toLocaleString();
  const pct=value=>Number(value||0).toFixed(1)+"%";
  const APC=["#07833d","#34bce4","#d51f35","#f2c94c","#174b35","#8bc9df"];
  async function get(path){
    if(!API)throw new Error("Monitoring service is not configured");
    const response=await fetch(API+path,{headers:{Accept:"application/json"}});
    if(!response.ok)throw new Error("Monitoring service returned "+response.status);
    return response.json();
  }
  function detailsWrap(elements,summary,id){
    const present=elements.map(selector=>$(selector)).filter(Boolean);
    if(!present.length||$("#"+id))return;
    const box=document.createElement("details");box.className="cc-advanced-details";box.id=id;
    const label=document.createElement("summary");label.textContent=summary;box.append(label);
    present[0].parentNode.insertBefore(box,present[0]);present.forEach(element=>box.append(element));
  }
  function chartCard(title,kicker,body){
    return '<article class="public-chart-card"><div class="public-chart-head"><span>'+esc(kicker)+'</span><h3>'+esc(title)+'</h3></div>'+body+'</article>';
  }
  function donut(rows,total){
    if(!rows.length||!total)return '<div class="public-chart-empty">Not enough collected data yet</div>';
    let cursor=0;const stops=rows.map((row,i)=>{const start=cursor;cursor+=row.value/total*100;return APC[i%APC.length]+' '+start+'% '+cursor+'%';}).join(",");
    return '<div class="public-donut-wrap"><div class="public-donut" style="background:conic-gradient('+stops+')"><div class="public-donut-hole"><strong>'+number(total)+'</strong><small>records</small></div></div><div class="public-legend">'+rows.slice(0,6).map((row,i)=>'<div><i style="background:'+APC[i%APC.length]+'"></i><span>'+esc(row.label)+'</span><b>'+number(row.value)+'</b></div>').join("")+'</div></div>';
  }
  function bars(rows){
    if(!rows.length)return '<div class="public-chart-empty">Not enough collected data yet</div>';
    const max=Math.max(1,...rows.map(row=>row.value));
    return '<div class="public-bars">'+rows.map((row,i)=>'<div class="public-bar-row"><span>'+esc(row.label)+'</span><div><i style="width:'+Math.max(3,row.value/max*100)+'%;background:'+APC[i%APC.length]+'"></i></div><b>'+number(row.value)+'</b></div>').join("")+'</div>';
  }
  const STOP=new Set("the and for with from that this have were was are has had not but you your our their about into over under after before while what when where how why all any can will its his her they them she him who which said says says this there here than then also just been being".split(" "));
  const TOPICS=[
    ["Governance",/govern|senate|assembly|policy|leadership|bill|legislat|accountab|public service/i],
    ["Infrastructure",/road|bridge|transport|electric|power|water|housing|flood|infrastruct/i],
    ["Economy & jobs",/job|work|business|market|econom|investment|salary|trade|price|cost/i],
    ["Education",/school|student|teacher|education|university|training|scholarship/i],
    ["Health",/health|hospital|clinic|medical|vaccine|doctor|patient/i],
    ["Agriculture",/farm|agricultur|food|crop|farmer|livestock/i],
    ["Security",/security|police|crime|kidnap|safety|violence/i]
  ];
  function classify(items){
    const counts=TOPICS.map(([label,re])=>({label,value:items.filter(item=>re.test(item.text||"")).length})).filter(x=>x.value).sort((a,b)=>b.value-a.value);
    const platforms={};items.forEach(item=>{const key=String(item.platform||"Other").replaceAll("_"," ");platforms[key]=(platforms[key]||0)+1;});
    const words={};items.forEach(item=>String(item.text||"").toLowerCase().match(/[a-z][a-z'-]{3,}/g)?.forEach(word=>{if(!STOP.has(word)&&!/^https/.test(word))words[word]=(words[word]||0)+1;}));
    const terms=Object.entries(words).sort((a,b)=>b[1]-a[1]).slice(0,5);
    return {topics:counts.slice(0,6),platforms:Object.entries(platforms).map(([label,value])=>({label,value})).sort((a,b)=>b.value-a.value),terms};
  }
  function makeSummary(items,topics,performance){
    const top=topics[0]?.label;
    const recent=items.filter(item=>item.publishedAt&&Date.now()-new Date(item.publishedAt).getTime()<7*86400000).length;
    const growth=performance?.metrics?.discussionGrowthPct;
    const phrases=topics.slice(0,3).map(x=>x.label.toLowerCase());
    let line=items.length
      ? "Across "+number(items.length)+" accessible public records, discussion is most concentrated on "+(phrases.length?phrases.join(", "):"a range of public issues")+"."
      : "No matching public records are available for this reporting period yet. The summary will update as approved sources provide data.";
    if(growth!==undefined&&growth!==null&&Number.isFinite(Number(growth)))line+=" Collected discussion volume is "+(Number(growth)>=0?"up ":"down ")+Math.abs(Number(growth)).toFixed(1)+"% compared with the previous seven days.";
    else if(items.length)line+=" "+number(recent)+" records were published in the last seven days.";
    return line;
  }
  function install(){
    const home=$("#view-home");if(!home||$("#client-command-centre"))return;
    ["#view-home>.monitor-toolbar","#view-home>.metric-grid","#view-home>.analytics-grid","#view-home>.recent-panel","#view-home>.monitor-footnote"].forEach(sel=>{const el=$(sel);if(el)el.hidden=true;});
    const panel=document.createElement("section");panel.className="client-command-centre public-facing-dashboard";panel.id="client-command-centre";
    panel.innerHTML=`
      <div class="cc-heading public-heading"><div><span class="eyebrow">CAMPTECH OYO · PUBLIC DISCUSSION OVERVIEW</span><h2 id="client-command-title">Oyo public affairs at a glance</h2><p>A simple, evidence-led picture of the issues appearing in accessible public news and discussion.</p></div><button class="btn secondary" type="button" id="cc-refresh">Refresh dashboard</button></div>
      <div class="public-summary" aria-live="polite"><div><span class="eyebrow">THE BIG PICTURE</span><p id="public-summary-text">Preparing the latest news summary…</p></div><small id="public-updated">Updating</small></div>
      <div class="public-kpis" id="public-kpis"><div class="cc-loading">Loading public indicators…</div></div>
      <div class="public-chart-grid">
        ${chartCard("Public discussion by topic","WHAT PEOPLE ARE TALKING ABOUT",'<div id="public-topic-chart" class="public-chart-body"><div class="cc-loading">Analysing topics…</div></div>')}
        ${chartCard("Coverage by source","WHERE THE RECORDS COME FROM",'<div id="public-source-chart" class="public-chart-body"><div class="cc-loading">Checking sources…</div></div>')}
        ${chartCard("Discussion over time","RECENT ACTIVITY",'<div id="public-trend-chart" class="public-chart-body"><div class="cc-loading">Building activity trend…</div></div>')}
      </div>
      <div class="public-research-archive" id="public-research-archive"><div class="public-chart-head"><span class="eyebrow">EXPANDED WEB DISCOVERY</span><h3>Search-index research archive</h3></div><div id="public-research-summary" class="public-research-summary"><span>Search discovery archive is waiting for its first scheduled collection.</span></div><p class="public-note">Search results are research leads, not verified news. Items remain unpublished until reviewed.</p></div>
      <div class="public-measurement-panel" id="public-measurement-panel"><div class="public-chart-head"><span class="eyebrow">RESEARCH-GRADE DESCRIPTIVE INDICATORS</span><h3>Media presence &amp; data quality</h3></div><div id="public-measurement-kpis" class="public-measurement-kpis"><div class="cc-loading">Calculating coverage indicators…</div></div><p class="public-note">These are descriptive measures of the accessible sample, not a rating of a person or party, public approval, voter preference or election forecast.</p></div>
      <section class="public-report-panel" id="public-evidence-report"><div class="public-chart-head"><span class="eyebrow">AUTOMATED PERIODIC REPORT</span><h3>Public evidence report · 30 days</h3></div><div id="public-report-kpis" class="public-report-kpis"><div class="cc-loading">Preparing evidence report…</div></div><div class="public-report-grid"><div><h4>Platform coverage</h4><div id="public-report-platforms"><p class="public-chart-empty">Waiting for live collection report.</p></div></div><div><h4>Issue distribution</h4><div id="public-report-topics"><p class="public-chart-empty">Waiting for topic analysis.</p></div></div><div><h4>Latest collection runs</h4><div id="public-report-runs"><p class="public-chart-empty">Waiting for latest source checks.</p></div></div></div><div class="public-report-recommendations"><h4>Evidence-led public information follow-up</h4><div id="public-report-recommendations"><p class="public-chart-empty">Waiting for evidence-based recommendations.</p></div></div><p id="public-report-interpretation" class="public-note">The report summarises accessible records and collection status; it does not infer public approval or electoral outcomes.</p></section>
      <div class="public-lower-grid">
        ${chartCard("Top news themes","SHORT NEWS SUMMARY",'<div id="public-news-themes" class="public-theme-list"><div class="cc-loading">Summarising collected news…</div></div>')}
        ${chartCard("Language signals","AUTOMATED TEXT INDICATORS",'<div id="public-language-chart" class="public-chart-body"><div class="cc-loading">Reviewing language…</div></div><p class="public-note">These are simple word-pattern indicators in collected text, not a poll, verified sentiment measure or evidence of public support.</p>')}
      </div>
      <p class="public-disclaimer">Figures represent records available from connected and permitted sources only. They are not a representative survey of Oyo residents. Topic and language labels are automated summaries and may need human review.</p>
    `;
    const heading=$(".dashboard-heading",home);if(heading)heading.insertAdjacentElement("afterend",panel);else home.prepend(panel);
    $("#cc-refresh",panel).addEventListener("click",loadDashboard);
    loadDashboard();setInterval(loadDashboard,30000);
  }
  async function loadDashboard(){
    const summary=$("#public-summary-text"),kpis=$("#public-kpis");if(!summary||!kpis)return;
    summary.textContent="Refreshing the public overview…";
    try{
      const [performance,collection,analytics,researchSummary,evidenceReport]=await Promise.all([get("/v1/monitoring/performance?days=30"),get("/v1/monitoring/collected?limit=100"),get("/v1/monitoring/analytics?type=issue_map&days=30"),get("/v1/monitoring/research/summary?days=30").catch(()=>null),get("/v1/monitoring/report?days=30").catch(()=>null)]);
      const items=collection.items||[],groups=classify(items),sample=performance.sample||{},metrics=performance.metrics||{};
      summary.textContent=makeSummary(items,groups.topics,performance);
      $("#public-updated").textContent="Updated "+new Date(collection.generatedAt||Date.now()).toLocaleTimeString();
      const sources=groups.platforms.length,velocity=Number(metrics.mentionVelocityPerDay||0);
      const researchTarget=$("#public-research-summary");
      if(researchTarget){
        if(researchSummary){
          const totals=researchSummary.totals||{};
          researchTarget.innerHTML='<div class="public-research-stats"><strong>'+number(totals.total||0)+'</strong><span>discovered pages</span><strong>'+number(researchSummary.newRecordsInPeriod||0)+'</strong><span>new in 30 days</span><strong>'+number(totals.needs_review||0)+'</strong><span>awaiting review</span></div><div class="public-research-domains">'+(researchSummary.sources||[]).slice(0,6).map(item=>'<span>'+esc(item.source)+' · '+number(item.records)+'</span>').join('')+'</div><div class="public-research-terms">'+(researchSummary.discoveredTerms||[]).slice(0,12).map(item=>'<span>'+esc(item.term)+'</span>').join('')+'</div>';
        }else{
          researchTarget.textContent="The expanded search archive is not connected yet. Existing platform and news monitoring remains available.";
        }
      }
      const reportKpis=$("#public-report-kpis"),reportPlatforms=$("#public-report-platforms"),reportTopics=$("#public-report-topics"),reportRuns=$("#public-report-runs");
      if(evidenceReport){
        const o=evidenceReport.overview||{};
        if(reportKpis)reportKpis.innerHTML=[
          ["Records in period",number(o.periodRecords||0)],["Last 7 days",number(o.last7Days||0)],["Active platforms",number(o.activePlatforms||0)],
          ["Dated records",pct(o.datedRecordsPct||0)],["Source links",pct(o.sourceLinkPct||0)],["Explicit Oyo evidence",pct(o.explicitOyoEvidencePct||0)]
        ].map(x=>'<article class="public-report-kpi"><span>'+esc(x[0])+'</span><strong>'+esc(x[1])+'</strong></article>').join("");
        if(reportPlatforms)reportPlatforms.innerHTML=(evidenceReport.platforms||[]).map(x=>'<div class="public-report-row"><span>'+esc(x.platform)+'</span><strong>'+number(x.records)+'</strong></div>').join("")||'<p class="public-chart-empty">No dated records in this period.</p>';
        if(reportTopics)reportTopics.innerHTML=(evidenceReport.topics||[]).slice(0,7).map(x=>'<div class="public-report-row"><span>'+esc(x.topic)+'</span><strong>'+number(x.records)+'</strong></div>').join("")||'<p class="public-chart-empty">No classified topics yet.</p>';
        if(reportRuns)reportRuns.innerHTML=(evidenceReport.latestRuns||[]).slice(0,8).map(x=>'<div class="public-report-row"><span>'+esc(x.platform)+' · '+esc(x.status)+'</span><small>'+number(x.posts_seen||0)+' posts / '+number(x.errors_count||0)+' errors</small></div>').join("")||'<p class="public-chart-empty">No collection runs are recorded.</p>';
        const recommendations=$("#public-report-recommendations");
        if(recommendations)recommendations.innerHTML=(evidenceReport.recommendations||[]).map(item=>'<article class="public-recommendation"><div><strong>'+esc(item.title)+'</strong><small>'+esc(item.basis)+'</small></div><p>'+esc(item.action)+'</p></article>').join("")||'<p class="public-chart-empty">No follow-up recommendations available.</p>';
        const reportNote=$("#public-report-interpretation");if(reportNote)reportNote.textContent=evidenceReport.interpretation||"Descriptive indicators from accessible records only.";
      }else{
        if(reportKpis)reportKpis.textContent="The full evidence report is waiting for the updated analytics API deployment.";
        if(reportPlatforms)reportPlatforms.innerHTML='<p class="public-chart-empty">Waiting for live collection report.</p>';
        if(reportTopics)reportTopics.innerHTML='<p class="public-chart-empty">Waiting for topic analysis.</p>';
        if(reportRuns)reportRuns.innerHTML='<p class="public-chart-empty">Waiting for latest source checks.</p>';
        const recommendations=$("#public-report-recommendations");if(recommendations)recommendations.innerHTML='<p class="public-chart-empty">Waiting for evidence-based recommendations.</p>';
      }
      const measurement=analytics?.findings?.mediaMeasurements;
      const indicators=measurement?.indicators||{};
      const measurementRows=[
        ["Source concentration (HHI)",indicators.sourceConcentrationHHI==null?"—":Number(indicators.sourceConcentrationHHI).toFixed(3),"Lower values mean the observed records are more evenly distributed across sources."],
        ["Topic concentration (HHI)",indicators.topicConcentrationHHI==null?"—":Number(indicators.topicConcentrationHHI).toFixed(3),"Shows whether records cluster around a small number of issue categories."],
        ["Source diversity",indicators.sourceDiversityNormalizedEntropy==null?"—":pct(indicators.sourceDiversityNormalizedEntropy*100),"Normalized entropy within the sources actually observed."],
        ["Dated records",indicators.dateCompletenessPct==null?"—":pct(indicators.dateCompletenessPct),"Records with a usable publication date."],
        ["Source links",indicators.sourceLinkCompletenessPct==null?"—":pct(indicators.sourceLinkCompletenessPct),"Records with a direct source URL."],
        ["Explicit Oyo evidence",indicators.explicitOyoGeographicEvidencePct==null?"—":pct(indicators.explicitOyoGeographicEvidencePct),"Records with a named Oyo location in the collected content."]
      ];
      const measurementTarget=$("#public-measurement-kpis");
      if(measurementTarget)measurementTarget.innerHTML=measurementRows.map(row=>'<article class="public-measurement-kpi"><span>'+esc(row[0])+'</span><strong>'+esc(row[1])+'</strong><small>'+esc(row[2])+'</small></article>').join("");

      kpis.innerHTML=[
        ["News & discussion records",number(sample.posts??items.length),"Accessible records · 30 days"],
        ["Active sources",number(sources),"Sources represented in this sample"],
        ["Daily average",velocity.toFixed(1),"Collected records per day"],
        ["Recent 7-day change",metrics.discussionGrowthPct==null?"—":(Number(metrics.discussionGrowthPct)>=0?"+":"")+Number(metrics.discussionGrowthPct).toFixed(1)+"%","Compared with previous 7 days"]
      ].map(item=>'<article class="public-kpi"><span>'+esc(item[0])+'</span><strong>'+esc(item[1])+'</strong><small>'+esc(item[2])+'</small></article>').join("");
      $("#public-topic-chart").innerHTML=donut(groups.topics,groups.topics.reduce((n,x)=>n+x.value,0));
      $("#public-source-chart").innerHTML=donut(groups.platforms,groups.platforms.reduce((n,x)=>n+x.value,0));
      const days=Array.from({length:7},(_,i)=>{const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-(6-i));return d;});
      const trend=days.map(day=>({label:day.toLocaleDateString(undefined,{weekday:"short"}),value:items.filter(item=>item.publishedAt&&new Date(item.publishedAt)>=day&&new Date(item.publishedAt)<new Date(day.getTime()+86400000)).length}));
      $("#public-trend-chart").innerHTML=bars(trend);
      $("#public-news-themes").innerHTML=groups.topics.length?groups.topics.slice(0,5).map((item,i)=>'<div class="public-theme-row"><span class="public-theme-number">'+(i+1)+'</span><div><strong>'+esc(item.label)+'</strong><small>'+number(item.value)+' related records in this sample</small></div></div>').join(""):'<p class="public-chart-empty">Themes will appear when matching public records are collected.</p>';
      const positive=/commend|congratulat|support|success|progress|improv|award|complete|deliver|welcome|thank/ig;
      const negative=/concern|critic|fail|delay|problem|attack|poor|crisis|reject|alleg|protest|shortage/ig;
      let pos=0,neg=0;items.forEach(item=>{const t=item.text||"";pos+=(t.match(positive)||[]).length;neg+=(t.match(negative)||[]).length;});
      const neutral=Math.max(0,items.length*2-pos-neg);
      $("#public-language-chart").innerHTML=donut([{label:"Positive-word signals",value:pos},{label:"Critical-word signals",value:neg},{label:"Other / neutral text",value:neutral}],pos+neg+neutral);
    }catch(error){
      summary.textContent="The public overview is temporarily unavailable. Check the monitoring service connection and refresh.";
      kpis.innerHTML='<div class="cc-loading">'+esc(error.message)+'</div>';
      $("#public-updated").textContent="Data unavailable";
    }
  }
  function simplifyAdvancedAreas(){
    detailsWrap(["#view-monitoring .provider-coverage","#view-monitoring .recent-panel"],"Source diagnostics and collected records","cc-monitoring-diagnostics");
    detailsWrap(["#view-monitoring .keyword-insights-panel","#view-monitoring .discourse-analytics"],"Detailed analytics and research tools","cc-advanced-analytics");
    detailsWrap(["#view-integrations .personal-session-panel","#view-integrations .integration-toolbar","#view-integrations #integration-groups"],"Additional platform and manual research tools","cc-platform-tools");
  }
  function start(){install();simplifyAdvancedAreas();}
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});else start();
})();