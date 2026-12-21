'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const Nav=require('../focus-navigation.js');
const data=JSON.parse(fs.readFileSync(path.join(__dirname,'../ai301/data/content.json'),'utf8'));
const order=new Map(data.decks.map((d,i)=>[d.id,i]));
let pages=0,audioNotes=0,slideNotes=0,cases=0;
const noteText=new Set();
for(const d of data.decks){
  assert.equal(data.slides[d.id].length,d.pages);
  assert.ok(fs.existsSync(path.join(__dirname,'..',d.path)));
  data.slides[d.id].forEach((p,i)=>{
    pages++;
    assert.equal(p.page,i+1);
    assert.equal(p.visualReviewed,true);
    assert.ok(p.note,'Every page has either an audio-backed or slide-based note');
    assert.equal(p.audioSupported,!p.slideOnlyNote,'Audio vs slide-based is a per-page decision');
    assert.ok(p.title&&!/^\d+$/.test(p.title));
    assert.equal(p.note.page,p.page);
    if(p.audioSupported){
      audioNotes++;
      assert.ok(p.note.sourceIds.length,'Every audio explanation has classroom provenance');
      p.note.sourceIds.forEach(s=>assert.ok(data.sources[s]&&data.recordings[data.sources[s].recording]));
    }else{
      slideNotes++;
      assert.equal(p.note.slideOnly,true,'Non-audio note must be marked slideOnly');
      assert.deepEqual(p.note.sourceIds,[],'Slide-based note must not invent classroom provenance');
    }
    const text=p.note.paragraphs.join('\n');assert.ok(!noteText.has(text),'No repeated range template');noteText.add(text);
  });
}
assert.equal(data.decks.length,12);assert.equal(pages,349);assert.equal(audioNotes,253);assert.equal(slideNotes,96);
assert.equal(Object.keys(data.recordings).length,13);
assert.equal(data.coverage.audioExplainedPages,253);
assert.equal(data.coverage.slideBasedPages,96);
assert.equal(data.coverage.slidesOnlyPages,0);
assert.deepEqual(data.assessment,{},'Do not inherit medical assessment percentages');
assert.equal(data.slides.lec2[1].audioSupported,false);assert.equal(data.slides.lec2[2].audioSupported,true);
assert.equal(data.slides.lec4[7].audioSupported,false);assert.equal(data.slides.lec4[26].audioSupported,true);
assert.ok(data.slides.lec5[17].audioSupported);assert.ok(data.slides.lec5[18].audioSupported);
assert.ok(data.slides.lec5[22].audioSupported,'Repeated P23 diagram explicitly reuses content-matched classroom sources');
assert.ok(data.slides.lec5[32].audioSupported,'November 9 recording completes the end of Lecture 5');
assert.equal(data.slides.lec6[0].audioSupported,false,'Cover has no standalone classroom explanation');
for(let p=2;p<=20;p++)assert.ok(data.slides.lec6[p-1].audioSupported,'The two recordings now cover Lec6 P2–20');
assert.deepEqual(data.decks.slice(-4).map(d=>d.id),['lec6p2','lec6p3','lec7','lec8'],'Multi-core & GPU follows Cache');
assert.equal(data.slides.lec6p2.length,21);
for(let p=1;p<=6;p++)assert.ok(data.slides.lec6p2[p-1].audioSupported,'The November 16 recording covers datapath P1–6');
for(let p=7;p<=9;p++)assert.equal(data.slides.lec6p2[p-1].audioSupported,false,'P7–9 remain slide-based without fake recording coverage');
for(let p=10;p<=21;p++)assert.ok(data.slides.lec6p2[p-1].note.sourceIds.some(s=>s.startsWith('ai301-r09-')),'November 23 adds the matching explanation for P10–21');
assert.equal(data.slides.lec6p2[5].audioSupported,true,'P6 retains its verified explanation');
assert.equal(data.slides.lec6p2[6].audioSupported,false,'The P6→P7 boundary switches to slide-only marking');
assert.equal(data.recordings['ai301-r07'].date,'2026-11-09');
assert.equal(data.recordings['ai301-r09'].date,'2026-11-23');
assert.equal(data.slides.lec6p3.length,27);
for(let p=1;p<=10;p++)assert.ok(data.slides.lec6p3[p-1].note.sourceIds.some(s=>s.startsWith('ai301-r09-')),'Forwarding P1–10 has November 23 classroom evidence');
assert.equal(data.slides.lec6p3[10].audioSupported,false,'P11 overview has no directly matched recorded explanation');
for(let p=12;p<=22;p++)assert.ok(data.slides.lec6p3[p-1].note.sourceIds.some(s=>s.startsWith('ai301-r10-')),'The newer recording covers load-use through early branch resolution');
for(let p=23;p<=27;p++)assert.equal(data.slides.lec6p3[p-1].audioSupported,false,'Dynamic branch prediction and exception handling remain slide-based');
assert.equal(data.slides.lec7.length,30);
for(const p of [1,2,30])assert.equal(data.slides.lec7[p-1].audioSupported,false,'Cache cover and summary pages stay slide-based');
for(let p=3;p<=21;p++)assert.ok(data.slides.lec7[p-1].note.sourceIds.some(s=>s.startsWith('ai301-r11-')),'Cache first half is linked to ai301-r11');
for(let p=22;p<=29;p++)assert.ok(data.slides.lec7[p-1].audioSupported&&data.slides.lec7[p-1].note.sourceIds.some(s=>s.startsWith('ai301-r12-')),'Associative & multilevel Cache P22-29 link to ai301-r12');
for(const rid of ['ai301-r10','ai301-r11','ai301-r12'])assert.equal(data.recordings[rid].date,null,'An export date must not become an unverified lecture date');
const sec=t=>t.split(':').map(Number).reduce((n,x)=>n*60+x,0);
for(const [sid,s] of Object.entries(data.sources))if(s.recording==='ai301-r12'){
  const st=sec(s.start);
  assert.ok(st<=48*60+1||st>=57*60+50,'Break chatter 48:02-57:49 must not be published: '+sid);
}
assert.ok(data.examGuide.entries.find(e=>e.id==='lec8-multicore-scope')?.sourceIds.includes('ai301-r12-s019'));
assert.ok(data.examGuide.entries.find(e=>e.id==='lec8-software-parallelism-prerequisite')?.sourceIds.includes('ai301-r12-s025'));
assert.ok(data.examGuide.entries.find(e=>e.id==='week15-16-lab-and-review-arrangement')?.sourceIds.includes('ai301-r12-s001'));
assert.equal(data.slides.lec8.length,19);
for(let p=1;p<=9;p++)assert.ok(data.slides.lec8[p-1].audioSupported&&data.slides.lec8[p-1].note.sourceIds.some(s=>s.startsWith('ai301-r12-')),'Lec8 P1-9 link to ai301-r12');
for(let p=10;p<=18;p++)assert.ok(data.slides.lec8[p-1].audioSupported&&data.slides.lec8[p-1].note.sourceIds.some(s=>s.startsWith('ai301-r13-')),'Lec8 P10-18 link to ai301-r13');
assert.equal(data.slides.lec8[18].audioSupported,false,'Lec8 P19 remains slide-based');
assert.equal(data.slides.lec8[18].note.slideOnly,true,'Lec8 P19 marked slideOnly');
assert.equal(data.recordings['ai301-r13'].date,'2026-12-21');
const finalEntries=data.examGuide.entries.filter(e=>e.finalReview===true);
assert.equal(finalEntries.length,12,'12 final-review exam guide entries added');
assert.ok(data.slides.lec3[24].examIds.includes('final-review-isa-formats'));
assert.ok(data.slides.lec4[27].examIds.includes('final-review-floating-point'));
assert.ok(data.slides.lec5[27].examIds.includes('final-review-single-cycle'));
assert.ok(data.slides.lec6[6].examIds.includes('final-review-pipeline-basics'));
assert.ok(data.slides.lec6p2[19].examIds.includes('final-review-pipeline-regs-control'));
assert.ok(data.slides.lec6p3[6].examIds.includes('final-review-forwarding'));
assert.ok(data.slides.lec8[13].examIds.includes('final-review-cache-multicore-priority'));
const crypto=require('node:crypto');
assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname,'../ai301/assets/pdfs/lec6p3.pdf'))).digest('hex'),JSON.parse(fs.readFileSync(path.join(__dirname,'../ai301/data/review-manifest.json'),'utf8')).decks.find(d=>d.id==='lec6p3').sourcePdfSha256,'New PDF is byte-identical to the reviewed source');
assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname,'../ai301/assets/pdfs/lec7.pdf'))).digest('hex'),'71c7ee2f9c6e6b555cf9387a92d309ddb9dc036ca9037b9cd701ee31737b565c','Lecture 7 preserves the supplied PDF bytes');
assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname,'../ai301/assets/pdfs/lec8.pdf'))).digest('hex'),'fec66f05234912bcd5546e973db4ac5bc825fb792a1abdba5388fdf49828577f','Lecture 8 preserves the supplied PDF bytes');
const quiz3=data.examGuide.entries.find(e=>e.id==='quiz3-nov23-scope');
assert.equal(quiz3.category,'explicit');
assert.ok(quiz3.anchors.some(a=>a.deck==='lec6p3'&&a.page===10),'Quiz scope links to the final page actually covered');
assert.ok(quiz3.sourceIds.includes('ai301-r09-s158'),'Quiz scope retains the explicit closing announcement');
assert.equal(data.examGuide.entries.find(e=>e.id==='isa-quiz-translation').category,'explicit');
assert.equal(data.examGuide.entries.filter(e=>e.category==='quiz').length,0,'Preparation is not a completed quiz recap');
for(const includeClass of [false,true]){
  const points=Nav.build(data.decks,data.examGuide.entries,includeClass);
  assert.equal(new Set(points.map(p=>p.deck+':'+p.page)).size,points.length);
  for(const d of data.decks){
    for(let p=1;p<=d.pages;p++){
      const next=Nav.next(data.decks,data.examGuide.entries,d.id,p,includeClass);
      const later=points.filter(t=>order.get(t.deck)>order.get(d.id)||(t.deck===d.id&&t.page>p));
      assert.deepEqual(next,later[0]||null,'Next focus must be the nearest later representative');
      if(next){
        assert.ok(next.categories.every(c=>['explicit','quiz',...(includeClass?['teacher','class']:[])].includes(c)));
        assert.ok(next.page>=1&&next.page<=data.decks[order.get(next.deck)].pages);
      }
      cases++;
    }
  }
  const last=data.decks.at(-1);
  assert.equal(Nav.next(data.decks,data.examGuide.entries,last.id,last.pages,includeClass),null,'Never wrap at end');
}
assert.equal(Nav.next(data.decks,data.examGuide.entries,'lec5',33,true).deck,'lec6','Classroom-focus navigation continues into the new deck');
const first=Nav.next(data.decks,data.examGuide.entries,'lec1',1,false);
assert.equal(first.deck,'lec3');assert.equal(first.page,25);
const second=Nav.next(data.decks,data.examGuide.entries,'lec3',25,false);
assert.equal(second.deck,'lec6p2');assert.equal(second.page,11,'Quiz 3 notification adds a later exam-only navigation target');
assert.equal(data.examGuide.entries.find(e=>e.id==='fp-hidden-one-exam').category,'teacher','A clearly emphasized pitfall is separate from an explicit exam commitment');
const floating=Nav.build(data.decks,data.examGuide.entries,true).find(p=>p.entryIds.includes('fp-hidden-one-exam'));
assert.equal(floating.deck,'lec4');assert.equal(floating.page,28);
assert.equal(Nav.next(data.decks,data.examGuide.entries,'lec4',28,false).deck,'lec6p2','Exam-only navigation continues to the Quiz 3 coverage');
console.log(`PASS: AI301 ${pages} pages, ${audioNotes} audio + ${slideNotes} slide-based notes, ${cases} navigation cases, source and coverage boundaries.`);
