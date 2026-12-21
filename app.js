/* Course study space · original PDF + teacher-context companion */
const $=s=>document.querySelector(s);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const courses={
 bmeb316:{code:"BMEB316",name:"医学图像处理",data:"data/content.json",footer:"Medical Image Processing / Yiming Li",search:"搜索 Nyquist、卷积、位深、相位…",examSearch:"零频、补零、不考、Quiz、展示时间…"},
 ai301:{code:"AI301",name:"计算机体系结构",data:"ai301/data/content.json",footer:"AI301 / Computer System Architecture",search:"搜索 MIPS、补码、寄存器、数据通路…",examSearch:"指令、性能、Quiz、实验、考核范围…"},
 hum053:{code:"HUM053",name:"中国哲学导论",data:"hum053/data/content.json",footer:"HUM053 / 中国哲学导论",search:"搜索 孔子、仁礼、孟子、性善、庄子、齐物…",examSearch:"考试形式、孔子、孟子、庄子、复习练习…"}
};
const siteStateKey="study-site-state";
let siteSaved={};try{siteSaved=JSON.parse(localStorage.getItem(siteStateKey)||"{}")||{}}catch{}
function saveSiteState(lastCourseId){try{localStorage.setItem(siteStateKey,JSON.stringify({lastCourse:lastCourseId}))}catch{}}
const requestedCourse=new URLSearchParams(location.search).get("course");
const courseId=Object.hasOwn(courses,requestedCourse)?requestedCourse:(Object.hasOwn(courses,siteSaved.lastCourse)?siteSaved.lastCourse:"bmeb316");
const primaryRecording={hum053:{lec1:"rec20",lec2:"rec19",lec3:"rec18",lec4:"rec17",lec5:"rec16",lec6:"rec15",lec7:"rec14",lec8:"rec13",lec9:"rec12",lec10:"rec11"}};
function sameLectureAudio(d,p){
 if(courseId!=="hum053")return Boolean(p?.note?.sourceIds?.length);
 const primary=primaryRecording[courseId]?.[d?.id];
 return Boolean(primary&&p?.note?.sourceIds?.some(id=>String(id).startsWith(primary+"-")));
}
function noteSourceScope(d,p){
 if(courseId!=="hum053"||!p?.note?.sourceIds?.length)return "";
 const primary=primaryRecording[courseId]?.[d?.id],same=sameLectureAudio(d,p);
 const hasOther=p.note.sourceIds.some(id=>!String(id).startsWith(primary+"-"));
 return same?(hasOther?"本讲录音为主；其他讲次仅作补充":"本讲录音"):"跨讲复述：采用老师在其他讲次对相同内容的讲解";
}
const course=courses[courseId];
const stateKey=courseId+"-state";
const S={data:null,deck:null,page:1,cache:new Map(),pending:new Map(),task:null,textLayer:null,annotations:null,seq:0,fit:"page",zoom:1,noteFontSize:15,panelWidth:null,libTab:"decks",indexFilter:"all",collapsedNodes:new Set(),initializedTrees:new Set(),collapsedDeckGroups:new Set(),deckPositions:{},companionScroll:null,stageScroll:null,libraryScroll:{decks:0,pages:0},pendingCompanionRestore:null,pendingStageRestore:null,restoringInitial:false,loadingTimer:null,lastRenderedDeck:null,examHighlightId:null,panel:true,star:new Set(),matches:[],sel:0,libraryCollapsed:false,theme:"light",focusIncludeClass:true,examCategory:"all",modalReturnFocus:null,modalBackground:null};
let saved={};try{saved=JSON.parse(localStorage.getItem(stateKey)||"{}")||{}}catch{}
if(Array.isArray(saved.bookmarks))S.star=new Set(saved.bookmarks);
if(saved.panel!==undefined)S.panel=!!saved.panel;
if(typeof saved.noteFontSize==="number"&&Number.isFinite(saved.noteFontSize))S.noteFontSize=clamp(saved.noteFontSize,12.5,18.5);
if(typeof saved.panelWidth==="number"&&Number.isFinite(saved.panelWidth))S.panelWidth=clamp(Math.round(saved.panelWidth),300,640);
if(saved.libraryCollapsed===true)S.libraryCollapsed=true;
if(saved.theme==="dark")S.theme="dark";
if(saved.focusIncludeClass===false)S.focusIncludeClass=false;
if(saved.fit==="width"||saved.fit==="page")S.fit=saved.fit;
if(typeof saved.zoom==="number"&&Number.isFinite(saved.zoom))S.zoom=clamp(Math.round(saved.zoom*100)/100,0.6,2.4);
if(saved.libTab==="pages"||saved.libTab==="decks")S.libTab=saved.libTab;
if(["all","focus","star"].includes(saved.indexFilter))S.indexFilter=saved.indexFilter;
if(Array.isArray(saved.collapsedNodes))S.collapsedNodes=new Set(saved.collapsedNodes.filter(x=>typeof x==="string"));
if(Array.isArray(saved.initializedTrees))S.initializedTrees=new Set(saved.initializedTrees.filter(x=>typeof x==="string"));
if(Array.isArray(saved.collapsedDeckGroups))S.collapsedDeckGroups=new Set(saved.collapsedDeckGroups.filter(x=>typeof x==="string"));
if(saved.deckPositions&&typeof saved.deckPositions==="object"&&!Array.isArray(saved.deckPositions)){
 for(const [k,v] of Object.entries(saved.deckPositions)){
  if(k&&k!=="__proto__"&&k!=="constructor"&&k!=="prototype"&&typeof v==="number"&&Number.isFinite(v)&&v>=1)S.deckPositions[k]=Math.round(v);
 }
}
if(saved.companionScroll&&typeof saved.companionScroll.key==="string"&&typeof saved.companionScroll.top==="number"&&Number.isFinite(saved.companionScroll.top)&&saved.companionScroll.top>=0){
 S.companionScroll={key:saved.companionScroll.key,top:Math.round(saved.companionScroll.top)};
}
if(saved.stageScroll&&typeof saved.stageScroll.key==="string"&&typeof saved.stageScroll.top==="number"&&Number.isFinite(saved.stageScroll.top)&&typeof saved.stageScroll.left==="number"&&Number.isFinite(saved.stageScroll.left)){
 S.stageScroll={key:saved.stageScroll.key,top:Math.max(0,Math.round(saved.stageScroll.top)),left:Math.max(0,Math.round(saved.stageScroll.left))};
}
if(saved.libraryScroll&&typeof saved.libraryScroll==="object"){
 const d=saved.libraryScroll.decks,p=saved.libraryScroll.pages;
 if(typeof d==="number"&&Number.isFinite(d)&&d>=0)S.libraryScroll.decks=Math.round(d);
 if(typeof p==="number"&&Number.isFinite(p)&&p>=0)S.libraryScroll.pages=Math.round(p);
}
if(typeof saved.examCategory==="string"&&saved.examCategory)S.examCategory=saved.examCategory;
const deck=id=>S.data&&S.data.decks.find(x=>x.id===id);
const slide=()=>S.data&&S.deck&&S.data.slides[S.deck.id][S.page-1];
const key=(d,p)=>d+":"+p;
const pageHasAudio=(d,p)=>Boolean(p&&(typeof p.audioSupported==="boolean"?p.audioSupported&&p.note:d?.audio));
const pageHasNote=(d,p)=>Boolean(pageHasAudio(d,p)||(p?.note?.slideOnly===true));
function savedDeckPage(id){
 const d=deck(id);if(!d)return 1;
 const raw=S.deckPositions[id];
 return typeof raw==="number"&&Number.isFinite(raw)?clamp(Math.round(raw),1,d.pages):1;
}
function save(){
 if(S.deck){
  S.deckPositions[S.deck.id]=S.page;
 }
 try{
  localStorage.setItem(stateKey,JSON.stringify({
   last:S.deck?[S.deck.id,S.page]:saved.last,
   bookmarks:[...S.star],
   panel:S.panel,
   noteFontSize:S.noteFontSize,
   panelWidth:S.panelWidth,
   libraryCollapsed:S.libraryCollapsed,
   theme:S.theme,
   focusIncludeClass:S.focusIncludeClass,
   fit:S.fit,
   zoom:S.zoom,
   libTab:S.libTab,
   indexFilter:S.indexFilter,
   collapsedNodes:[...S.collapsedNodes],
   initializedTrees:[...S.initializedTrees],
   collapsedDeckGroups:[...S.collapsedDeckGroups],
   deckPositions:S.deckPositions,
   companionScroll:S.companionScroll,
   stageScroll:S.stageScroll,
   libraryScroll:S.libraryScroll,
   examCategory:S.examCategory
  }));
 }catch{}
 saveSiteState(courseId);
}
function route(){let h=location.hash.slice(1).match(/^([a-z0-9]+)\/(\d+)$/i);if(h&&deck(h[1]))return [h[1],Number(h[2])];return saved.last&&deck(saved.last[0])?saved.last:[S.data.decks[0].id,1]}
function routeWrite(id,p,replace=false){
 const h="#"+id+"/"+p;
 const needsCourseParam=!Object.hasOwn(courses,requestedCourse)&&courseId!=="bmeb316";
 if(!needsCourseParam&&location.hash===h)return;
 let target=h;
 if(needsCourseParam){
  try{
   const url=new URL(location.href);
   url.searchParams.set("course",courseId);
   url.hash=h;
   target=url.pathname+url.search+url.hash;
  }catch{}
 }
 if(replace)history.replaceState(null,"",target);else history.pushState(null,"",target);
}
function applyLayoutPrefs(){
 const root=document.documentElement;
 if(root?.style){
  root.style.setProperty("--note-font-size",S.noteFontSize+"px");
  if(S.panelWidth)root.style.setProperty("--companion-width",S.panelWidth+"px");
  else root.style.removeProperty("--companion-width");
 }
 const zv=$("#zoom-reset");
 if(zv){
  const pct=Math.round(S.zoom*100);
  zv.textContent=pct+"%";
  zv.classList?.toggle("hidden",pct===100);
 }
}
function setZoom(next){
 const v=clamp(Math.round(next*100)/100,0.6,2.4);
 if(v===S.zoom)return;
 S.zoom=v;applyLayoutPrefs();save();if(S.deck&&typeof window!=="undefined")draw();
}
function adjustFontSize(delta){
 const v=clamp(Math.round((S.noteFontSize+delta)*2)/2,12.5,18.5);
 if(v===S.noteFontSize)return;
 S.noteFontSize=v;applyLayoutPrefs();save();
}
function setLibTab(tab,persist=true){
 S.libTab=tab==="pages"?"pages":"decks";
 $("#decks-pane")?.classList.toggle("hidden",S.libTab!=="decks");
 $("#pages-pane")?.classList.toggle("hidden",S.libTab!=="pages");
 document.querySelectorAll?.(".lib-tab")?.forEach(b=>{
  const active=b.dataset.libTab===S.libTab;
  b.classList.toggle("active",active);
  b.setAttribute?.("aria-selected",String(active));
 });
 if(S.libTab==="pages")indexUpdate(true);
 if(persist)save();
}
function courseInit(){
 $("#course-select").value=courseId;
 $("#brand-code").textContent="SUSTech · "+course.code;
 $("#brand-name").textContent=course.name;
 if($("#course-footer"))$("#course-footer").textContent=course.footer;
 $("#search-box").placeholder=course.search;
 $("#exam-query").placeholder=course.examSearch;
 $("#search-footer").textContent="搜索 "+S.data.decks.length+" 份课件原文及讲解 · Enter 跳转 · ←/→ 翻页 · P/N 考点 · Ctrl+滚轮缩放";
 document.querySelector('meta[name="description"]')?.setAttribute("content",course.code+" "+course.name+"：原始课件与课堂讲解逐页对照，考核重点注明来源。");
 const labels={exam:"Final Exam",projects:"Projects",presentation:"Presentation",quiz:"Quiz",attendance:"Attendance",...(S.data.assessmentLabels||{})};
 const assessment=S.data.assessment||{},values=Object.entries(labels).filter(([id])=>typeof assessment[id]==="number"&&Number.isFinite(assessment[id]));
 const grid=$("#assessment-grid");grid.classList.toggle("hidden",!values.length);
 grid.innerHTML=values.map(([id,label])=>'<div><b>'+esc(assessment[id])+'%</b><span>'+esc(label)+'</span></div>').join('');
 applyLayoutPrefs();
}
function switchCourse(id){
 if(!Object.hasOwn(courses,id)||id===courseId)return;
 if(S.deck)save();
 saveSiteState(id);
 const url=new URL(location.href);
 if(id!=="bmeb316")url.searchParams.set("course",id);else url.searchParams.delete("course");
 url.hash="";location.assign(url.href);
}
function makeDeckButton(d){
 const b=document.createElement("button");b.className="deck-button";b.dataset.deck=d.id;
 const reviewCount=(S.data?.slides?.[d.id]||[]).filter(p=>pageFinalReviewEntries(p).length>0).length;
 const reviewTag=reviewCount?'<span class="deck-review-tag" title="本讲有 '+reviewCount+' 页老师期末复习强调">复习'+reviewCount+'</span>':'';
 b.innerHTML='<span class="deck-color" style="background:'+esc(d.color)+'"></span><span class="deck-lines"><span class="deck-name">'+esc(d.group+" · "+d.label.replace(/ · .*/,""))+'</span><span class="deck-desc">'+esc(d.cn)+'</span></span>'+reviewTag+'<span class="deck-number">'+d.pages+'</span>';
 b.addEventListener("click",()=>{
  if(S.deck?.id===d.id)return;
  navigate(d.id,savedDeckPage(d.id));
 });
 return b;
}
function updateDeckButtonProgress(){
 document.querySelectorAll?.(".deck-button")?.forEach(b=>{
  const id=b.dataset?.deck;if(!id)return;
  const d=deck(id);if(!d)return;
  const p=S.deckPositions[id];
  const numEl=b.querySelector?.(".deck-number");
  if(numEl){
   if(typeof p==="number"&&p>=1&&p<=d.pages&&(p>1||S.deck?.id===id)){
    numEl.textContent=p+"/"+d.pages;
    b.title=d.group+" · 上次看到第 "+p+" / "+d.pages+" 页";
   }else{
    numEl.textContent=String(d.pages);
    b.title="";
   }
  }
 });
}
function navInit(){
 const nav=$("#deck-list");if(!nav)return;
 nav.innerHTML="";
 const groups=S.data.deckGroups;
 if(Array.isArray(groups)&&groups.length&&typeof document.createElement==="function"){
  const byId=new Map(S.data.decks.map(d=>[d.id,d]));
  groups.forEach((g,idx)=>{
   const groupKey=String(g.title||idx);
   const wrap=document.createElement("div");wrap.className="deck-group";wrap.dataset.groupIdx=String(idx);wrap.dataset.groupKey=groupKey;
   const head=document.createElement("button");head.type="button";head.className="deck-group-head";
   head.innerHTML='<span class="tree-caret" aria-hidden="true">▾</span><span class="deck-group-title">'+esc(g.title)+'</span>';
   const startCollapsed=S.collapsedDeckGroups.has(groupKey);
   if(startCollapsed)wrap.classList.add("collapsed");
   head.setAttribute("aria-expanded",String(!startCollapsed));
   head.addEventListener("click",()=>{
    const collapsed=wrap.classList.toggle("collapsed");
    head.setAttribute("aria-expanded",String(!collapsed));
    if(collapsed)S.collapsedDeckGroups.add(groupKey);else S.collapsedDeckGroups.delete(groupKey);
    save();
   });
   const items=document.createElement("div");items.className="deck-group-items";
   (g.decks||[]).forEach(id=>{const d=byId.get(id);if(d)items.appendChild(makeDeckButton(d))});
   wrap.appendChild(head);wrap.appendChild(items);nav.appendChild(wrap);
  });
 }else{
  S.data.decks.forEach(d=>nav.appendChild(makeDeckButton(d)));
 }
 if($("#deck-counter"))$("#deck-counter").textContent=String(S.data.decks.length);
 updateDeckButtonProgress();
}
function navUpdate(){
 document.querySelectorAll?.(".deck-button")?.forEach(e=>e.classList.toggle("active",e.dataset.deck===S.deck.id));
 document.querySelectorAll?.(".deck-group")?.forEach(g=>{
  const has=Boolean(g.querySelector?.('.deck-button.active'));
  g.classList.toggle("has-active",has);
  if(has&&g.classList.contains("collapsed")){
   g.classList.remove("collapsed");
   g.querySelector?.(".deck-group-head")?.setAttribute("aria-expanded","true");
   if(g.dataset?.groupKey)S.collapsedDeckGroups.delete(g.dataset.groupKey);
  }
 });
 updateDeckButtonProgress();
}
function pageExamEntries(p){
 const ids=p?.examIds||[],all=S.data?.examGuide?.entries||[];
 if(!ids.length||!all.length)return [];
 const rank={explicit:0,quiz:1,teacher:2,scope:3,arrangement:4,class:5};
 const byId=new Map(all.map(e=>[e.id,e]));
 return ids.map(id=>byId.get(id)).filter(e=>e&&e.category in rank).sort((a,b)=>rank[a.category]-rank[b.category]);
}
function pageFinalReviewEntries(p){
 return pageExamEntries(p).filter(e=>e.finalReview===true);
}
function pageFocusBadge(p){
 const entries=pageExamEntries(p);
 if(entries.some(e=>e.category==="explicit"))return "explicit";
 if(entries.some(e=>e.category==="quiz"))return "quiz";
 if(entries.some(e=>e.category==="teacher"))return "teacher";
 return "";
}
function updateIndexFilterUI(){
 document.querySelectorAll?.(".index-filter")?.forEach(b=>{
  const active=b.dataset.indexFilter===S.indexFilter;
  b.classList.toggle("active",active);
  b.setAttribute?.("aria-pressed",String(active));
 });
}
function collectOutlineKeys(deckId,nodes,prefix="",out=[]){
 (nodes||[]).forEach((n,i)=>{
  const k=deckId+":"+(prefix?prefix+".":"")+i;
  out.push({key:k,node:n});
  if(n.children?.length)collectOutlineKeys(deckId,n.children,prefix?prefix+"."+i:String(i),out);
 });
 return out;
}
function initDeckTreeState(deckId,pageNum){
 const outline=S.data?.outlines?.[deckId];
 if(!outline||S.initializedTrees.has(deckId))return;
 S.initializedTrees.add(deckId);
 collectOutlineKeys(deckId,outline).forEach(({key:k,node})=>{
  const contains=pageNum>=node.start&&pageNum<=node.end;
  if(!contains)S.collapsedNodes.add(k);
  else S.collapsedNodes.delete(k);
 });
}
function updateTreeToggleButton(){
 const btn=$("#tree-toggle-all");if(!btn||!S.deck)return;
 const outline=S.data?.outlines?.[S.deck.id];
 btn.classList?.toggle("hidden",!outline||S.indexFilter!=="all");
 if(!outline)return;
 const all=collectOutlineKeys(S.deck.id,outline);
 const anyExpanded=all.some(({key:k})=>!S.collapsedNodes.has(k));
 btn.textContent=anyExpanded?"⊟":"⊞";
 btn.title=anyExpanded?"收起全部，只看整讲大纲框架":"展开全部章节与页面";
 btn.setAttribute?.("aria-label",anyExpanded?"收起全部章节":"展开全部章节");
}
function toggleAllTreeNodes(){
 if(!S.deck)return;
 const outline=S.data?.outlines?.[S.deck.id];if(!outline)return;
 const all=collectOutlineKeys(S.deck.id,outline);
 const anyExpanded=all.some(({key:k})=>!S.collapsedNodes.has(k));
 all.forEach(({key:k})=>{if(anyExpanded)S.collapsedNodes.add(k);else S.collapsedNodes.delete(k)});
 save();
 pageIndex(false);
}
function makePageRow(p,badge,starred){
 const b=document.createElement("button");
 const hasAudio=pageHasAudio(S.deck,p);
 const reviewEntries=pageFinalReviewEntries(p);
 const reviewed=reviewEntries.length>0;
 b.className="page-index-entry"+(hasAudio?"":" slides-only")+(reviewed?" teacher-reviewed":"");
 b.dataset.page=String(p.page);
 let badges="";
 if(reviewed||badge||starred){
  const revTitle=reviewed?("期末复习强调："+reviewEntries.map(e=>e.title).join("；")):"";
  badges='<span class="idx-badges">'+(reviewed?'<span class="idx-review-tag" title="'+esc(revTitle)+'">复习</span>':'')+(badge?'<span class="idx-dot '+badge+'" title="'+(badge==="explicit"?"明确考点":badge==="quiz"?"Quiz 复盘":"老师强调")+'"></span>':'')+(starred?'<span class="idx-star" title="已收藏">★</span>':'')+'</span>';
 }
 b.innerHTML='<span class="idx-num">'+String(p.page).padStart(2,"0")+'</span><span class="idx-title">'+esc(p.title)+'</span>'+badges;
 b.title="P"+p.page+" · "+p.title+(reviewed?" 【老师期末复习强调】":"")+(hasAudio?"":(p.note?.slideOnly?"（无老师讲解 · 仅据课件整理）":"（仅课件）"));
 b.addEventListener("click",()=>navigate(S.deck.id,p.page));
 return b;
}
function rangeRollup(slides,start,end){
 let best="",hasStar=false,reviewCount=0;
 const rank={explicit:0,quiz:1,teacher:2};
 for(let pg=start;pg<=end;pg++){
  const p=slides[pg-1];if(!p)continue;
  const b=pageFocusBadge(p);
  if(b&&(!best||rank[b]<rank[best]))best=b;
  if(S.star.has(key(S.deck.id,pg)))hasStar=true;
  if(pageFinalReviewEntries(p).length>0)reviewCount++;
 }
 return {badge:best,hasStar,reviewCount};
}
function buildOutlineNode(node,depth,nodeKey,slides,matchedSet,filtering){
 let matchCount=0;
 for(let pg=node.start;pg<=node.end;pg++)if(matchedSet.has(pg))matchCount++;
 if(!matchCount)return null;
 const wrap=document.createElement("div");
 const collapsed=!filtering&&S.collapsedNodes.has(nodeKey);
 const {badge,hasStar,reviewCount}=rangeRollup(slides,node.start,node.end);
 wrap.className="tree-node depth-"+depth+(collapsed?" collapsed":"")+(reviewCount>0?" has-review":"");
 wrap.dataset.nodeKey=nodeKey;
 wrap.dataset.start=String(node.start);
 wrap.dataset.end=String(node.end);
 const rangeLabel=node.start===node.end?String(node.start):node.start+"–"+node.end;
 const reviewPill=reviewCount>0?'<span class="tree-review-tag" title="本章有 '+reviewCount+' 页老师期末复习强调">复习'+reviewCount+'</span>':"";
 const rollup=(badge||hasStar)?'<span class="tree-rollup">'+(badge?'<span class="idx-dot '+badge+'"></span>':'')+(hasStar?'<span class="idx-star">★</span>':'')+'</span>':"";
 const row=document.createElement("button");
 row.type="button";row.className="tree-row depth-"+depth;
 row.setAttribute("aria-expanded",String(!collapsed));
 row.title=node.title+"（P"+rangeLabel+"）"+(reviewCount>0?" · 期末复习强调 "+reviewCount+" 页":"");
 row.innerHTML='<span class="tree-caret" aria-hidden="true">▾</span><span class="tree-label">'+esc(node.title)+'</span><span class="tree-meta">'+reviewPill+rollup+'<span class="tree-range">'+rangeLabel+'</span></span>';
 row.addEventListener("click",()=>{
  const isNowCollapsed=wrap.classList.toggle("collapsed");
  row.setAttribute("aria-expanded",String(!isNowCollapsed));
  if(!filtering){
   if(isNowCollapsed)S.collapsedNodes.add(nodeKey);else S.collapsedNodes.delete(nodeKey);
   updateTreeToggleButton();
   save();
  }
 });
 const box=document.createElement("div");box.className="tree-children";
 if(node.children?.length){
  node.children.forEach((child,idx)=>{
   const childEl=buildOutlineNode(child,depth+1,nodeKey+"."+idx,slides,matchedSet,filtering);
   if(childEl)box.appendChild(childEl);
  });
 }else{
  for(let pg=node.start;pg<=node.end;pg++){
   if(!matchedSet.has(pg))continue;
   const p=slides[pg-1];if(!p)continue;
   box.appendChild(makePageRow(p,pageFocusBadge(p),S.star.has(key(S.deck.id,pg))));
  }
 }
 wrap.appendChild(row);wrap.appendChild(box);
 return wrap;
}
function pageIndex(autoReveal=true){
 const el=$("#page-index");if(!el||typeof document.createElement!=="function")return;
 el.innerHTML="";
 const slides=S.data.slides[S.deck.id]||[];
 const matchedSet=new Set();
 slides.forEach(p=>{
  const badge=pageFocusBadge(p),starred=S.star.has(key(S.deck.id,p.page));
  if(S.indexFilter==="focus"&&!badge)return;
  if(S.indexFilter==="star"&&!starred)return;
  matchedSet.add(p.page);
 });
 const outline=S.data?.outlines?.[S.deck.id];
 const filtering=S.indexFilter!=="all";
 if(matchedSet.size){
  if(Array.isArray(outline)&&outline.length){
   initDeckTreeState(S.deck.id,S.page);
   outline.forEach((sec,idx)=>{
    const nodeEl=buildOutlineNode(sec,0,S.deck.id+":"+idx,slides,matchedSet,filtering);
    if(nodeEl)el.appendChild(nodeEl);
   });
  }else{
   slides.forEach(p=>{
    if(!matchedSet.has(p.page))return;
    el.appendChild(makePageRow(p,pageFocusBadge(p),S.star.has(key(S.deck.id,p.page))));
   });
  }
 }else{
  const empty=document.createElement("div");empty.className="page-index-empty";
  empty.textContent=S.indexFilter==="star"?"本讲还没有收藏页面。\n按 S 或点右上角 ☆ 收藏。":"本讲没有标记的考点或老师强调页。";
  el.appendChild(empty);
 }
 updateIndexFilterUI();
 updateTreeToggleButton();
 indexUpdate(autoReveal,autoReveal);
}
function indexUpdate(scroll=false,autoReveal=true){
 const el=$("#page-index");if(!el||!el.querySelectorAll)return;
 el.querySelectorAll(".tree-node").forEach(node=>{
  const start=Number(node.dataset.start),end=Number(node.dataset.end);
  const contains=S.page>=start&&S.page<=end;
  node.classList.toggle("has-active",contains);
  if(autoReveal&&contains&&node.classList.contains("collapsed")){
   node.classList.remove("collapsed");
   node.querySelector?.(":scope > .tree-row")?.setAttribute("aria-expanded","true");
   if(node.dataset.nodeKey)S.collapsedNodes.delete(node.dataset.nodeKey);
  }
 });
 el.querySelectorAll(".page-index-entry").forEach(b=>{
  if(b.dataset?.page)b.classList.toggle("active",Number(b.dataset.page)===S.page);
 });
 updateTreeToggleButton();
 if(scroll)el.querySelector?.(".page-index-entry.active")?.scrollIntoView?.({block:"nearest",behavior:"instant"});
}
function nextDeckAfter(id){
 const decks=S.data?.decks||[],idx=decks.findIndex(x=>x.id===id);
 return idx>=0&&idx<decks.length-1?decks[idx+1]:null;
}
function headUpdate(){
 const d=S.deck,p=slide();
 $("#crumb-lecture").textContent=d.group;
 $("#slide-title").textContent=p.title||"原始幻灯片";
 const sum=$("#slide-summary");
 if(sum){
  sum.textContent=p.coverageLabel||"";
  sum.classList?.toggle("hidden",!p.coverageLabel);
 }
 if($("#lecture-progress-bar"))$("#lecture-progress-bar").style.width=(100*S.page/d.pages).toFixed(2)+"%";
 $("#page-input").value=S.page;$("#page-input").max=d.pages;
 $("#page-total").textContent="/ "+d.pages;$("#prev-slide").disabled=S.page<=1;$("#next-slide").disabled=S.page>=d.pages;
 $("#pdf-link")&&($("#pdf-link").href=d.path);
 const star=S.star.has(key(d.id,S.page));$("#star-btn").textContent=star?"★":"☆";$("#star-btn").classList.toggle("starred",star);
 const hasNote=pageHasNote(d,p);
 $("#toggle-panel").style.display=hasNote?"":"none";$("#toggle-panel").textContent=S.panel?"隐藏讲解":"显示讲解";
 const loc=$("#companion-loc");
 if(loc)loc.textContent=d.group+" · 第 "+S.page+" 页";
 const ndBtn=$("#next-deck-btn");
 if(ndBtn){
  const nd=S.page>=d.pages?nextDeckAfter(d.id):null;
  ndBtn.classList.toggle("hidden",!nd);
  if(nd){ndBtn.textContent="下一讲 · "+nd.group+" →";ndBtn.title="进入 "+nd.group+" · "+nd.cn}
 }
 updateScrubber();
 updateFocusButton();
 document.title=p.title+" · "+d.group+" | "+course.code;
}
function updateScrubber(previewPage){
 const r=$("#page-scrubber");if(!r||!S.deck)return;
 const total=S.deck.pages,v=previewPage||S.page;
 r.max=String(total);
 if(!previewPage)r.value=String(S.page);
 const pct=total>1?((v-1)/(total-1))*100:0;
 r.style?.setProperty?.("--pct",pct.toFixed(2)+"%");
}
function renderScrubTicks(){
 const el=$("#scrub-ticks");if(!el||!S.deck)return;
 const total=S.deck.pages,slides=S.data.slides[S.deck.id]||[];
 el.innerHTML=slides.map(p=>{
  const b=pageFocusBadge(p);if(!b)return "";
  const pct=total>1?((p.page-1)/(total-1))*100:0;
  return '<i class="scrub-tick '+b+'" style="left:'+pct.toFixed(2)+'%"></i>';
 }).join("");
}
function showScrubBubble(v){
 const bub=$("#scrub-bubble");if(!bub||!S.deck)return;
 const p=S.data.slides[S.deck.id][v-1];if(!p)return;
 const total=S.deck.pages,pct=total>1?((v-1)/(total-1))*100:0;
 bub.textContent="P"+v+" · "+p.title;
 bub.style.left=pct+"%";
 bub.classList.remove("hidden");
}
function sourceMarkup(ids,external=[]){
 const records=S.data.recordings||{},sources=S.data.sources||{};
 const rows=(ids||[]).map(id=>{
  const x=sources[id];if(!x)return "";
  const r=records[x.recording]||{};
  return '<div class="source-line"><strong>'+esc(r.title||x.recording)+' · '+esc(x.start)+(x.end?'–'+esc(x.end):'')+'</strong><span class="source-filename">'+esc(r.file||'')+'</span><p>'+esc(x.excerpt)+'</p></div>';
 }).join('');
 const links=external.filter(x=>/^https:\/\//.test(x.url)).map(x=>'<p><a href="'+esc(x.url)+'" target="_blank" rel="noopener noreferrer">'+esc(x.label)+' ↗</a></p>').join('');
 if(!rows&&!links)return '';
 return '<details class="inline-sources"><summary>录音原文与时间'+(ids?.length?' · '+ids.length+'段':'')+'</summary><div class="source-caption">对应课堂录音转写片段，时间戳用于回查录音。</div>'+rows+links+'</details>';
}
function noteParagraphsMarkup(note){
 const chosen=note.keySentence;
 return note.paragraphs.map((text,index)=>{
  const start=chosen?.paragraph===index&&chosen.text?text.indexOf(chosen.text):-1;
  const content=start<0?esc(text):esc(text.slice(0,start))+'<mark class="key-sentence" title="本页关键句">'+esc(chosen.text)+'</mark>'+esc(text.slice(start+chosen.text.length));
  return '<p>'+content+'</p>';
 }).join('');
}
function renderPageExamStrip(p,companionVisible){
 const noteStrip=$("#page-exam-strip"),slideStrip=$("#slide-exam-strip");
 if(!noteStrip&&!slideStrip)return;
 const tagNames={explicit:"明确考点",quiz:"Quiz复盘",teacher:"老师强调",scope:"范围说明",arrangement:"课程安排",class:"课堂整理"};
 const entries=pageExamEntries(p).filter(e=>["explicit","quiz","teacher"].includes(e.category)).slice(0,3);
 const markup=entries.map(e=>{
  const tip=(e.teacherEvidence?.[0]?.quote?("原话：「"+e.teacherEvidence[0].quote+"」\n"):"")+e.body;
  return '<button type="button" class="exam-pill pill-'+esc(e.category)+'" data-exam-id="'+esc(e.id)+'" title="'+esc(tip)+'"><span class="exam-pill-tag">'+esc(tagNames[e.category]||"重点")+'</span><span class="exam-pill-title">'+esc(e.title)+'</span></button>';
 }).join("");
 const wire=el=>{
  el?.querySelectorAll?.(".exam-pill")?.forEach(btn=>{
   btn.addEventListener?.("click",()=>openExamEntry(btn.dataset.examId));
  });
 };
 if(noteStrip){
  const show=Boolean(companionVisible&&markup);
  noteStrip.classList.toggle("hidden",!show);
  noteStrip.innerHTML=show?markup:"";
  if(show)wire(noteStrip);
 }
 if(slideStrip){
  const show=Boolean(!companionVisible&&markup);
  slideStrip.classList.toggle("hidden",!show);
  slideStrip.innerHTML=show?markup:"";
  if(show)wire(slideStrip);
 }
}
function notes(){
 const grid=$("#study-grid"),panel=$("#companion-panel"),d=S.deck,p=slide();
 const showCompanion=pageHasNote(d,p)&&S.panel;
 renderPageExamStrip(p,showCompanion);
 if(!showCompanion){panel.classList.add("hidden");grid.classList.add("no-companion");$("#guide-container").innerHTML="";S.annotations?.afterNotes();return}
 panel.classList.remove("hidden");grid.classList.remove("no-companion");
 const n=p.note;
 const isSlideOnly=!pageHasAudio(d,p)&&Boolean(n?.slideOnly);
 let html='<article class="page-explanation"><h2>'+esc(p.title)+'</h2>';
 if(isSlideOnly){
  const extra=p.coverageLabel&&!/^(对应录音待补|对应录音未覆盖|后续预习\s*·\s*仅课件)/.test(p.coverageLabel)?' · '+p.coverageLabel:'';
  html+='<div class="explanation-scope slide-only-scope"><span class="scope-tag">仅据课件</span><span>无本页老师讲解，按课件内容补充'+esc(extra)+'</span></div>';
 }else{
  const scope=noteSourceScope(d,p);
  if(scope&&scope!=="本讲录音")html+='<div class="explanation-scope">'+esc(scope)+'</div>';
 }
 if(n){html+=noteParagraphsMarkup(n);if(!isSlideOnly)html+=sourceMarkup(n.sourceIds,n.externalSources||[])}
 else html+='<p>本页暂无对应讲解，请直接查看左侧原课件。</p>';
 html+='</article>';
 $("#guide-container").innerHTML=html;
 const cs=$(".companion-scroll");
 if(cs){
  const curKey=key(d.id,S.page);
  if(S.pendingCompanionRestore&&S.pendingCompanionRestore.key===curKey){
   cs.scrollTop=S.pendingCompanionRestore.top;
   S.pendingCompanionRestore=null;
  }else{
   cs.scrollTop=0;
  }
 }
 S.annotations?.afterNotes();
}

async function loadPDF(d){
 if(S.cache.has(d.id))return S.cache.get(d.id);
 if(S.pending.has(d.id))return S.pending.get(d.id);
 if(!window.pdfjsLib)throw Error("PDF.js 脚本未载入");
 const pending=pdfjsLib.getDocument({url:d.path,cMapPacked:true}).promise;
 S.pending.set(d.id,pending);
 try{const pdf=await pending;S.cache.set(d.id,pdf);return pdf}finally{S.pending.delete(d.id)}
}
function preloadAdjacent(pdf,pageNum,totalPages){
 for(const next of [pageNum+1,pageNum-1]){
  if(next<1||next>totalPages)continue;
  pdf.getPage(next).catch(()=>{});
 }
}
/* Live scrubbing: never cancel an in-flight frame; always render the latest wanted page next. */
const scrubState={busy:false,want:0,done:0};
function scrubTo(v){
 v=clamp(v,1,S.deck.pages);
 if(v===S.page&&scrubState.done===v)return;
 S.page=v;
 S.annotations?.setPage({course:courseId,deck:S.deck.id,page:v});
 indexUpdate(true);headUpdate();notes();
 scrubState.want=v;scrubRender();
}
async function scrubRender(){
 if(scrubState.busy)return;
 scrubState.busy=true;
 try{
  while(S.scrubbing&&scrubState.want&&scrubState.want!==scrubState.done){
   const v=scrubState.want;
   const pdf=await loadPDF(S.deck);
   const page=await pdf.getPage(v);
   if(!S.scrubbing)break;
   const stage=$("#slide-stage"),canvas=$("#pdf-canvas"),cs=getComputedStyle(stage);
   const w=Math.max(160,stage.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight)-2);
   const h=Math.max(160,stage.clientHeight-parseFloat(cs.paddingTop)-parseFloat(cs.paddingBottom)-2);
   const base=page.getViewport({scale:1});
   const factor=(S.fit==="width"?w/base.width:Math.min(w/base.width,h/base.height))*S.zoom;
   const viewport=page.getViewport({scale:factor});
   const off=document.createElement("canvas");
   off.width=Math.round(viewport.width);off.height=Math.round(viewport.height);
   await page.render({canvasContext:off.getContext("2d",{alpha:false}),viewport,background:"#ffffff"}).promise;
   if(!S.scrubbing)break;
   canvas.width=off.width;canvas.height=off.height;
   canvas.style.width=viewport.width+"px";canvas.style.height=viewport.height+"px";
   canvas.getContext("2d",{alpha:false}).drawImage(off,0,0);
   const pe=$("#pdf-page");pe.style.width=viewport.width+"px";pe.style.height=viewport.height+"px";
   scrubState.done=v;
  }
 }catch(e){console.warn("scrub render",e)}
 finally{scrubState.busy=false}
}
async function draw(){
 const generation=++S.seq,canvas=$("#pdf-canvas"),stage=$("#slide-stage"),loading=$("#pdf-loading"),error=$("#pdf-error");
 if(typeof clearTimeout==="function")clearTimeout(S.loadingTimer);
 error.classList.add("hidden");
 const sameDeck=S.lastRenderedDeck===S.deck.id&&canvas.width>0;
 if(!sameDeck)loading.classList.remove("hidden");
 else S.loadingTimer=setTimeout(()=>{if(S.seq===generation)loading.classList.remove("hidden")},180);
 if(S.task){try{S.task.cancel()}catch{}S.task=null}
 S.textLayer?.clear($("#pdf-text-layer"));S.annotations?.beforeSlideRender();
 try{
  const pdf=await loadPDF(S.deck);if(S.seq!==generation)return;
  const page=await pdf.getPage(S.page);if(S.seq!==generation)return;
  const base=page.getViewport({scale:1});
  const padding=getComputedStyle(stage);
  const w=Math.max(160,stage.clientWidth-parseFloat(padding.paddingLeft)-parseFloat(padding.paddingRight)-2);
  const h=Math.max(160,stage.clientHeight-parseFloat(padding.paddingTop)-parseFloat(padding.paddingBottom)-2);
  const baseFactor=S.fit==="width"?w/base.width:Math.min(w/base.width,h/base.height);
  const factor=baseFactor*S.zoom;
  const viewport=page.getViewport({scale:factor}),pixelRatio=Math.min(window.devicePixelRatio||1,2);
  const pxW=Math.round(viewport.width*pixelRatio),pxH=Math.round(viewport.height*pixelRatio);
  const offscreen=document.createElement("canvas");
  offscreen.width=pxW;offscreen.height=pxH;
  const offCtx=offscreen.getContext("2d",{alpha:false});
  S.task=page.render({canvasContext:offCtx,viewport,transform:[pixelRatio,0,0,pixelRatio,0,0],background:"#ffffff"});
  await S.task.promise;if(S.seq!==generation)return;
  canvas.width=pxW;canvas.height=pxH;
  canvas.style.width=viewport.width+"px";canvas.style.height=viewport.height+"px";
  canvas.getContext("2d",{alpha:false}).drawImage(offscreen,0,0);
  const pageElement=$("#pdf-page");pageElement.style.width=viewport.width+"px";pageElement.style.height=viewport.height+"px";
  pageElement.style.setProperty("--pdf-page-width",viewport.width+"px");
  canvas.setAttribute("aria-label",S.deck.group+" 第 "+S.page+" 页幻灯片");
  S.lastRenderedDeck=S.deck.id;
  clearTimeout(S.loadingTimer);
  loading.classList.add("hidden");
  let textState="empty";
  if(S.textLayer){
   try{const result=await S.textLayer.render(page,viewport,$("#pdf-text-layer"));textState=result.status}
   catch(textError){console.error("PDF text layer failed",textError);textState="error";S.annotations?.notify("本页文字选择暂不可用；PPT 仍可右键插入文字。",true)}
  }
  if(S.seq!==generation)return;
  if(S.pendingStageRestore&&S.pendingStageRestore.key===key(S.deck.id,S.page)){
   stage.scrollTop=S.pendingStageRestore.top;
   stage.scrollLeft=S.pendingStageRestore.left;
   S.pendingStageRestore=null;
  }
  S.annotations?.afterSlideRender(textState);
  preloadAdjacent(pdf,S.page,S.deck.pages);
 }catch(ex){
  if(S.seq!==generation||ex?.name==="RenderingCancelledException")return;
  clearTimeout(S.loadingTimer);
  console.error("PDF.js failed",ex);
  loading.classList.add("hidden");error.classList.remove("hidden");
  error.textContent="幻灯片加载失败："+String(ex?.message||ex)+"。可点击「PDF ↗」查看原文件。";
 }
}
function updateLibraryToggle(){
 const collapsed=S.libraryCollapsed;
 const mobile=window.matchMedia("(max-width: 750px)").matches;
 const expanded=mobile?$("#library").classList.contains("open"):!collapsed;
 $("#app").classList.toggle("library-collapsed",collapsed);
 $("#menu-trigger").setAttribute("aria-expanded",String(expanded));
 $("#menu-trigger").setAttribute("aria-label",mobile?(expanded?"收起课程目录":"打开课程目录"):(collapsed?"展开左侧目录":"收起左侧目录"));
 $("#menu-trigger").title=mobile?"打开/收起课程目录":(collapsed?"展开左侧目录（]）":"收起左侧目录（]）");
}
function toggleLibrary(){
 if(window.matchMedia("(max-width: 750px)").matches){
  if($("#library").classList.contains("open"))closeLibrary();else openLibrary();
  return;
 }
 S.libraryCollapsed=!S.libraryCollapsed;
 updateLibraryToggle();
 save();
 requestAnimationFrame(()=>setTimeout(()=>{if(S.deck)draw()},60));
}
function updateTheme(){
 const dark=S.theme==="dark";
 document.documentElement.setAttribute("data-theme",S.theme);
 $("#theme-toggle").textContent=dark?"☀":"☾";
 $("#theme-toggle").setAttribute("aria-label",dark?"切换亮色模式":"切换暗色模式");
 $("#theme-toggle").setAttribute("aria-pressed",String(dark));
 $("#theme-toggle").title=dark?"切换亮色模式":"切换暗色模式";
 const meta=document.querySelector('meta[name="theme-color"]');
 if(meta)meta.setAttribute("content",dark?"#000000":"#f6f8fc");
}
function toggleTheme(){
 S.theme=S.theme==="dark"?"light":"dark";
 updateTheme();
 save();
}
function closeLibrary(){$("#library").classList.remove("open");$("#scrim").classList.add("hidden");updateLibraryToggle()}
function openLibrary(){$("#library").classList.add("open");$("#scrim").classList.remove("hidden");updateLibraryToggle()}
function navigate(id,p,write=true){
 const d=deck(id);if(!d)return;
 const prevKey=S.deck?key(S.deck.id,S.page):null;
 const changed=S.deck?.id!==d.id;S.deck=d;S.page=clamp(Math.round(Number(p)||1),1,d.pages);
 const curKey=key(d.id,S.page);
 if(changed&&!S.restoringInitial)S.zoom=1;
 if(prevKey&&prevKey!==curKey&&!S.restoringInitial){
  S.companionScroll=null;
  S.stageScroll=null;
  S.pendingCompanionRestore=null;
  S.pendingStageRestore=null;
 }
 S.deckPositions[d.id]=S.page;
 S.annotations?.setPage({course:courseId,deck:d.id,page:S.page});
 if(changed){navUpdate();pageIndex();applyLayoutPrefs();renderScrubTicks()}
 else updateDeckButtonProgress();
 indexUpdate(true);headUpdate();notes();draw();
 if(write)routeWrite(id,S.page);
 save();if(typeof window!=="undefined"&&window.innerWidth<750)closeLibrary();
}
function turn(delta){if(S.deck&&S.page+delta>=1&&S.page+delta<=S.deck.pages)navigate(S.deck.id,S.page+delta)}
function shortDeck(d){return d.startsWith('lab')?'Lab '+d.slice(3):d.replace('lec','L').replace('p','·')}
function nextFocus(){
 return FocusNavigation.next(S.data.decks,S.data.examGuide.entries,S.deck.id,S.page,S.focusIncludeClass);
}
function prevFocus(){
 return FocusNavigation.prev?FocusNavigation.prev(S.data.decks,S.data.examGuide.entries,S.deck.id,S.page,S.focusIncludeClass):null;
}
function focusType(p){return p.categories.includes('explicit')?'明确考核':p.categories.includes('quiz')?'Quiz复盘':p.categories.includes('teacher')?'老师强调 / 课堂提问':'一般整理 / 课件练习'}
function updateFocusButton(){
 const n=nextFocus(),b=$("#next-focus");b.disabled=!n;
 b.textContent=n?'下个考点 · '+(n.deck===S.deck.id?'':shortDeck(n.deck)+' ')+'P'+n.page+' →':'无后续考点';
 b.title=n?focusType(n)+'：'+n.titles.join('；')+'（N）':'当前范围没有更后面的考点。';
 const pb=$("#prev-focus");
 if(pb){
  const prev=prevFocus();pb.disabled=!prev;
  pb.textContent=prev?'← '+(prev.deck===S.deck.id?'':shortDeck(prev.deck)+' ')+'P'+prev.page:'← 无上个';
  pb.title=prev?focusType(prev)+'：'+prev.titles.join('；')+'（P）':'前面没有更早的考点。';
 }
}
function jumpExam(){const n=nextFocus();if(n)navigate(n.deck,n.page);else updateFocusButton()}
function jumpPrevExam(){const p=prevFocus();if(p)navigate(p.deck,p.page);else updateFocusButton()}
function updateFocusPosition(){
 $("#focus-include-class").checked=S.focusIncludeClass;
 const n=nextFocus();
 $("#focus-position").textContent='当前位置：'+shortDeck(S.deck.id)+' P'+S.page+'。'+(n?'下一个：'+shortDeck(n.deck)+' P'+n.page+' · '+focusType(n)+'。':'当前范围内无更后面的考点，不会绕回开头。')+' 同一主题在同一份课件只导航一个代表页。';
}
function setFocusScope(includeClass){S.focusIncludeClass=Boolean(includeClass);save();updateFocusButton();updateFocusPosition()}
function teacherEvidenceMarkup(e){
 if(!['teacher','explicit'].includes(e.category))return '';
 const labels={emphasis:'老师强调',question:'课堂提问'};
 const evidence=(e.teacherEvidence||[]).find(x=>labels[x.kind]&&typeof x.quote==='string'&&x.quote.trim()&&S.data.sources?.[x.sourceId]);
 if(!evidence)return '';
 const source=S.data.sources[evidence.sourceId];
 const time=(source.start||'')+(source.end?'–'+source.end:'');
 const recording=S.data.recordings?.[source.recording];
 const location=(recording?.title||source.recording||'')+(time?' · '+time:'');
 return '<blockquote class="teacher-evidence"><div class="teacher-evidence-heading"><span>'+labels[evidence.kind]+'</span><span>'+esc(location)+'</span></div><p>'+esc(evidence.quote)+'</p></blockquote>';
}
function renderExamHub(resetScroll=false){
 const guide=S.data.examGuide,cats=guide.categories,all=guide.entries;
 const term=$("#exam-query").value.trim().toLowerCase();
 const filtered=all.filter(e=>(S.examCategory==='all'||e.category===S.examCategory)&&(!term||(e.title+' '+e.body+' '+(e.status||'')+' '+(e.teacherEvidence||[]).map(x=>x.quote||'').join(' ')).toLowerCase().includes(term)));
 $("#exam-subtitle").textContent=guide.summary||'';
 $("#exam-subtitle").classList.toggle('hidden',!guide.summary);
 const filterScroll=$("#exam-filters").scrollLeft;
 const visibleCats=cats.filter(c=>c.id!=='quiz'||S.examCategory===c.id||all.some(e=>e.category===c.id));
 $("#exam-filters").innerHTML=[{id:'all',label:'全部'},...visibleCats].map(c=>'<button data-category="'+esc(c.id)+'" class="exam-filter '+(S.examCategory===c.id?'selected':'')+'" aria-pressed="'+(S.examCategory===c.id)+'">'+esc(c.label)+' <span>'+all.filter(e=>c.id==='all'||e.category===c.id).length+'</span></button>').join('');
 $("#exam-filters").scrollLeft=filterScroll;
 $("#exam-filters").querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{S.examCategory=b.dataset.category;S.examHighlightId=null;save();renderExamHub(true);$("#exam-filters .selected")?.focus({preventScroll:true})}));
 updateFocusPosition();
 const label=id=>cats.find(x=>x.id===id)?.label||id;
 $("#exam-list").innerHTML=filtered.length?filtered.map(e=>'<article class="exam-item'+(S.examHighlightId===e.id?' flash-target':'')+'" data-entry-id="'+esc(e.id)+'"><div class="exam-item-heading"><span class="exam-category category-'+esc(e.category)+'">'+esc(label(e.category))+'</span><h3>'+esc(e.title)+'</h3></div>'+(e.status?'<span class="exam-status">'+esc(e.status)+'</span>':'')+teacherEvidenceMarkup(e)+'<p>'+esc(e.body)+'</p><div class="exam-anchors">'+(e.anchors||[]).map(a=>'<button class="exam-anchor" data-deck="'+esc(a.deck)+'" data-page="'+a.page+'">'+shortDeck(a.deck)+' · P'+a.page+' ↗</button>').join('')+'</div>'+sourceMarkup([...new Set([...(e.sourceIds||[]),...(e.teacherEvidence||[]).map(x=>x.sourceId)])])+'</article>').join(''):'<p class="exam-empty">当前分类没有匹配项。试试“全部”或其他关键词。</p>';
 $("#exam-list").querySelectorAll('.exam-anchor').forEach(b=>b.addEventListener('click',()=>{closeModal('#exam-modal');navigate(b.dataset.deck,Number(b.dataset.page))}));
 $("#exam-source-policy").textContent=guide.note||'';
 if(resetScroll)$("#exam-content").scrollTop=0;
}
function openExamHub(){S.examHighlightId=null;renderExamHub();openModal('#exam-modal');$("#exam-query").focus()}
function openExamEntry(entryId){
 S.examCategory='all';S.examHighlightId=entryId;
 const q=$("#exam-query");if(q)q.value='';
 renderExamHub(true);openModal('#exam-modal');
 const target=$("#exam-list")?.querySelector?.('[data-entry-id="'+entryId.replace(/"/g,'\\"')+'"]');
 target?.scrollIntoView?.({block:"center",behavior:"smooth"});
}
function copyNote(){
 const p=slide(),n=p?.note;if(!n)return;
 const sourceLines=(n.sourceIds||[]).map(id=>{const s=S.data.sources[id],r=S.data.recordings[s.recording];return r.title+' '+s.start});
 const text=[S.deck.group+' '+S.deck.label+' · P'+S.page,p.title,...n.paragraphs,sourceLines.length?'课堂出处：'+sourceLines.join('；'):'来源：本页原始课件'].join('\n\n');
 navigator.clipboard.writeText(text).then(()=>{$('#copy-note').textContent='已复制 ✓';setTimeout(()=>$('#copy-note').textContent='复制',1400)}).catch(()=>alert('浏览器未获得剪贴板权限，请手动复制。'));
}
function modalFocusables(modal){
 return [...modal.querySelectorAll('a[href],button,input,select,textarea,summary,[tabindex]')].filter(el=>el.tabIndex>=0&&!el.disabled&&!el.closest('[inert]')&&el.getClientRects().length);
}
function openModal(selector){
 const modal=$(selector);if(!modal.classList.contains('hidden'))return;
 if(!S.modalBackground){
  S.modalReturnFocus=document.activeElement;
  S.modalBackground=new Map([...document.querySelectorAll('#app > :not(.modal-overlay)')].map(el=>[el,el.inert]));
  S.modalBackground.forEach((_,el)=>{el.inert=true});
 }
 document.querySelectorAll('.modal-overlay').forEach(el=>{if(el!==modal)el.classList.add('hidden')});
 closeLibrary();modal.classList.remove('hidden');
 (modalFocusables(modal)[0]||modal).focus({preventScroll:true});
}
function closeModal(selector){
 const modal=$(selector);if(modal.classList.contains('hidden'))return;
 modal.classList.add('hidden');
 S.modalBackground?.forEach((inert,el)=>{el.inert=inert});S.modalBackground=null;
 const target=S.modalReturnFocus;S.modalReturnFocus=null;
 if(target?.isConnected&&target.getClientRects().length)target.focus({preventScroll:true});
 else $("#menu-trigger").focus({preventScroll:true});
}
function trapModalTab(event,modal){
 const targets=modalFocusables(modal),first=targets[0],last=targets.at(-1),active=document.activeElement;
 if(!first){event.preventDefault();modal.focus();return}
 if(!targets.includes(active)||(event.shiftKey&&active===first)||(!event.shiftKey&&active===last)){
  event.preventDefault();(event.shiftKey?last:first).focus();
 }
}
function highlightSnippet(text,rawQuery){
 const clean=String(text||"").replace(/\s+/g," ").trim();
 if(!clean)return "";
 const q=rawQuery.trim().toLowerCase();
 if(!q||q==="@star")return esc(clean.slice(0,72))+(clean.length>72?"…":"");
 const idx=clean.toLowerCase().indexOf(q);
 if(idx<0)return esc(clean.slice(0,72))+(clean.length>72?"…":"");
 const start=Math.max(0,idx-22),end=Math.min(clean.length,idx+q.length+46);
 const before=(start>0?"…":"")+clean.slice(start,idx);
 const hit=clean.slice(idx,idx+q.length);
 const after=clean.slice(idx+q.length,end)+(end<clean.length?"…":"");
 return esc(before)+'<mark class="search-hit">'+esc(hit)+'</mark>'+esc(after);
}
function search(q){
 const str=q.trim().toLowerCase(),found=[];if(!str)return found;
 for(const d of S.data.decks){
  for(const p of S.data.slides[d.id]){
   const noteText=p.note?.paragraphs.join(" ")||"";
   if(str==="@star"){if(!S.star.has(key(d.id,p.page)))continue}
   else if(!(p.title+" "+noteText+" "+p.searchText).toLowerCase().includes(str))continue;
   const score=(p.title.toLowerCase().includes(str)?6:0)+(noteText.toLowerCase().includes(str)?3:0)+(p.examIds?.length?1:0);
   const sourceForSnippet=str==="@star"?(p.note?.keySentence?.text||noteText||p.searchText):(noteText.toLowerCase().includes(str)?noteText:p.searchText);
   found.push({deck:d,page:p,score,snippet:highlightSnippet(sourceForSnippet,q)});
  }
 }
 return found.sort((a,b)=>b.score-a.score).slice(0,45);
}
function refreshSearch(){
 const q=$("#search-box").value,area=$("#search-results");
 const starBtn=$("#search-star-btn");
 if(starBtn)starBtn.classList.toggle("active",q.trim().toLowerCase()==="@star");
 S.matches=search(q);S.sel=0;
 if(!q.trim()){area.innerHTML='<div class="search-empty">可搜全部课件原文和讲解。<br>点右上角 <b>★ 收藏</b> 可快速查看已收藏页面。</div>';return}
 if(!S.matches.length){area.innerHTML='<div class="search-empty">找不到 '+esc(q)+'，试试换个关键词或英文术语。</div>';return}
 area.innerHTML=S.matches.map((r,i)=>
  '<button class="search-result '+(i===0?"active":"")+'" data-i="'+i+'"><span class="result-page">P '+r.page.page+'</span><span><span class="result-title">'+esc(r.page.title)+'</span><span class="result-desc">'+esc(r.deck.group+" · "+r.deck.cn)+'</span>'+(r.snippet?'<span class="result-snippet">'+r.snippet+'</span>':'')+'</span></button>'
 ).join("");
 area.querySelectorAll(".search-result").forEach(b=>b.addEventListener("click",()=>goResult(Number(b.dataset.i))));
}
function goResult(i){
 const r=S.matches[i];if(!r)return;
 closeModal("#search-modal");navigate(r.deck.id,r.page.page);$("#search-box").blur();
}
function focusResult(){
 $("#search-results").querySelectorAll(".search-result").forEach((r,i)=>r.classList.toggle("active",i===S.sel));
 $("#search-results").querySelector(".active")?.scrollIntoView({block:"nearest"});
}
function togglePanel(){
 if(!pageHasNote(S.deck,slide()))return;
 S.panel=!S.panel;notes();headUpdate();save();setTimeout(draw,60);
}
function toggleStarCurrent(){
 if(!S.deck)return;
 const k=key(S.deck.id,S.page);if(S.star.has(k))S.star.delete(k);else S.star.add(k);
 headUpdate();pageIndex();save();
}
function keydown(e){
 if(e.defaultPrevented||S.annotations?.isEditing())return;
 if(e.ctrlKey||e.metaKey||e.altKey)return;
 const input=/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName||"")||document.activeElement?.isContentEditable;
 const searchOpen=!$("#search-modal").classList.contains("hidden");
 const examOpen=!$("#exam-modal").classList.contains("hidden");
 if(e.key==="Escape"){if(searchOpen||examOpen)e.preventDefault();closeModal("#search-modal");closeModal("#exam-modal");closeLibrary();return}
 if((searchOpen||examOpen)&&e.key==="Tab"){trapModalTab(e,$(searchOpen?'#search-modal':'#exam-modal'));return}
 if(searchOpen){
  if(e.key==="Enter"){e.preventDefault();goResult(S.sel)}
  if(e.key==="ArrowDown"){e.preventDefault();S.sel=clamp(S.sel+1,0,S.matches.length-1);focusResult()}
  if(e.key==="ArrowUp"){e.preventDefault();S.sel=clamp(S.sel-1,0,S.matches.length-1);focusResult()}
  return;
 }
 if(examOpen||input)return;
 const lower=e.key.toLowerCase();
 if(e.key==="/"){e.preventDefault();openModal("#search-modal");$("#search-box").focus();refreshSearch()}
 else if(e.key==="ArrowRight"||lower==="j"){e.preventDefault();turn(1)}
 else if(e.key==="ArrowLeft"||lower==="k"){e.preventDefault();turn(-1)}
 else if(e.key==="["){e.preventDefault();togglePanel()}
 else if(e.key==="]"){e.preventDefault();toggleLibrary()}
 else if(lower==="f"){e.preventDefault();S.fit=S.fit==="page"?"width":"page";save();draw()}
 else if(lower==="s"){e.preventDefault();toggleStarCurrent()}
 else if(lower==="e"){e.preventDefault();openExamHub()}
 else if(lower==="n"){e.preventDefault();jumpExam()}
 else if(lower==="p"){e.preventDefault();jumpPrevExam()}
 else if(lower==="g"){e.preventDefault();$("#page-input")?.focus?.();$("#page-input")?.select?.()}
 else if(e.key==="+"||e.key==="="){e.preventDefault();setZoom(S.zoom+0.2)}
 else if(e.key==="-"){e.preventDefault();setZoom(S.zoom-0.2)}
 else if(e.key==="0"){e.preventDefault();setZoom(1)}
}
function bindSplitResizer(){
 const handle=$("#split-resizer"),grid=$("#study-grid"),panel=$("#companion-panel");
 if(!handle||!grid||!panel||typeof handle.addEventListener!=="function")return;
 let dragging=false;
 handle.addEventListener("pointerdown",e=>{
  if(e.button!==0||!window.matchMedia("(min-width: 1101px)").matches)return;
  e.preventDefault();dragging=true;handle.classList.add("dragging");
  handle.setPointerCapture?.(e.pointerId);
 });
 handle.addEventListener("pointermove",e=>{
  if(!dragging)return;
  const rect=grid.getBoundingClientRect();
  const maxW=Math.min(640,Math.max(340,Math.floor(rect.width*0.52)));
  S.panelWidth=clamp(Math.round(rect.right-e.clientX),300,maxW);
  applyLayoutPrefs();
 });
 const finish=()=>{
  if(!dragging)return;
  dragging=false;handle.classList.remove("dragging");save();
  if(S.deck)requestAnimationFrame(()=>draw());
 };
 handle.addEventListener("pointerup",finish);
 handle.addEventListener("pointercancel",finish);
 handle.addEventListener("dblclick",()=>{S.panelWidth=null;applyLayoutPrefs();save();if(S.deck)requestAnimationFrame(()=>draw())});
}
function bind(){
 $("#course-select").addEventListener("change",e=>switchCourse(e.target.value));
 $("#prev-slide").addEventListener("click",()=>turn(-1));$("#next-slide").addEventListener("click",()=>turn(1));
 $("#next-focus").addEventListener("click",jumpExam);
 $("#prev-focus")?.addEventListener("click",jumpPrevExam);
 $("#next-deck-btn")?.addEventListener("click",()=>{const nd=nextDeckAfter(S.deck?.id);if(nd)navigate(nd.id,1)});
 $("#page-input").addEventListener("change",e=>navigate(S.deck.id,e.target.value));
 $("#page-input").addEventListener("keydown",e=>{if(e.key==="Enter"){e.currentTarget.blur();navigate(S.deck.id,e.currentTarget.value)}});
 $("#zoom-reset")?.addEventListener("click",()=>setZoom(1));
 const scrub=$("#page-scrubber");
 if(scrub){
  let t=null;
  const startScrub=()=>{
   if(S.scrubbing)return;
   S.scrubbing=true;
   S.seq++;if(S.task){try{S.task.cancel()}catch{}S.task=null}
   clearTimeout(S.loadingTimer);$("#pdf-loading")?.classList.add("hidden");
   S.textLayer?.clear($("#pdf-text-layer"));S.annotations?.beforeSlideRender();
  };
  scrub.addEventListener("pointerdown",startScrub);
  scrub.addEventListener("input",()=>{
   const v=Number(scrub.value);
   startScrub();
   showScrubBubble(v);
   if(t)return;
   t=requestAnimationFrame(()=>{t=null;scrubTo(Number(scrub.value))});
  });
  scrub.addEventListener("change",()=>{
   if(t){cancelAnimationFrame(t);t=null}
   const v=Number(scrub.value);
   $("#scrub-bubble")?.classList.add("hidden");
   S.scrubbing=false;scrubState.want=0;scrubState.done=0;
   navigate(S.deck.id,v);
  });
  scrub.addEventListener("pointerup",()=>$("#scrub-bubble")?.classList.add("hidden"));
  scrub.addEventListener("blur",()=>$("#scrub-bubble")?.classList.add("hidden"));
 }
 $("#slide-stage")?.addEventListener("wheel",e=>{
  if(!e.ctrlKey&&!e.metaKey)return;
  e.preventDefault();setZoom(S.zoom+(e.deltaY<0?0.15:-0.15));
 },{passive:false});
 $("#font-inc")?.addEventListener("click",()=>adjustFontSize(1));
 $("#font-dec")?.addEventListener("click",()=>adjustFontSize(-1));
 $("#toggle-panel").addEventListener("click",togglePanel);
 $("#star-btn").addEventListener("click",toggleStarCurrent);
 $("#copy-note")?.addEventListener("click",copyNote);
 document.querySelectorAll?.(".lib-tab")?.forEach(b=>b.addEventListener("click",()=>setLibTab(b.dataset.libTab)));
 document.querySelectorAll?.(".index-filter")?.forEach(b=>b.addEventListener("click",()=>{S.indexFilter=b.dataset.indexFilter||"all";save();pageIndex()}));
 $("#tree-toggle-all")?.addEventListener("click",toggleAllTreeNodes);
 $("#search-trigger").addEventListener("click",()=>{openModal("#search-modal");$("#search-box").focus();refreshSearch()});
 $("#search-box").addEventListener("input",refreshSearch);
 $("#search-star-btn")?.addEventListener("click",()=>{
  const box=$("#search-box");
  box.value=box.value.trim().toLowerCase()==="@star"?"":"@star";
  refreshSearch();box.focus();
 });
 $("#search-close").addEventListener("click",()=>closeModal("#search-modal"));
 $("#exam-top-trigger").addEventListener("click",openExamHub);
 $("#exam-query").addEventListener("input",()=>{S.examHighlightId=null;renderExamHub(true)});
 $("#focus-include-class").addEventListener("change",e=>setFocusScope(e.target.checked));
 $("#exam-close").addEventListener("click",()=>closeModal("#exam-modal"));
 $("#menu-trigger").addEventListener("click",toggleLibrary);
 $("#library-collapse").addEventListener("click",toggleLibrary);
 $("#theme-toggle").addEventListener("click",toggleTheme);
 $("#library-close").addEventListener("click",closeLibrary);
 $("#scrim").addEventListener("click",closeLibrary);
 document.querySelectorAll(".modal-overlay").forEach(m=>m.addEventListener("mousedown",e=>{if(e.target===m){e.preventDefault();closeModal('#'+m.id)}}));
 document.addEventListener("keydown",keydown);
 window.addEventListener("resize",updateLibraryToggle);
 window.addEventListener("popstate",()=>{const [id,p]=route();navigate(id,p,false)});
 window.addEventListener("hashchange",()=>{const [id,p]=route();if(S.deck?.id!==id||S.page!==p)navigate(id,p,false)});
 bindSplitResizer();
 bindScrollPersistence();
 let frame=false;new ResizeObserver(()=>{if(frame)return;frame=true;requestAnimationFrame(()=>{frame=false;if(S.deck)draw()})}).observe($("#slide-stage"));
}
function captureScrollPositions(){
 if(!S.deck)return;
 const curKey=key(S.deck.id,S.page);
 const cs=$(".companion-scroll");
 if(cs&&typeof cs.scrollTop==="number")S.companionScroll={key:curKey,top:Math.max(0,Math.round(cs.scrollTop))};
 const st=$("#slide-stage");
 if(st&&typeof st.scrollTop==="number"&&typeof st.scrollLeft==="number"){
  S.stageScroll={key:curKey,top:Math.max(0,Math.round(st.scrollTop)),left:Math.max(0,Math.round(st.scrollLeft))};
 }
 const dp=$("#decks-pane");
 if(dp&&typeof dp.scrollTop==="number")S.libraryScroll.decks=Math.max(0,Math.round(dp.scrollTop));
 const pp=$("#pages-pane");
 if(pp&&typeof pp.scrollTop==="number")S.libraryScroll.pages=Math.max(0,Math.round(pp.scrollTop));
}
function bindScrollPersistence(){
 let timer=null;
 const schedule=()=>{
  if(timer)clearTimeout(timer);
  timer=setTimeout(()=>{timer=null;captureScrollPositions();save()},180);
 };
 $(".companion-scroll")?.addEventListener?.("scroll",schedule,{passive:true});
 $("#slide-stage")?.addEventListener?.("scroll",schedule,{passive:true});
 $("#decks-pane")?.addEventListener?.("scroll",schedule,{passive:true});
 $("#pages-pane")?.addEventListener?.("scroll",schedule,{passive:true});
 const flush=()=>{if(timer){clearTimeout(timer);timer=null}captureScrollPositions();save()};
 window.addEventListener?.("pagehide",flush);
 window.addEventListener?.("beforeunload",flush);
}
(async function init(){
 try{
  const response=await fetch(course.data+"?v=20261221-ai301-final-1");if(!response.ok)throw Error("课程索引请求失败："+response.status);
  S.data=await response.json();if(S.data.schemaVersion!==2)throw Error("课程数据版本未更新，请刷新页面");
  if(window.pdfjsLib)pdfjsLib.GlobalWorkerOptions.workerSrc="assets/vendor/pdf.worker.min.js";
  if(window.StudyPDFTextLayer)S.textLayer=new StudyPDFTextLayer();
  if(window.StudyAnnotations){S.annotations=new StudyAnnotations({navigate});await S.annotations.ready}
  courseInit();navInit();bind();updateLibraryToggle();updateTheme();
  const [id,p]=route();
  const initKey=key(id,clamp(Math.round(Number(p)||1),1,deck(id)?.pages||1));
  if(S.companionScroll?.key===initKey)S.pendingCompanionRestore={...S.companionScroll};
  if(S.stageScroll?.key===initKey)S.pendingStageRestore={...S.stageScroll};
  S.restoringInitial=true;
  setLibTab(S.libTab,false);
  navigate(id,p,false);
  S.restoringInitial=false;
  routeWrite(id,S.page,true);
  const dp=$("#decks-pane"),pp=$("#pages-pane");
  if(dp&&S.libraryScroll.decks>0)dp.scrollTop=S.libraryScroll.decks;
  if(pp&&S.libraryScroll.pages>0)pp.scrollTop=S.libraryScroll.pages;
 }catch(error){
  console.error(error);$("#slide-title").textContent="网站初始化失败";
  $("#pdf-loading").classList.add("hidden");$("#pdf-error").classList.remove("hidden");$("#pdf-error").textContent=String(error);
 }
})();
