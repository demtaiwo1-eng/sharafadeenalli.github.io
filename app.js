(() => {
const API=(window.CAMPTECH_CONFIG?.API_BASE_URL||"").replace(/\/$/,"");
const $=s=>document.querySelector(s);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const date=s=>{if(!s)return "Date not supplied";const d=new Date(s);return Number.isNaN(d.getTime())?esc(s):d.toLocaleString()};
let updates=[],projects=[];
let geographyCoverage=null,geoCoverageType="lgas";
let monitorTimer=null,coverageTimer=null;
async function request(path){if(!API)throw new Error("API not configured");const r=await fetch(API+path,{headers:{Accept:"application/json"}});if(!r.ok)throw new Error("Service returned "+r.status);return r.json()}
function setStatus(ok,msg){const label=$("#connection-label"),dot=$(".status-dot"),status=$("#api-status"),detail=$("#api-detail");if(label)label.textContent=ok?"API connected":"API not connected";if(dot)dot.classList.toggle("online",ok);if(status)status.textContent=ok?"Connected":"Not connected";if(detail)detail.textContent=msg}
function updateCards(list,target){target.innerHTML=list.length?list.map(x=>'<article class="record"><div class="record-meta">'+esc(x.topic||x.category||"Public update")+' · '+esc(date(x.publishedAt||x.createdAt))+'</div><h3>'+esc(x.title||"Untitled update")+'</h3><p>'+esc(x.summary||"No summary supplied.")+'</p><span class="badge">'+esc(x.verificationStatus||"unreviewed")+'</span>'+(x.sourceUrl?'<p><a href="'+esc(x.sourceUrl)+'" target="_blank" rel="noopener noreferrer">Open original source ↗</a></p>':"")+'</article>').join(""):'<div class="empty-state">No matching records were returned. No sample data is being substituted for live records.</div>'}
function projectCards(list){$("#projects-list").innerHTML=list.length?list.map(x=>'<article class="record"><div class="record-meta">PROJECT · '+esc(x.status||"status not set")+'</div><h3>'+esc(x.name||"Untitled project")+'</h3><p>'+esc(x.description||"No description supplied.")+'</p><small class="muted">Last updated: '+esc(date(x.updatedAt))+'</small></article>').join(""):'<div class="empty-state">No project records available from the connected service.</div>'}
async function loadAll(){try{const [u,p]=await Promise.all([request("/v1/public/updates?limit=30"),request("/v1/operations/projects")]);updates=Array.isArray(u)?u:(u.items||[]);projects=Array.isArray(p)?p:(p.items||[]);setStatus(true,"API responded successfully");if($("#updates-count"))$("#updates-count").textContent=updates.length;if($("#projects-count"))$("#projects-count").textContent=projects.length;updateCards(updates,$("#updates-list"));projectCards(projects)}catch(e){setStatus(false,e.message);if($("#updates-count"))$("#updates-count").textContent="—";if($("#projects-count"))$("#projects-count").textContent="—";$("#updates-list").innerHTML='<div class="empty-state">Public updates are not connected yet. Configure the API service to load real, sourced records.</div>';$("#projects-list").innerHTML='<div class="empty-state">Project records are not connected yet. No demonstration projects are being presented as real.</div>'}}

function renderGeographicEvidence(type=geoCoverageType){
 const target=$("#geo-evidence-list");if(!target||!geographyCoverage)return;
 geoCoverageType=type;
 const rows=Array.isArray(geographyCoverage[type])?geographyCoverage[type]:[];
 const named=rows.filter(x=>Number(x.recordCount)>0).length;
 const sample=geographyCoverage.sample||{};
 const days=Number(geographyCoverage.periodDays||180);
 $("#geo-evidence-meta").textContent="Last "+days+" days · "+Number(sample.totalRecords||0).toLocaleString()+" source records · "+named+"/"+rows.length+" areas named";
 const ordered=[...rows].sort((a,b)=>Number(b.recordCount)-Number(a.recordCount)||a.name.localeCompare(b.name));
 target.innerHTML=ordered.map(item=>'<div class="geo-evidence-row"><div class="geo-evidence-place"><b>'+esc(item.name)+'</b><small>'+esc(item.zone||({federalConstituencies:"Federal constituency",stateConstituencies:"State constituency",senatorialDistricts:"Senatorial district"}[type]||"Local government area"))+'</small></div><strong class="geo-evidence-count">'+Number(item.recordCount||0).toLocaleString()+'</strong><span class="geo-evidence-last">'+(item.lastMentionAt?"Last named "+esc(date(item.lastMentionAt)):"No explicit mention found")+'</span></div>').join("")||'<div class="empty-state">No geographic areas are available for this selection.</div>';
 $("#geo-evidence-method").textContent=geographyCoverage.methodology||"Counts reflect explicit source mentions only; they are not measures of voter support or election success.";
 document.querySelectorAll("[data-geo-scope]").forEach(button=>button.classList.toggle("primary",button.dataset.geoScope===type));
 document.querySelectorAll("[data-geo-scope]").forEach(button=>button.classList.toggle("secondary",button.dataset.geoScope!==type));
}
async function loadGeographicEvidence(){
 const target=$("#geo-evidence-list");if(!target)return;
 try{
  geographyCoverage=await request("/v1/monitoring/geography?days=180");
  renderGeographicEvidence(geoCoverageType);
 }catch(error){
  target.innerHTML='<div class="empty-state">Geographic source coverage is unavailable: '+esc(error.message)+'.</div>';
  const meta=$("#geo-evidence-meta");if(meta)meta.textContent="Source coverage unavailable";
 }
}
document.querySelectorAll("[data-geo-scope]").forEach(button=>button.addEventListener("click",()=>renderGeographicEvidence(button.dataset.geoScope)));

async function loadOyoScope(){
 const coverage=$("#oyo-coverage"), modules=$("#analysis-modules");
 try{
  const result=await request("/v1/monitoring/scope");
  const scope=result.scope||{};
  const geo=scope.geography||{};
  coverage.innerHTML='<div class="oyo-schematic" role="list" aria-label="Oyo State monitoring coverage areas">'+(geo.coverage||[]).map((area,i)=>'<div class="oyo-region region-'+(i+1)+'" role="listitem"><span class="region-pin"></span><b>'+esc(area)+'</b></div>').join("")+'</div><div class="coverage-caption"><span class="coverage-key"></span>'+esc(geo.primary||"Oyo State, Nigeria")+'</div>';
  modules.innerHTML=(scope.analysis||[]).map((name,i)=>'<div class="analysis-module"><span class="analysis-number">'+String(i+1).padStart(2,"0")+'</span><span>'+esc(name.replaceAll("_"," "))+'</span><span class="module-state">IN SCOPE</span></div>').join("");
 }catch(error){
  coverage.innerHTML='<div class="empty-state">Oyo monitoring scope is unavailable: '+esc(error.message)+'.</div>';
  modules.innerHTML='<div class="empty-state">Analysis framework could not be loaded.</div>';
 }
}
async function loadDiscourseAnalytics(type="issue_map"){
 const target=$("#analytics-report-content"); if(!target)return;
 target.innerHTML='<div class="empty-state">Loading '+esc(type.replace("_"," "))+' analysis…</div>';
 try{
  const data=await request("/v1/monitoring/analytics?type="+encodeURIComponent(type)+"&days=30");
  const f=data.findings||{}, sample=Number(f.sampleSize||0);
  $("#analytics-period").textContent="Last "+Number(f.periodDays||30)+" days · "+sample.toLocaleString()+" records";
  let body="";
  if(type==="issue_map"||type==="trend"){
   const rows=type==="trend"?(f.dailyTrend||[]).slice(-14).map(x=>({label:x.date,value:x.posts})): (f.issueMap||[]).slice(0,10).map(x=>({label:x.label,value:x.posts}));
   body=rows.length?'<div class="analytics-bars">'+rows.map(x=>'<div class="analytics-bar-row"><span>'+esc(x.label)+'</span><div class="analytics-bar-track"><i style="width:'+Math.max(3,Math.round(x.value/Math.max(1,...rows.map(y=>y.value))*100))+'%"></i></div><b>'+Number(x.value).toLocaleString()+'</b></div>').join("")+'</div>':'<div class="empty-state">No collected records in this period yet.</div>';
  }else if(type==="sentiment"){
   const s=f.sentimentLanguageCounts||{};
   body='<div class="analytics-kpis"><div><b>'+Number(s.positive_language||0)+'</b><span>Positive-language signals</span></div><div><b>'+Number(s.negative_language||0)+'</b><span>Negative-language signals</span></div><div><b>'+Number(s.mixed_or_unclear||0)+'</b><span>Mixed / unclear</span></div></div>';
  }else if(type==="swot"){
   const sw=f.swot||{}; body=['strengths','weaknesses','opportunities','threats'].map(k=>'<div class="analytics-report-block"><h3>'+k.toUpperCase()+'</h3><ul>'+((sw[k]||[]).map(x=>'<li>'+esc(x)+'</li>').join("")||'<li>No findings.</li>')+'</ul></div>').join("");
  }else if(type==="pestle"){
   body=(f.pestle||[]).map(x=>'<div class="analytics-report-block"><h3>'+esc(x.dimension)+'</h3><p>'+esc(x.signal)+'</p><small>'+((x.issues||[]).map(i=>esc(i.label)).join(" · ")||"No issue signals detected")+'</small></div>').join("");
  }else if(type==="risk"){
   body=(f.risks||[]).map(x=>'<div class="analytics-report-block"><h3>'+esc(x.risk)+' <small>('+esc(x.level)+')</small></h3><p>'+esc(x.basis)+'</p></div>').join("");
  }else{
   body='<div class="empty-state">Evidence review is available through the API report response.</div>';
  }
  target.innerHTML=body;
  document.querySelectorAll("[data-report]").forEach(b=>b.classList.toggle("primary",b.dataset.report===type));
 }catch(error){target.innerHTML='<div class="empty-state">Analytics unavailable: '+esc(error.message)+'</div>';}
}
async function loadPerformanceAnalytics(period="90"){
 const target=$("#analytics-report-content"); if(!target)return;
 target.innerHTML='<div class="empty-state">Calculating post, hashtag and comment metrics…</div>';
 try{
  const url=period==="all"?"/v1/monitoring/performance?period=all":"/v1/monitoring/performance?days="+encodeURIComponent(period);
  const data=await request(url);
  const sample=data.sample||{}, metrics=data.metrics||{};
  const periodLabel=data.scope?.periodLabel||(period==="all"?"All-time":"Last "+period+" days");
  $("#analytics-period").textContent=periodLabel+" · "+Number(sample.posts||0).toLocaleString()+" posts · "+Number(sample.comments||0).toLocaleString()+" comments";
  document.querySelectorAll("[data-performance-period]").forEach(b=>b.classList.toggle("primary",b.dataset.performancePeriod===period));
  const kpis='<div class="analytics-kpis"><div><b>'+Number(sample.posts||0).toLocaleString()+'</b><span>Collected posts</span></div><div><b>'+Number(sample.comments||0).toLocaleString()+'</b><span>Stored comments</span></div><div><b>'+Number(metrics.commentsPerPost||0).toFixed(2)+'</b><span>Comments per post</span></div><div><b>'+Number(metrics.commentCoveragePct||0).toFixed(1)+'%</b><span>Posts with comments</span></div><div><b>'+Number(metrics.questionSharePct||0).toFixed(1)+'%</b><span>Comments with question markers</span></div></div>';
  const tags=data.topHashtags||[];
  const tagHtml=tags.length?'<div class="analytics-report-block"><h3>Hashtag discussion signals</h3><div class="analytics-bars">'+tags.slice(0,10).map(x=>'<div class="analytics-bar-row"><span>'+esc(x.hashtag)+'</span><div class="analytics-bar-track"><i style="width:'+Math.max(3,Math.round(Number(x.posts||0)/Math.max(1,...tags.map(y=>Number(y.posts||0)))*100))+'%"></i></div><b>'+Number(x.posts||0)+' posts</b><small>'+Number(x.comments||0)+' comments · '+(x.discussionVsBaselinePct==null?'baseline unavailable':Number(x.discussionVsBaselinePct)+'% of baseline')+(x.sampleReliable?'':' · small sample')+'</small></div>').join('')+'</div></div>':'<div class="analytics-report-block"><h3>Hashtag signals</h3><p>No hashtag-index records found in this period.</p></div>';
  const themes=data.commentThemes||[];
  const themeHtml=themes.length?'<div class="analytics-report-block"><h3>Common themes in comments</h3><div class="analytics-bars">'+themes.slice(0,8).map(x=>'<div class="analytics-bar-row"><span>'+esc(x.label)+'</span><div class="analytics-bar-track"><i style="width:'+Math.max(3,Math.round(Number(x.posts||0)/Math.max(1,...themes.map(y=>Number(y.posts||0)))*100))+'%"></i></div><b>'+Number(x.posts||0)+'</b></div>').join('')+'</div></div>':'<div class="analytics-report-block"><h3>Comment themes</h3><p>Not enough stored comments to classify themes.</p></div>';
  const advice=data.recommendations||[];
  const adviceHtml='<div class="analytics-report-block"><h3>Evidence-based advisory points</h3><ul>'+advice.map(x=>'<li><strong>'+esc(x.priority||'note').toUpperCase()+' · '+esc(x.title)+'</strong><br>'+esc(x.action)+'</li>').join('')+'</ul></div>';
  const top=data.mostDiscussedPosts||[];
  const postsHtml=top.length?'<div class="analytics-report-block"><h3>Most discussed collected posts</h3>'+top.slice(0,8).map(x=>'<article class="feed-post"><div class="feed-meta"><span>'+esc(x.platform||'source')+'</span><span>'+Number(x.comments||0)+' comments</span></div><p>'+esc(x.excerpt||'No excerpt available')+'</p><div class="feed-bottom"><span>'+esc(x.publishedAt?new Date(x.publishedAt).toLocaleDateString():'Date unavailable')+'</span>'+(x.url?'<a href="'+esc(x.url)+'" target="_blank" rel="noopener noreferrer">Open original source ↗</a>':'')+'</div></article>').join('')+'</div>':'';
  const platforms=data.platformBreakdown||[];
  const platformHtml=platforms.length?'<div class="analytics-report-block"><h3>Platform comparison</h3><div class="analytics-bars">'+platforms.map(x=>'<div class="analytics-bar-row"><span>'+esc(x.platform)+'</span><div class="analytics-bar-track"><i style="width:'+Math.max(3,Math.round(Number(x.posts||0)/Math.max(1,...platforms.map(y=>Number(y.posts||0)))*100))+'%"></i></div><b>'+Number(x.posts||0)+' posts</b><small>'+Number(x.comments||0)+' comments · '+Number(x.commentsPerPost||0).toFixed(2)+' per post</small></div>').join('')+'</div></div>':'';
  const limits=data.limitations||[];
  target.innerHTML=kpis+platformHtml+tagHtml+themeHtml+adviceHtml+postsHtml+'<div class="analytics-report-block"><h3>How to read these numbers</h3><p>'+esc((data.formulas||{}).hashtagDiscussionVsBaselinePct||'Hashtag comparison uses comments per tagged post against the overall sample baseline.')+'</p><ul>'+limits.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></div>';
  document.querySelectorAll("[data-report]").forEach(b=>b.classList.toggle("primary",b.dataset.report==="performance"));
 }catch(error){target.innerHTML='<div class="empty-state">Performance analytics unavailable: '+esc(error.message)+'</div>';}
}
async function loadProviderCoverage(){
 const target=$("#provider-coverage-grid"); if(!target)return;
 try{
  const data=await request("/v1/monitoring/coverage");
  const providers=data.providers||[];
  target.innerHTML=providers.length?providers.map(p=>{
   const status=String(p.status||"unknown"), cls=status==="succeeded"?"good":status==="partial"?"warn":status==="rate_limited"?"warn":"bad";
   const date=p.lastFinishedAt?new Date(p.lastFinishedAt).toLocaleString():"Run pending";
   const d=p.diagnostics||{};
   const fetched=p.platform==="facebook"?d.apiPostsReturned:p.platform==="instagram"?d.mediaReturned:p.platform==="youtube"?d.videosReturned:null;
   const matched=p.platform==="facebook"?d.postsMatchingOyo:p.platform==="instagram"?d.mediaMatchingOyo:p.platform==="youtube"?d.videosMatchingSubject:null;
   const access=p.platform==="facebook"?(d.pagesFound!=null?d.pagesFound+" Pages accessible":""):p.platform==="instagram"?(d.linkedInstagramAccounts!=null?d.linkedInstagramAccounts+" linked professional accounts":""):"";
   const youtubeAuth=d.youtubeAuthMode?'<span>Comment access method: '+esc(d.youtubeAuthMode==="api_key"?"public API key":"OAuth token")+(d.youtubeApiKeyAvailable?" (API key configured)":" (no API key configured)")+'</span>':"";
   const youtubeError=d.lastCommentError?'<span class="coverage-note">YouTube comment error: '+esc(d.lastCommentError.providerReason||d.lastCommentError.providerCode||"provider_error")+' · '+esc(d.lastCommentError.providerMessage||d.lastCommentError.message||"No provider message supplied")+(d.lastCommentError.recommendedAction?" · "+esc(d.lastCommentError.recommendedAction):"")+'</span>':"";
   const commentAccess=p.platform==="youtube"?'<span>'+Number(d.commentsReturned||0)+' comments collected from '+Number(d.commentVideosChecked||0)+' videos · '+Number(d.commentFetchErrors||0)+' fetch errors</span>'+youtubeAuth+youtubeError:["facebook","instagram"].includes(p.platform)?(d.commentPermissionReady?'<span>'+Number(d.commentsReturned||0)+' comments collected from '+Number(d.commentPostsChecked||0)+' posts · '+Number(d.commentFetchErrors||0)+' fetch errors</span>':'<span>Comment access blocked: '+esc((d.missingCommentPermissions||[]).join(", ")||"check provider access")+'</span>'+(d.commentAccessNextStep?'<small class="coverage-note">'+esc(d.commentAccessNextStep)+'</small>':'')):"";
   const detail=fetched!=null?'<div class="coverage-detail"><span>'+Number(fetched)+' items fetched from provider</span><span>'+Number(matched||0)+' matched Oyo filters</span>'+(access?'<span>'+esc(access)+'</span>':'')+commentAccess+'</div>':"";
   const note=status==="succeeded"&&fetched!=null&&Number(matched||0)===0?'<small class="coverage-note">Connection succeeded; no items in this batch matched the Oyo relevance rules.</small>':"";
   const providerNote=p.coverageNote?'<small class="coverage-note">'+esc(p.coverageNote.replace("provider_http_429","Provider rate limit or API quota reached; retry after the provider quota window resets."))+'</small>':"";
   return '<article class="coverage-card"><div class="coverage-card-head"><strong>'+esc(p.platform)+'</strong><span class="coverage-status '+cls+'">'+esc(status.replace("_"," "))+'</span></div><div class="coverage-stats"><span>'+Number(p.postsSeen||0)+' saved matches</span><span>'+Number(p.repliesSeen||0)+' replies</span><span>'+Number(p.errors||0)+' errors</span></div>'+detail+note+providerNote+'<small>Last checked: '+esc(date)+'</small></article>';
  }).join(""):'<div class="empty-state">No provider runs have been recorded yet. The first scheduled collection will populate this view.</div>';
 }catch(error){target.innerHTML='<div class="empty-state">Coverage status unavailable: '+esc(error.message)+'</div>';}
}
async function loadCollectedRecords(){
 const target=$("#collected-feed"); if(!target)return;
 try{
  const data=await request("/v1/monitoring/collected?limit=30");
  const items=data.items||[];
  target.innerHTML=items.length?items.map(x=>'<article class="feed-post"><div class="feed-meta"><span>'+esc(x.platform||"public source")+'</span><span>'+esc(date(x.publishedAt))+'</span></div><p>'+esc(x.text||"No source excerpt supplied.")+'</p><div class="feed-bottom"><span>'+esc(x.authorHandle||"Publisher not supplied")+'</span>'+(x.sourceUrl?'<a href="'+esc(x.sourceUrl)+'" target="_blank" rel="noopener noreferrer">Open original source ↗</a>':"")+'</div><small class="feed-match-note">Match: '+esc(x.matchedPhrase||x.matchReason||"legacy record")+' · '+(x.matchConfidence==null?"confidence unavailable":Math.round(Number(x.matchConfidence)*100)+"% confidence")+' · '+esc(x.collectionMethod||"legacy collection")+'</small></article>').join(""):'<div class="empty-state">No public-source records have been collected yet. The feed will populate after a source returns real records.</div>';
 }catch(error){target.innerHTML='<div class="empty-state">Collected source records unavailable: '+esc(error.message)+'</div>';}
}
async function loadKeywordInsights(){
 const status=$("#keyword-status"), tags=$("#discovered-hashtags"), words=$("#discovered-keywords");
 if(!status||!tags||!words)return;
 try{
  const data=await request("/v1/monitoring/keywords?limit=24");
  const hashtags=data.hashtags||[], keywords=(data.keywords||[]).filter(x=>x.term_type!=="hashtag");
  status.textContent=Number((data.indexedPostsByPlatform||[]).reduce((n,x)=>n+Number(x.indexed_records||0),0)).toLocaleString()+" indexed term records";
  tags.innerHTML=hashtags.length?hashtags.map(x=>'<span class="keyword-chip">'+esc(x.hashtag)+' <b>'+Number(x.records||0)+'</b></span>').join(""):'<div class="empty-state">No discovered hashtags yet.</div>';
  words.innerHTML=keywords.length?keywords.slice(0,16).map(x=>'<div class="keyword-row"><span>'+esc(x.keyword)+'</span><b>'+Number(x.records||0)+'</b></div>').join(""):'<div class="empty-state">No extracted words or phrases yet.</div>';
 }catch(error){status.textContent="Keyword index unavailable";tags.innerHTML='<div class="empty-state">'+esc(error.message)+'</div>';words.innerHTML='<div class="empty-state">No keyword data available.</div>';}
}
async function loadHashtag(){
 const state=$("#monitor-state"), feed=$("#hashtag-feed");
 try{
  const data=await request("/v1/monitoring/hashtag?tag=Sarafadeen");
  $("#metric-total").textContent=Number(data.total||0).toLocaleString();
  $("#metric-day").textContent=Number(data.last24h||0).toLocaleString();
  $("#metric-hour").textContent=Number(data.lastHour||0).toLocaleString();
  $("#metric-sources").textContent=Number((data.platforms||[]).length).toLocaleString();
  $("#monitor-updated").textContent=new Date(data.generatedAt||Date.now()).toLocaleTimeString();
  state.textContent="Monitor connected";$("#monitor-dot").classList.add("online");
  const platforms=data.platforms||[];
  const platformTotal=platforms.reduce((n,x)=>n+Number(x.count||0),0);
  const palette=["#0b6b37","#34bce4","#d51f35","#83c99d","#7b8ca8","#b9dff0","#d69b56"];
  let angle=0;
  const slices=platforms.map((x,i)=>{const value=Number(x.count||0),pct=platformTotal?value/platformTotal*100:0,start=angle;angle+=pct;return {name:x.platform,value,pct,color:palette[i%palette.length],start,end:angle};});
  const donut=slices.length?"conic-gradient("+slices.map(x=>x.color+" "+x.start.toFixed(2)+"% "+x.end.toFixed(2)+"%").join(",")+")":"conic-gradient(#dbe4e8 0 100%)";
  const recentShare=Number(data.total||0)?Math.min(100,Number(data.last24h||0)/Number(data.total||0)*100):0;
  $("#platform-breakdown").innerHTML=platforms.length?'<div class="apc-chart-layout"><div class="apc-donut" style="--apc-donut:'+donut+'"><div class="apc-donut-hole"><strong>'+platformTotal.toLocaleString()+'</strong><span>POSTS</span></div></div><div class="apc-chart-legend">'+slices.map(x=>'<div class="apc-legend-row"><i style="background:'+x.color+'"></i><span>'+esc(x.name)+'</span><b>'+x.value.toLocaleString()+'</b><small>'+x.pct.toFixed(1)+'%</small></div>').join("")+'</div></div><div class="apc-recency"><div class="apc-recency-ring" style="--apc-progress:'+recentShare+'%"><span>'+Math.round(recentShare)+'%</span></div><div><b>Recent activity share</b><small>Posts from the last 24 hours as a share of all matching records</small></div></div>':'<div class="empty-state">No qualifying posts have been ingested yet.</div>';
  const hours=data.hourly||[], max=Math.max(1,...hours.map(x=>Number(x.count||0)));
  $("#activity-chart").innerHTML=hours.length?'<div class="chart-bars">'+hours.map(x=>'<div class="chart-column" title="'+esc(date(x.bucket))+': '+Number(x.count)+' posts"><span class="chart-value">'+Number(x.count||0)+'</span><div class="chart-bar" style="height:'+Math.max(3,Number(x.count||0)/max*100)+'%"></div><small>'+new Date(x.bucket).toLocaleTimeString([], {hour:"2-digit"})+'</small></div>').join("")+'</div>':'<div class="empty-state">No activity in the selected period.</div>';
  const posts=data.posts||[];
  feed.innerHTML=posts.length?posts.map(x=>'<article class="feed-post"><div class="feed-meta"><span>'+esc(x.platform)+'</span><span>'+esc(date(x.publishedAt))+'</span></div><p>'+esc(x.postText)+'</p><div class="feed-bottom"><span>'+esc(x.authorHandle||"Public account")+'</span><a href="'+esc(x.postUrl)+'" target="_blank" rel="noopener noreferrer">Open original post ↗</a></div></article>').join(""):'<div class="empty-state">No qualifying posts recorded yet. The count remains at zero until a real public post containing #Sarafadeen is ingested.</div>';
  $("#monitor-footnote").textContent="Last successful API check: "+new Date(data.generatedAt||Date.now()).toLocaleString()+". Counts exclude duplicates and posts that fail the exact hashtag check.";
 }catch(e){state.textContent="Monitor unavailable";$("#monitor-dot").classList.remove("online");$("#monitor-updated").textContent="Unavailable";feed.innerHTML='<div class="empty-state">The live monitor could not be reached: '+esc(e.message)+'. Existing counts are not being fabricated.</div>';}
}


async function enableNotifications(){
 const button=$("#enable-notifications"), status=$("#notification-status");
 if(!("serviceWorker" in navigator)||!("PushManager" in window)||!("Notification" in window)){if(status)status.textContent="Push notifications are not supported in this browser.";return}
 if(Notification.permission==="denied"){if(status)status.textContent="Notifications are blocked in browser settings. Allow them there, then try again.";return}
 try{
  if(status)status.textContent="Requesting notification permission…";
  const permission=await Notification.requestPermission();
  if(permission!=="granted"){if(status)status.textContent="Notification permission was not granted.";return}
  const registration=await navigator.serviceWorker.register("./sw.js");
  const keyData=await request("/v1/notifications/public-key");
  const decode=value=>Uint8Array.from(atob(value.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0));
  let subscription=await registration.pushManager.getSubscription();
  if(!subscription)subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decode(keyData.publicKey)});
  const response=await fetch(API+"/v1/notifications/subscribe",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({subscription:subscription.toJSON()})});
  if(!response.ok)throw new Error("Notification service returned "+response.status);
  if(status)status.textContent="Notifications enabled on this device.";
  if(button)button.textContent="Disable notifications";
 }catch(error){if(status)status.textContent="Could not enable notifications: "+error.message}
}
async function disableNotifications(){
 const status=$("#notification-status"),button=$("#enable-notifications");
 try{
  const registration=await navigator.serviceWorker.getRegistration("./");
  const subscription=await registration?.pushManager.getSubscription();
  if(subscription){await fetch(API+"/v1/notifications/unsubscribe",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({endpoint:subscription.endpoint})});await subscription.unsubscribe()}
  if(status)status.textContent="Notifications disabled on this device.";
  if(button)button.textContent="Enable notifications";
 }catch(error){if(status)status.textContent="Could not disable notifications: "+error.message}
}

const INTEGRATION_SELECTION_KEY="sarafadeen.integrationSelection.v1";
let integrationCatalog=[];
function selectedIntegrations(){try{return JSON.parse(localStorage.getItem(INTEGRATION_SELECTION_KEY)||"[]")}catch{return []}}
function saveIntegrationSelection(ids){try{localStorage.setItem(INTEGRATION_SELECTION_KEY,JSON.stringify(ids))}catch{}}
function renderIntegrations(){
 const groups=$("#integration-groups");
 if(!groups)return;
 if(!integrationCatalog.length){groups.innerHTML='<div class="empty-state">No integration catalogue was returned by the API.</div>';return}
 const selected=new Set(selectedIntegrations());
 const names={social:"Social platforms",video:"Video and livestream platforms",community:"Community platforms",publisher:"News and publisher feeds",public_data:"Government and public datasets",aggregator:"Unified API providers"};
 const ordered=["social","video","community","publisher","public_data","aggregator"];
 groups.innerHTML=ordered.map(kind=>{
  const items=integrationCatalog.filter(x=>x.kind===kind);
  if(!items.length)return "";
  return '<section class="integration-group"><h2>'+esc(names[kind]||kind)+'</h2><div class="integration-grid">'+items.map(item=>{
   const status=item.configured?"configured_not_tested":"not_configured";
   const label=item.connectionStatus==="public_access_unverified"?"Public API · connection test pending":(item.configured?"Credentials present · not tested":"Not configured");
   const env=(item.requiredEnvironment||[]).join(" · ");
   return '<article class="integration-card"><div class="integration-card-head"><div><h3>'+esc(item.name)+'</h3><span class="integration-status '+status+'">'+label+'</span></div><label class="integration-select"><input type="checkbox" data-integration="'+esc(item.id)+'" '+(selected.has(item.id)?"checked":"")+'> Include</label></div><p>'+esc(item.access||"See provider documentation for access requirements.")+'</p><div class="integration-capabilities">Capabilities: '+esc((item.capabilities||[]).join(", "))+'</div><p class="integration-env">Server variables: '+esc(env||"None required")+'</p><a href="'+esc(item.docs)+'" target="_blank" rel="noopener noreferrer">Developer documentation ↗</a></article>';
  }).join("")+'</div></section>';
 }).join("");
 const count=$("#integration-count");
 if(count)count.textContent=integrationCatalog.length+" integrations assessed · "+selected.size+" selected";
 groups.querySelectorAll("[data-integration]").forEach(input=>input.addEventListener("change",()=>{
  const ids=new Set(selectedIntegrations());
  if(input.checked)ids.add(input.dataset.integration);else ids.delete(input.dataset.integration);
  saveIntegrationSelection([...ids]);renderIntegrations();
 }));
}
async function loadIntegrations(){
 const target=$("#integration-groups");
 if(target)target.innerHTML='<div class="empty-state">Loading the latest API connection catalogue…</div>';
 try{
  const data=await request("/v1/integrations/catalog");
  integrationCatalog=Array.isArray(data.integrations)?data.integrations:[];
  renderIntegrations();
 }catch(error){
  if(target)target.innerHTML='<div class="empty-state">Could not load the API catalogue: '+esc(error.message)+'. Check that the backend deployment includes the integration catalogue update.</div>';
  const count=$("#integration-count");if(count)count.textContent="Catalogue unavailable";
 }
}
function setAllIntegrations(enabled){
 const ids=enabled?integrationCatalog.map(item=>item.id):[];
 saveIntegrationSelection(ids);renderIntegrations();
}
$("#select-all-integrations")?.addEventListener("click",()=>setAllIntegrations(true));
$("#clear-integrations")?.addEventListener("click",()=>setAllIntegrations(false));
$("#refresh-integrations")?.addEventListener("click",loadIntegrations);


// Secure social-account OAuth controls. The administrator token is memory-only.
let oauthAdminToken="";
const oauthLabels={x:"X",reddit:"Reddit",youtube:"YouTube / Google",facebook:"Facebook",instagram:"Instagram",threads:"Threads",tiktok:"TikTok",linkedin:"LinkedIn",mastodon:"Mastodon"};
const oauthCollectorStatus={
 x:"Collector implemented, but X read access may require a paid API entitlement. Paid access will not be activated.",
 reddit:"Collector ready — permitted public search results and returned comment threads.",
 youtube:"Collector ready — public video search and available comments.",
 mastodon:"Collector ready — public tag timeline on the configured instance.",
 facebook:"Collector reads Oyo-relevant posts from Pages you administer. Reading comments requires pages_read_engagement and pages_read_user_content; visitor posts and private profiles are not included.",
 instagram:"Collector reads Oyo-relevant media captions from linked professional accounts. Reading comments requires instagram_manage_comments; private content is not collected.",
 threads:"OAuth can be stored, but automated Threads collection is not yet implemented.",
 tiktok:"OAuth can be stored, but automated TikTok collection is not yet implemented.",
 linkedin:"Basic identity only; organisation and member-content collection is not implemented or approved."
};
async function oauthRequest(path,options={}){
 if(!oauthAdminToken)throw new Error("Unlock connection management first.");
 const headers={Accept:"application/json",Authorization:"Bearer "+oauthAdminToken,...(options.body?{"Content-Type":"application/json"}:{})};
 const response=await fetch(API+path,{...options,headers,credentials:"omit"});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(data.error||"Authorization service returned "+response.status);
 return data;
}
function renderOAuthProviders(providers){
 const scopeNote=$("#oauth-provider-scope-note");if(scopeNote)scopeNote.textContent="Start with Google/YouTube, Facebook and Instagram. Other platforms are hidden until you choose to add them.";
 const target=$("#oauth-provider-grid");if(!target)return;
 target.innerHTML=providers.filter(p=>["youtube","facebook","instagram"].includes(p.id)).map(p=>{
  const state=p.connected?'<span class="oauth-state connected">Connected</span>':p.configured?'<span class="oauth-state ready">Ready to sign in</span>':'<span class="oauth-state setup">Setup required</span>';
  const action='<button class="btn primary" data-oauth-connect="'+esc(p.id)+'" type="button" '+(!p.configured?'disabled':'')+'>'+(p.connected?'Re-authorise account':'Sign in / grant permission')+'</button>'+(p.connected?'<button class="btn secondary" data-oauth-disconnect="'+esc(p.id)+'" type="button">Disconnect</button>':'');
  return '<article class="oauth-provider-card"><div class="oauth-provider-top"><strong>'+esc(p.label)+'</strong>'+state+'</div><p>'+esc(p.note||"Official provider authorization")+'</p><small>Requested: '+esc((p.scopes||[]).join(", "))+'</small><small class="oauth-collector-status">'+esc(oauthCollectorStatus[p.id]||"Collector capability has not been verified.")+'</small>'+(p.developerUrl?'<a class="oauth-developer-link" href="'+esc(p.developerUrl)+'" target="_blank" rel="noopener noreferrer">Developer app setup ↗</a>':'')+'<div class="oauth-provider-action">'+action+'</div></article>';
 }).join("");
 target.querySelectorAll("[data-oauth-connect]").forEach(button=>button.addEventListener("click",async()=>{
  button.disabled=true;button.textContent="Opening sign-in…";
  const authWindow=window.open("about:blank","_blank");
  try{
   const result=await oauthRequest("/v1/auth/connect/"+encodeURIComponent(button.dataset.oauthConnect),{method:"POST"});
   if(authWindow&&!authWindow.closed)authWindow.location.replace(result.authorizationUrl);
   else window.location.assign(result.authorizationUrl);
  }catch(error){
   if(authWindow&&!authWindow.closed)authWindow.close();
   $("#oauth-status").textContent=error.message;button.disabled=false;button.textContent="Sign in / grant permission";
  }
 }));
 target.querySelectorAll("[data-oauth-disconnect]").forEach(button=>button.addEventListener("click",async()=>{
  if(!confirm("Disconnect "+(oauthLabels[button.dataset.oauthDisconnect]||button.dataset.oauthDisconnect)+" from this monitoring service?"))return;
  button.disabled=true;
  try{await oauthRequest("/v1/auth/connections/"+encodeURIComponent(button.dataset.oauthDisconnect),{method:"DELETE"});await loadOAuthConnections();}
  catch(error){$("#oauth-status").textContent=error.message;button.disabled=false;}
 }));
}
async function loadOAuthReadiness(){
 const panel=$("#oauth-readiness");if(!panel)return;
 if(!API){panel.textContent="API URL is not configured for this site.";return;}
 try{
  const response=await fetch(API+"/v1/auth/readiness",{headers:{Accept:"application/json"},credentials:"omit",cache:"no-store"});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error("API readiness check returned "+response.status);
  const checks=[
   ["Database",data.databaseConfigured],
   ["Administrator access token",data.adminAuthConfigured],
   ["Token encryption key",data.encryptionKeyConfigured],
   ["HTTPS OAuth callback",data.redirectUriConfigured]
  ];
  const missing=checks.filter(x=>!x[1]).map(x=>x[0]);
  const readyProviders=(data.providers||[]).filter(x=>x.configured);
  const providerSummary=readyProviders.length?readyProviders.map(x=>x.label).join(", "):"No social provider client credentials are configured yet.";
  panel.innerHTML='<strong>'+(missing.length?"Setup needed":"Server prerequisites ready")+'</strong><ul>'+checks.map(x=>'<li><span class="oauth-check '+(x[1]?"ok":"missing")+'">'+(x[1]?"Ready":"Missing")+'</span> '+esc(x[0])+'</li>').join("")+'</ul><p><strong>Provider apps:</strong> '+esc(providerSummary)+'</p>'+(data.redirectUri?'<p><strong>OAuth callback to register with your provider:</strong><code>'+esc(data.redirectUri)+'</code></p>':'<p>Set OAUTH_REDIRECT_URI to <code>https://camptech-oyo-api.onrender.com/v1/auth/callback</code> in the API service.</p>')+'<p class="oauth-setup-help">Only boolean status is shown here. Add credentials privately in the <a href="https://dashboard.render.com/web/srv-dc4chmmq1p3s73dj5e0g" target="_blank" rel="noopener noreferrer">Render API service settings</a>; never paste secrets into this page.</p>'+(readyProviders.length?"":'<section class="oauth-first-provider"><h3>Enable Google / YouTube sign-in first</h3><ol><li>Open <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noopener noreferrer">Google Cloud credentials</a> and create an OAuth client ID of type <strong>Web application</strong>.</li><li>Add this exact authorised redirect URI: <code>https://camptech-oyo-api.onrender.com/v1/auth/callback</code>.</li><li>In Render, add <code>GOOGLE_OAUTH_CLIENT_ID</code> and <code>GOOGLE_OAUTH_CLIENT_SECRET</code> as private environment variables.</li><li>Save the changes, wait for the API redeploy, return here and unlock with the existing administrator token.</li></ol><p>The Google sign-in asks the provider to show its account chooser. The requested YouTube permission is read-only. To enable Facebook, Instagram, Threads or other providers, create their own approved developer apps and add the client credentials in Render.</p></section>');
 }catch(error){panel.textContent="Could not check server setup: "+error.message;}
}
async function loadOAuthConnections(){
 const target=$("#oauth-provider-grid");if(target)target.innerHTML='<div class="empty-state">Checking secure account connections…</div>';
 try{
  const data=await oauthRequest("/v1/auth/connections");
  renderOAuthProviders(data.providers||[]);
  $("#oauth-status").textContent="Connection manager unlocked. "+(data.providers||[]).filter(x=>x.connected).length+" account connections currently stored.";
 }catch(error){if(target)target.innerHTML='<div class="empty-state">'+esc(error.message)+'</div>';$("#oauth-status").textContent=error.message;}
}
$("#oauth-unlock")?.addEventListener("click",async()=>{
 const value=$("#oauth-admin-token")?.value||"";
 if(!value.trim()){ $("#oauth-status").textContent="Enter your administrator token to continue.";return;}
 oauthAdminToken=value.trim();$("#oauth-admin-token").value="";
 await loadOAuthConnections();
});
window.addEventListener("message",event=>{
 if(event.origin!==location.origin||event.data?.type!=="sarafadeen-oauth-complete")return;
 const provider=oauthLabels[event.data.provider]||event.data.provider||"platform";
 $("#oauth-status").textContent=event.data.status==="connected"?"Authorization completed for "+provider+".": "Authorization did not complete for "+provider+".";
 if(oauthAdminToken)loadOAuthConnections();
});
const oauthResult=new URLSearchParams(location.search);
if(oauthResult.get("oauth")){
 const provider=oauthLabels[oauthResult.get("provider")]||oauthResult.get("provider")||"platform";
 const status=oauthResult.get("oauth")==="connected"?"Authorization completed for "+provider+". Unlock the connection centre to confirm the saved connection.":"Authorization did not complete: "+(oauthResult.get("reason")||"provider declined or access expired")+".";
 sessionStorage.setItem("sarafadeen.oauth.notice",status);
 try{if(window.opener&&!window.opener.closed)window.opener.postMessage({type:"sarafadeen-oauth-complete",status:oauthResult.get("oauth"),provider:oauthResult.get("provider")},location.origin);}catch{}
 history.replaceState(null,"",location.pathname+"#integrations");
}
try{const notice=sessionStorage.getItem("sarafadeen.oauth.notice");if(notice){const status=$("#oauth-status");if(status)status.textContent=notice;sessionStorage.removeItem("sarafadeen.oauth.notice");}}catch{}

// Theme: light is the default; users can switch to dark and the choice persists on this device.
const themeToggle=$("#theme-toggle");
function applyTheme(theme){
 const selected=theme==="dark"?"dark":"light";
 document.documentElement.setAttribute("data-ephinta-theme",selected);
 if(themeToggle){
  const next=selected==="dark"?"light":"dark";
  themeToggle.setAttribute("aria-label","Switch to "+next+" mode");
  themeToggle.setAttribute("title","Switch to "+next+" mode");
  themeToggle.setAttribute("aria-pressed",String(selected==="dark"));
 }
 try{localStorage.setItem("sarafadeen.theme",selected)}catch{}
}
let savedTheme="light";
try{savedTheme=localStorage.getItem("sarafadeen.theme")||"light"}catch{}
applyTheme(savedTheme);
themeToggle?.addEventListener("click",()=>applyTheme(document.documentElement.getAttribute("data-ephinta-theme")==="dark"?"light":"dark"));
function navigate(view){document.querySelectorAll(".view").forEach(x=>x.classList.toggle("active",x.id==="view-"+view));document.querySelectorAll(".nav-link").forEach(x=>x.classList.toggle("active",x.dataset.view===view));$("#crumb-current").textContent=view.toUpperCase();history.replaceState(null,"","#"+view);$("#sidebar").classList.remove("open");$("#scrim").classList.remove("show");if(view==="field")renderLocal();if(view==="integrations"){loadIntegrations();loadOAuthReadiness()}}
document.querySelectorAll("[data-report]").forEach(b=>b.addEventListener("click",()=>{const periodTabs=$("#performance-period-tabs");if(periodTabs)periodTabs.hidden=b.dataset.report!=="performance";if(b.dataset.report==="performance")loadPerformanceAnalytics("90");else loadDiscourseAnalytics(b.dataset.report)}));
document.querySelectorAll("[data-performance-period]").forEach(b=>b.addEventListener("click",()=>loadPerformanceAnalytics(b.dataset.performancePeriod)));
$("#refresh-coverage")?.addEventListener("click",loadProviderCoverage);$("#refresh-collected")?.addEventListener("click",loadCollectedRecords);
$("#enable-notifications")?.addEventListener("click",()=>("Notification" in window && Notification.permission==="granted")?disableNotifications():enableNotifications());
document.querySelectorAll("[data-view]").forEach(a=>a.addEventListener("click",e=>{e.preventDefault();navigate(a.dataset.view)}));document.querySelectorAll("[data-go]").forEach(b=>b.addEventListener("click",()=>navigate(b.dataset.go)));
$("#menu-btn").addEventListener("click",()=>{$("#sidebar").classList.add("open");$("#scrim").classList.add("show")});$("#scrim").addEventListener("click",()=>{$("#sidebar").classList.remove("open");$("#scrim").classList.remove("show")});
$("#refresh-updates").addEventListener("click",loadAll);
$("#refresh-monitor").addEventListener("click",loadHashtag);$("#updates-search").addEventListener("input",e=>{const q=e.target.value.toLowerCase();updateCards(updates.filter(x=>[x.title,x.summary,x.topic,x.sourceName].join(" ").toLowerCase().includes(q)),$("#updates-list"))});
$("#monitor-form").addEventListener("submit",async e=>{e.preventDefault();const q=$("#monitor-query").value.trim();const target=$("#monitor-results");target.innerHTML='<div class="empty-state">Searching the 90-day public-source archive…</div>';try{const data=await request("/v1/monitoring/collected?limit=250&q="+encodeURIComponent(q));const rows=data.items||[];target.innerHTML=rows.length?'<p class="map-note">'+Number(rows.length).toLocaleString()+' matching collected records · '+esc(date(data.from))+' to '+esc(date(data.to))+'</p>'+rows.map(x=>'<article class="feed-post"><div class="feed-meta"><span>'+esc(x.platform||"public source")+'</span><span>'+esc(date(x.publishedAt))+'</span></div><p>'+esc(x.text||"No source excerpt supplied.")+'</p><div class="feed-bottom"><span>'+esc(x.authorHandle||"Publisher not supplied")+'</span>'+(x.sourceUrl?'<a href="'+esc(x.sourceUrl)+'" target="_blank" rel="noopener noreferrer">Open original source ↗</a>':"")+'</div><small class="feed-match-note">Match: '+esc(x.matchedPhrase||x.matchReason||"legacy record")+' · '+(x.matchConfidence==null?"confidence unavailable":Math.round(Number(x.matchConfidence)*100)+"% confidence")+' · '+esc(x.collectionMethod||"legacy collection")+'</small></article>').join(""):'<div class="empty-state">No collected records matched that keyword in the 90-day archive. Try a spelling variant or another keyword.</div>'}catch(err){target.innerHTML='<div class="empty-state">'+esc(err.message)+'. The archive is unavailable until the API and database are connected.</div>'}});
const KEY="camptech.fieldReports.v1";function localRows(){try{return JSON.parse(localStorage.getItem(KEY)||"[]")}catch{return []}}
function renderLocal(){const rows=localRows();$("#local-reports").innerHTML=rows.length?rows.map(x=>'<article class="record"><div class="record-meta">'+esc(x.category)+' · '+esc(date(x.createdAt))+'</div><h3>'+esc(x.lga)+(x.ward?" · "+esc(x.ward):"")+'</h3><p>'+esc(x.description)+'</p>'+(x.sourceUrl?'<a href="'+esc(x.sourceUrl)+'" target="_blank" rel="noopener noreferrer">Supporting source ↗</a>':"")+'<p><span class="badge">LOCAL DRAFT · NOT SUBMITTED</span></p></article>').join(""):'<div class="empty-state">No local drafts saved on this device.</div>'}
$("#field-form").addEventListener("submit",e=>{e.preventDefault();const f=new FormData(e.currentTarget);const rows=localRows();rows.unshift({category:f.get("category"),lga:f.get("lga"),ward:f.get("ward"),description:f.get("description"),sourceUrl:f.get("sourceUrl"),createdAt:new Date().toISOString()});try{localStorage.setItem(KEY,JSON.stringify(rows.slice(0,100)));e.currentTarget.reset();$("#field-feedback").textContent="Draft saved in this browser only. It has NOT been sent to the team or server.";renderLocal()}catch{$("#field-feedback").textContent="Could not save locally. Check browser storage availability."}});
$("#clear-reports").addEventListener("click",()=>{if(confirm("Delete all field-report drafts saved on this device?")){localStorage.removeItem(KEY);renderLocal()}});
function showDashboard(){document.body.classList.remove("intro-open");const intro=$("#intro-page");if(intro)intro.hidden=true;history.replaceState(null,"","#dashboard");navigate("home");}
function showIntroduction(){const intro=$("#intro-page");if(intro)intro.hidden=false;document.body.classList.add("intro-open");history.replaceState(null,"","#intro");$("#sidebar").classList.remove("open");$("#scrim").classList.remove("show");}
document.querySelectorAll("[data-enter-dashboard]").forEach(button=>button.addEventListener("click",showDashboard));
$("#return-intro")?.addEventListener("click",event=>{event.preventDefault();showIntroduction()});
const ELECTION_FIELD_URL="./election-field.json";
const ELECTION_CALENDAR=[
 {id:"national",label:"Presidential & National Assembly",campaignStart:"2026-08-19T00:00:00+01:00",campaignEnd:"2027-01-14T23:59:59+01:00",election:"2027-01-16T08:00:00+01:00",office:"National contests"},
 {id:"state",label:"Governorship & State House of Assembly",campaignStart:"2026-09-09T00:00:00+01:00",campaignEnd:"2027-02-04T23:59:59+01:00",election:"2027-02-06T08:00:00+01:00",office:"State contests"}
];
let electionActors=[];
function daysUntil(value){return Math.max(0,Math.ceil((new Date(value).getTime()-Date.now())/86400000));}
function electionDate(value){return new Date(value).toLocaleDateString("en-NG",{day:"numeric",month:"short",year:"numeric",timeZone:"Africa/Lagos"});}
function renderElectionCalendar(){
 const target=$("#election-countdowns"); if(!target)return;
 target.innerHTML=ELECTION_CALENDAR.map(item=>{
  const start=new Date(item.campaignStart),end=new Date(item.campaignEnd),now=new Date();
  const campaign=now<start?"Campaign opens in "+daysUntil(item.campaignStart)+" days":now<=end?"Campaign period is underway":"Campaign period closed";
  const days=daysUntil(item.election);
  return '<article class="election-countdown-card"><span class="eyebrow">'+esc(item.office)+'</span><h3>'+esc(item.label)+'</h3><div class="election-days"><strong>'+days+'</strong><span>days to election</span></div><p><b>Election day:</b> '+esc(electionDate(item.election))+'</p><p><b>Campaign:</b> '+esc(campaign)+'</p><p><b>Campaign closes:</b> '+esc(electionDate(item.campaignEnd))+'</p><a href="https://www.inecnigeria.org/" target="_blank" rel="noopener noreferrer">Check INEC calendar ↗</a></article>';
 }).join("");
}
function renderElectionField(){
 const target=$("#election-field-list");if(!target)return;
 const office=$("#election-office-filter")?.value||"all",party=$("#election-party-filter")?.value||"all";
 const rows=electionActors.filter(x=>(office==="all"||x.office===office)&&(party==="all"||x.party===party));
 const primary=rows.find(x=>x.name==="ALLI SHARAF ADEEN ABIODUN");
 const orderedRows=primary?[primary,...rows.filter(x=>x!==primary)]:rows;
 const registers=Array.isArray(window.__electionRegisters)?window.__electionRegisters:[];
 const candidateHtml=orderedRows.map(x=>{
  const isPrimary=x.name==="ALLI SHARAF ADEEN ABIODUN";
  return '<article class="election-actor-card'+(isPrimary?' primary-subject-card':'')+'"><div>'+(isPrimary?'<span class="primary-subject-tag">MAIN MONITORING SUBJECT</span>':'')+'<span class="eyebrow">'+esc(x.officeLabel||x.office)+'</span><h4>'+esc(x.name)+'</h4><p>'+esc(x.party||"Party not stated")+(x.constituency?" · "+esc(x.constituency):"")+(x.runningMate?" · Deputy: "+esc(x.runningMate):"")+'</p><small>'+esc(x.status||"INEC candidate list")+'</small></div><a href="'+esc(x.sourceUrl)+'" target="_blank" rel="noopener noreferrer">View INEC record ↗</a></article>';
 }).join("");
 const registerHtml=registers.map(x=>'<article class="election-actor-card register-card"><div><span class="eyebrow">OFFICIAL INEC REGISTER</span><h4>'+esc(x.title)+'</h4><p>'+esc(x.description)+'</p><small>INEC publication: '+esc(x.published||"31 October 2026")+'</small></div><a href="'+esc(x.sourceUrl)+'" target="_blank" rel="noopener noreferrer">Open full list ↗</a></article>').join("");
 target.innerHTML=(candidateHtml+registerHtml)||'<div class="empty-state">No official candidate records match this filter. Check the INEC source register for updates.</div>';
}
async function loadElectionCalendar(){
 renderElectionCalendar();
 $("#election-calendar-checked") && ($("#election-calendar-checked").textContent="INEC calendar · checked "+new Date().toLocaleDateString("en-NG"));
 try{
  const response=await fetch(ELECTION_FIELD_URL,{cache:"no-store"});
  if(!response.ok)throw new Error("Election field register unavailable");
  const data=await response.json();
  electionActors=Array.isArray(data.candidates)?data.candidates.filter(x=>x&&x.name&&x.sourceUrl&&/^https?:/.test(x.sourceUrl)):[];
  window.__electionRegisters=Array.isArray(data.registers)?data.registers.filter(x=>x&&x.title&&x.sourceUrl&&/^https?:/.test(x.sourceUrl)):[];
  const partySelect=$("#election-party-filter");
  if(partySelect){const parties=[...new Set(electionActors.map(x=>x.party).filter(Boolean))].sort();partySelect.innerHTML='<option value="all">All parties</option>'+parties.map(p=>'<option value="'+esc(p)+'">'+esc(p)+'</option>').join("");}
  renderElectionField();
 }catch(error){const target=$("#election-field-list");if(target)target.innerHTML='<div class="empty-state">Verified candidate register could not be loaded. '+esc(error.message)+'. The official INEC source remains available above.</div>';}
}
$("#election-office-filter")?.addEventListener("change",renderElectionField);
$("#election-party-filter")?.addEventListener("change",renderElectionField);
const hash=location.hash.replace("#","");if(["updates","monitoring","operations","field","integrations"].includes(hash)){document.body.classList.remove("intro-open");navigate(hash)}else if(hash==="dashboard"||hash==="home"){document.body.classList.remove("intro-open");navigate("home")}loadAll();renderLocal();loadElectionCalendar();loadHashtag();loadKeywordInsights();loadDiscourseAnalytics();loadProviderCoverage();loadCollectedRecords();loadIntegrations();loadOyoScope();loadGeographicEvidence();monitorTimer=setInterval(loadHashtag,5000);setInterval(()=>{if(document.visibilityState==="visible")loadCollectedRecords()},5000);coverageTimer=setInterval(()=>{if(document.visibilityState==="visible")loadProviderCoverage()},30000);document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")loadProviderCoverage()});



window.__camptechAppReady=true;
})();