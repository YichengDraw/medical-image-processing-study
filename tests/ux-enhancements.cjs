'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const FocusNavigation=require('../focus-navigation.js');
const root=path.join(__dirname,'..');
const app=fs.readFileSync(path.join(root,'app.js'),'utf8');
const source=app.slice(0,app.indexOf('(async function init(){'));

// 1. FocusNavigation.prev symmetry across all three courses
for(const [name,file] of [['bmeb316','data/content.json'],['ai301','ai301/data/content.json'],['hum053','hum053/data/content.json']]){
  const data=JSON.parse(fs.readFileSync(path.join(root,file),'utf8'));
  for(const includeClass of [false,true]){
    const points=FocusNavigation.build(data.decks,data.examGuide.entries,includeClass);
    assert.equal(FocusNavigation.prev(data.decks,data.examGuide.entries,data.decks[0].id,1,includeClass),null,name+': never wraps backward at start');
    for(let i=1;i<points.length;i++){
      const p=FocusNavigation.prev(data.decks,data.examGuide.entries,points[i].deck,points[i].page,includeClass);
      assert.deepEqual(p,points[i-1],name+': prev from point i lands on point i-1');
    }
  }
}

// 2. Search snippet escaping, exam pill strips, zoom/font persistence, nextDeckAfter
const nodes=new Map(),storage=new Map();
const document={
  documentElement:{style:{vars:{},setProperty(k,v){this.vars[k]=v},removeProperty(k){delete this.vars[k]}}},
  querySelector(selector){
    if(!nodes.has(selector)){
      const classes=new Set();
      nodes.set(selector,{textContent:'',innerHTML:'',style:{},value:'',scrollTop:0,scrollLeft:0,classList:{
        add(c){classes.add(c)},remove(c){classes.delete(c)},contains(c){return classes.has(c)},
        toggle(c,force){if(force??!classes.has(c))classes.add(c);else classes.delete(c)}
      },setAttribute(k,v){this[k]=v},querySelectorAll(){return []}});
    }
    return nodes.get(selector);
  }
};
const ctx=vm.createContext({URL,URLSearchParams,location:{search:'',hash:'',href:'https://example.test/'},document,FocusNavigation,localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},fixture:null});
vm.runInContext(source,ctx);

const snippet=vm.runInContext('highlightSnippet("测试 <img src=x> Nyquist 采样定理说明","nyquist")',ctx);
assert.match(snippet,/<mark class="search-hit">Nyquist<\/mark>/);
assert.doesNotMatch(snippet,/<img/);

ctx.fixture={
  decks:[{id:'lec1',group:'Lecture 1',label:'Intro',cn:'绪论',pages:2,audio:true},{id:'lec2',group:'Lecture 2',label:'Next',cn:'下一讲',pages:3,audio:true}],
  slides:{
    lec1:[
      {page:1,title:'封面',audioSupported:false,note:null,examIds:['e1'],searchText:'cover'},
      {page:2,title:'重点页',audioSupported:true,note:{paragraphs:['重点说明。'],keySentence:{paragraph:0,text:'重点说明。'},sourceIds:[]},examIds:['e1','e2'],searchText:'nyquist'}
    ],
    lec2:[{page:1,title:'A',audioSupported:false,note:null,examIds:[],searchText:'a'}]
  },
  sources:{},recordings:{},
  examGuide:{categories:[{id:'explicit',label:'明确考核'},{id:'teacher',label:'老师强调'}],entries:[
    {id:'e1',category:'explicit',title:'期末必考概念',body:'掌握核心定义。',anchors:[{deck:'lec1',page:1},{deck:'lec1',page:2}],sourceIds:[]},
    {id:'e2',category:'teacher',title:'老师课堂提问',body:'注意易错点。',anchors:[{deck:'lec1',page:2}],sourceIds:[]}
  ]}
};
vm.runInContext('S.data=fixture;S.deck=fixture.decks[0];S.page=1;notes();headUpdate()',ctx);
assert.equal(nodes.get('#slide-exam-strip').classList.contains('hidden'),false,'PPT-only page with examIds shows strip above slide');
assert.equal(nodes.get('#page-exam-strip').classList.contains('hidden'),true,'Hidden companion hides right strip');
assert.equal(nodes.get('#next-deck-btn').classList.contains('hidden'),true,'Not last page hides next-deck button');

vm.runInContext('S.page=2;notes();headUpdate()',ctx);
assert.equal(nodes.get('#page-exam-strip').classList.contains('hidden'),false,'Explained page shows on-page exam pills above notes');
assert.match(nodes.get('#page-exam-strip').innerHTML,/期末必考概念/);
assert.equal(nodes.get('#slide-exam-strip').classList.contains('hidden'),true,'Explained page avoids duplicating exam pills above slide');
assert.equal(nodes.get('#next-deck-btn').classList.contains('hidden'),false,'Last page exposes next-deck shortcut');
assert.match(nodes.get('#next-deck-btn').textContent,/Lecture 2/);

vm.runInContext('setZoom(3.5);adjustFontSize(10)',ctx);
assert.equal(vm.runInContext('S.zoom',ctx),2.4,'Zoom clamps safely');
assert.equal(vm.runInContext('S.noteFontSize',ctx),18.5,'Font size clamps safely');
assert.equal(nodes.get('#zoom-reset').textContent,'240%');
assert.equal(document.documentElement.style.vars['--note-font-size'],'18.5px');

// 3. Verify hierarchical deckGroups & outlines cover every single page across all 3 courses
let totalOutlinedPages=0,totalOutlinedDecks=0;
for(const [name,file] of [['bmeb316','data/content.json'],['ai301','ai301/data/content.json'],['hum053','hum053/data/content.json']]){
  const data=JSON.parse(fs.readFileSync(path.join(root,file),'utf8'));
  assert.ok(Array.isArray(data.deckGroups)&&data.deckGroups.length>=3,name+': deckGroups required');
  assert.deepEqual(data.deckGroups.flatMap(g=>g.decks),data.decks.map(d=>d.id),name+': deckGroups covers all decks in order');
  for(const d of data.decks){
    const sections=data.outlines[d.id];
    assert.ok(Array.isArray(sections)&&sections.length>=2,name+'/'+d.id+': outline required');
    const checkRange=(list,start,end)=>{
      let cur=start;
      for(const s of list){
        assert.equal(s.start,cur,name+'/'+d.id+' '+s.title+': contiguous start');
        assert.ok(s.end>=s.start&&s.end<=end,name+'/'+d.id+' '+s.title+': valid end');
        if(s.children){assert.ok(s.children.length>=2);checkRange(s.children,s.start,s.end)}
        cur=s.end+1;
      }
      assert.equal(cur-1,end,name+'/'+d.id+': covers up to '+end);
    };
    checkRange(sections,1,d.pages);
    totalOutlinedDecks++;
    totalOutlinedPages+=d.pages;
  }
}
assert.equal(totalOutlinedDecks,32);
assert.equal(totalOutlinedPages,1741);

// 4. Verify initDeckTreeState only opens active page branch and toggleAllTreeNodes folds/unfolds all
ctx.fixture.outlines={lec1:[{title:'1. 导入',start:1,end:1},{title:'2. 重点',start:2,end:2}]};
vm.runInContext('S.initializedTrees.clear();S.collapsedNodes.clear();initDeckTreeState("lec1",1)',ctx);
assert.equal(vm.runInContext('S.collapsedNodes.has("lec1:0")',ctx),false,'Active branch starts expanded');
assert.equal(vm.runInContext('S.collapsedNodes.has("lec1:1")',ctx),true,'Other branches start collapsed for framework overview');
vm.runInContext('S.deck=fixture.decks[0];toggleAllTreeNodes()',ctx);
assert.equal(vm.runInContext('S.collapsedNodes.has("lec1:0")&&S.collapsedNodes.has("lec1:1")',ctx),true,'Toggle collapses all when any branch is open');
vm.runInContext('toggleAllTreeNodes()',ctx);
assert.equal(vm.runInContext('S.collapsedNodes.size',ctx),0,'Second toggle expands all');

console.log('PASS: UX enhancements (prev focus symmetry, escaped search snippets, on-page exam strips, zoom/font clamping, next-deck link, 32 decks / 1741 pages hierarchical outlines & tree state).');
