'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const FocusNavigation=require('../focus-navigation.js');
const root=path.join(__dirname,'..');
const app=fs.readFileSync(path.join(root,'app.js'),'utf8');
const source=app.slice(0,app.indexOf('(async function init(){'));

function makeElement(initial={}){
  const classes=new Set();
  const listeners=new Map();
  const el={
    textContent:'',innerHTML:'',style:{},value:'',scrollTop:0,scrollLeft:0,dataset:{},
    classList:{
      add(c){classes.add(c)},remove(c){classes.delete(c)},contains(c){return classes.has(c)},
      toggle(c,force){if(force??!classes.has(c))classes.add(c);else classes.delete(c);return classes.has(c)}
    },
    setAttribute(k,v){this[k]=v},
    addEventListener(type,fn){if(!listeners.has(type))listeners.set(type,[]);listeners.get(type).push(fn)},
    click(){for(const fn of listeners.get('click')||[])fn({currentTarget:this,preventDefault(){}})},
    querySelector(){return null},
    querySelectorAll(){return []},
    appendChild(child){this.children=(this.children||[]);this.children.push(child);return child},
    ...initial
  };
  return el;
}

function env(query='',hash='',storage=new Map()){
  const nodes=new Map();
  const historyCalls=[];
  const location={search:query,hash,href:'https://example.test/study/'+query+hash,assign(url){this.assigned=url}};
  const history={
    replaceState(_s,_t,u){historyCalls.push(['replace',u]);const parsed=new URL(u,'https://example.test/study/');location.search=parsed.search;location.hash=parsed.hash},
    pushState(_s,_t,u){historyCalls.push(['push',u]);const parsed=new URL(u,'https://example.test/study/');location.search=parsed.search;location.hash=parsed.hash}
  };
  const document={
    documentElement:{style:{vars:{},setProperty(k,v){this.vars[k]=v},removeProperty(k){delete this.vars[k]}}},
    createElement(){return makeElement()},
    querySelector(sel){
      if(!nodes.has(sel))nodes.set(sel,makeElement());
      return nodes.get(sel);
    },
    querySelectorAll(){return []}
  };
  const ctx=vm.createContext({
    URL,URLSearchParams,location,history,document,FocusNavigation,
    localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},
    fixture:null
  });
  vm.runInContext(source,ctx);
  return {ctx,storage,nodes,location,historyCalls,run:c=>vm.runInContext(c,ctx)};
}

const fixture={
  decks:[
    {id:'lec1',group:'Lecture 1',label:'Intro',cn:'绪论',pages:10,audio:true,color:'#4455aa'},
    {id:'lec2',group:'Lecture 2',label:'Cache',cn:'缓存',pages:20,audio:true,color:'#aa5544'}
  ],
  deckGroups:[{title:'第一部分',decks:['lec1','lec2']}],
  slides:{
    lec1:Array.from({length:10},(_,i)=>({page:i+1,title:'L1P'+(i+1),audioSupported:true,note:{paragraphs:['Note '+i],sourceIds:[]}})),
    lec2:Array.from({length:20},(_,i)=>({page:i+1,title:'L2P'+(i+1),audioSupported:true,note:{paragraphs:['Note '+i],sourceIds:[]}}))
  },
  sources:{},recordings:{},examGuide:{categories:[],entries:[]}
};

// 1. Course selection stays strictly tied to each tab's URL (?course=...)
const sharedStorage=new Map();
const s1=env('?course=ai301','#lec2/7',sharedStorage);
s1.ctx.fixture=fixture;
s1.run('S.data=fixture;S.deck=fixture.decks[1];S.page=7;save()');
assert.equal(sharedStorage.has('study-site-state'),false,'Must not write global lastCourse state');

const s2=env('','',sharedStorage);
assert.equal(s2.run('courseId'),'bmeb316','Bare URL always stays on default bmeb316 so multi-tab courses stay independent');
const s2ai=env('?course=ai301','',sharedStorage);
assert.equal(s2ai.run('courseId'),'ai301','AI301 tab stays on AI301');
s2ai.ctx.fixture=fixture;
s2ai.run('S.data=fixture');
assert.deepEqual(Array.from(s2ai.run('route()')),['lec2',7],'Restores last deck and page inside AI301 tab');

// Explicit ?course= still selects the corresponding course independently
const s3=env('?course=hum053','',sharedStorage);
assert.equal(s3.run('courseId'),'hum053','HUM053 tab stays on HUM053');

// 2. Per-deck reading position persists across deck switches & reload
const s4=env('?course=bmeb316','',new Map());
s4.ctx.fixture=fixture;
s4.run('S.data=fixture;S.deck=fixture.decks[0];S.page=6;save();S.deck=fixture.decks[1];S.page=14;save()');
const savedBmeb=JSON.parse(s4.storage.get('bmeb316-state'));
assert.deepEqual(savedBmeb.deckPositions,{lec1:6,lec2:14});
assert.equal(s4.run('savedDeckPage("lec1")'),6);
assert.equal(s4.run('savedDeckPage("lec2")'),14);
assert.equal(s4.run('savedDeckPage("lec999")'),1);

// 3. Layout, sidebar, tree, zoom, fit, scroll positions persist across reload
s4.run(`
  S.fit="width";
  S.zoom=1.35;
  S.libTab="pages";
  S.indexFilter="focus";
  S.collapsedDeckGroups.add("第一部分");
  S.collapsedNodes.add("lec2:0");
  S.initializedTrees.add("lec2");
  S.examCategory="explicit";
  save();
`);
s4.ctx.document.querySelector('.companion-scroll').scrollTop=420;
s4.ctx.document.querySelector('#slide-stage').scrollTop=180;
s4.ctx.document.querySelector('#slide-stage').scrollLeft=95;
s4.ctx.document.querySelector('#decks-pane').scrollTop=120;
s4.ctx.document.querySelector('#pages-pane').scrollTop=240;
s4.run('captureScrollPositions();save()');

const s5=env('?course=bmeb316','',s4.storage);
assert.equal(s5.run('S.fit'),'width');
assert.equal(s5.run('S.zoom'),1.35);
assert.equal(s5.run('S.libTab'),'pages');
assert.equal(s5.run('S.indexFilter'),'focus');
assert.equal(s5.run('S.collapsedDeckGroups.has("第一部分")'),true);
assert.equal(s5.run('S.collapsedNodes.has("lec2:0")'),true);
assert.equal(s5.run('S.initializedTrees.has("lec2")'),true);
assert.equal(JSON.parse(s4.storage.get('bmeb316-state')).treeStateVersion,2);

// Legacy saved state without treeStateVersion=2 resets stale auto-collapsed nodes so tree starts fully expanded
const legacyStorage=new Map([['bmeb316-state',JSON.stringify({last:['lec2',5],collapsedNodes:['lec2:0','lec2:1'],initializedTrees:['lec2']})] ]);
const sLegacy=env('?course=bmeb316','',legacyStorage);
assert.equal(sLegacy.run('S.collapsedNodes.size'),0,'Legacy auto-collapsed tree state is cleared');
assert.equal(sLegacy.run('S.initializedTrees.size'),0,'Legacy initializedTrees is cleared');
assert.equal(s5.run('S.examCategory'),'explicit');
assert.deepEqual(JSON.parse(JSON.stringify(s5.run('S.companionScroll'))),{key:'lec2:14',top:420});
assert.deepEqual(JSON.parse(JSON.stringify(s5.run('S.stageScroll'))),{key:'lec2:14',top:180,left:95});
assert.deepEqual(JSON.parse(JSON.stringify(s5.run('S.libraryScroll'))),{decks:120,pages:240});

// Restoring companionScroll applies on matching slide only
s5.ctx.fixture=fixture;
s5.run('S.data=fixture;S.deck=fixture.decks[1];S.page=14;S.pendingCompanionRestore={...S.companionScroll};notes()');
assert.equal(s5.nodes.get('.companion-scroll').scrollTop,420,'Matching slide restores companion scrollTop');
s5.run('S.page=15;notes()');
assert.equal(s5.nodes.get('.companion-scroll').scrollTop,0,'Subsequent slide resets companion scrollTop to 0');

// 4. Verify index.html pre-paint dark-theme script scopes strictly by ?course= URL param
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
assert.doesNotMatch(html,/study-site-state/,'index.html does not override tab course with global lastCourse');
assert.doesNotMatch(html,/lastCourse/,'index.html does not read global lastCourse');

console.log('PASS: Per-course reading-state persistence (independent tab course, per-deck page memory, zoom/fit, sidebar/tree/filter, scroll restoration, per-course pre-paint theme).');
