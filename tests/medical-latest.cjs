'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const Nav=require('../focus-navigation.js');
const root=path.join(__dirname,'..');
const data=JSON.parse(fs.readFileSync(path.join(root,'data/content.json'),'utf8'));
assert.equal(data.revision,'2026-12-21-lec7-compression');
assert.equal(data.schemaVersion,2);
assert.equal(data.decks.length,12);
assert.deepEqual(data.coverage,{visualPages:1045,explainedPages:1045,audioExplainedPages:878,slideBasedPages:167,slidesOnlyPages:0,recordings:11,examEntries:154});
assert.equal(data.slides.lec5.length,111);
assert.equal(data.slides.lec6.length,83);
assert.equal(data.slides.lec8.length,142);
assert.equal(data.slides.lec9.length,121);
assert.equal(data.slides.lec7.length,72);
const hash=file=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex');
assert.equal(hash('assets/pdfs/lec7.pdf'),'d3ec9cfdb2a79eb2a36b541704877f9fa8d9179f08c7b9e2daedbaee5b87f9e5');
assert.equal(hash('assets/pdfs/lec5.pdf'),'187ee0f63bbb70700c33ffaa58e6b396c137920f25bdcf22ab9936fa2bf10bf8');
assert.equal(hash('assets/pdfs/lec6.pdf'),'b748ef44df0907af8215c3c1a50776d0ed4a129922c7fcd20ac772435398a7a6');
assert.equal(hash('assets/pdfs/lec8.pdf'),'47c9909f0dd488bbf2dd9762e05bc5d5abccd65e4096cbaafe84d767365c30c3');
assert.equal(hash('assets/pdfs/lec9.pdf'),'ad1b89b69937ad82d945ae7117cd9d2592f2a17cee8298b5ceaa342b362d73c4');
let explained=0;
for(const d of ['lec5','lec6','lec8','lec9'])for(const p of data.slides[d]){
 const supported=d==='lec5'?(p.page<=76||p.page===111):d==='lec6'?true:d==='lec8'?p.page<=132:p.page<=120;
 assert.equal(p.audioSupported,supported,d+'/'+p.page);
 assert.equal(Boolean(p.note),true,d+'/'+p.page);
 assert.equal(p.slideOnlyNote,!supported,d+'/'+p.page);
 assert.equal(p.visualReviewed,true);
 if(supported){
  explained++;
  assert.ok(p.note.sourceIds.length>0);
  assert.ok(p.note.paragraphs.every(t=>t.length>15));
  for(const sid of p.note.sourceIds)assert.ok(data.sources[sid]);
  if(d==='lec8'&&p.page<=76||d==='lec6'&&p.page>=43){
   assert.ok(p.note.sourceIds.some(id=>id.startsWith('recColorMorph@')),'New explanation must use the November 20 recording');
   assert.ok(!p.coverageLabel?.includes('未讲'),'Superseded coverage label removed');
  }
  if(d==='lec8'&&p.page>=77||(d==='lec9'&&p.page<=25)){
   assert.ok(p.note.sourceIds.some(id=>id.startsWith('recMorphSeg@')),'Continuation notes must cite the morphology/seg recording');
   assert.ok(!p.coverageLabel?.includes('未讲'),'Superseded coverage label removed');
  }
  if(d==='lec9'&&p.page>=26&&p.page<=98){
   assert.ok(p.note.sourceIds.some(id=>id.startsWith('recSegProject@')),'Lec9 P26-98 notes must cite the segmentation continuation recording');
   assert.ok(!p.coverageLabel?.includes('未讲'),'Superseded coverage label removed');
  }
  if(d==='lec9'&&p.page>=99&&p.page<=120){
   assert.ok(p.note.sourceIds.some(id=>id.startsWith('recWatershedComp@')),'Lec9 P99-120 watershed notes must cite the Dec 21 recording');
   assert.ok(!p.coverageLabel?.includes('未讲'),'Superseded coverage label removed');
  }
 }else{
  assert.equal(p.note.slideOnly,true,d+'/'+p.page+': uncovered page note must be marked slideOnly');
  assert.deepEqual(p.note.sourceIds,[],d+'/'+p.page+': slide-only note cannot cite recordings');
  assert.ok(p.note.paragraphs.every(t=>t.length>15));
  assert.ok(p.coverageLabel);
  assert.ok(p.coverageSourceIds.every(x=>data.sources[x]));
  assert.equal(p.coverageReason,d==='lec5'?'explicitly_excluded':d==='lec8'?(p.page===142?'chapter_summary':'self_study'):'not_yet_taught');
 }
}
assert.equal(explained,412);
const entries=data.examGuide.entries;
assert.equal(entries.find(e=>e.id==='rest-ct-excluded').category,'scope');
assert.equal(entries.find(e=>e.id==='color-later-not-yet').category,'scope');
assert.equal(entries.find(e=>e.id==='color-exam-hsi').category,'explicit');
assert.ok(entries.find(e=>e.id==='color-exam-hsi').sourceIds.includes('recRestColor@01:34:25'));
assert.ok(data.sources['recRestColor@01:34:25'].excerpt.includes('考试的时候经常考'));
assert.ok(data.sources['recRestColor@01:20:38'].excerpt.includes('不会考试'));
assert.equal(entries.find(e=>e.id==='morph-draw-exam').category,'explicit');
assert.ok(data.sources['recColorMorph@59:05'].excerpt.includes('让你们来画'));
assert.equal(entries.find(e=>e.id==='morph-reconstruction-mask').category,'teacher');
assert.equal(entries.find(e=>e.id==='morph-not-yet-reconstruction-apps').category,'scope');
assert.ok(data.sources['recColorMorph@01:47:23'].excerpt.includes('下课'));
assert.equal(entries.find(e=>e.id==='seg-exam-hough-transform').category,'explicit');
assert.ok(data.sources['recSegProject@59:22'].excerpt.includes('考试我们很经常考'));
for(const includeClass of [true,false]){
 const pts=Nav.build(data.decks,entries,includeClass);
 assert.ok(pts.every(p=>!(p.deck==='lec5'&&p.page>=77&&p.page<=110)),'CT excluded from exam navigation');
 assert.ok(pts.every(p=>!(p.deck==='lec8'&&p.page>=133)),'Self-study case is not invented as a classroom priority');
 assert.ok(pts.every(p=>!(p.deck==='lec9'&&p.page===121)),'Summary page is not invented as a classroom priority');
 assert.equal(Nav.next(data.decks,entries,'lec6',83,includeClass).deck,'lec8');
 assert.equal(Nav.next(data.decks,entries,'lec8',142,includeClass).deck,'lec9');
 if(!includeClass)assert.equal(Nav.next(data.decks,entries,'lec8',142,false).page,54,'Exam-only jumps to Hough transform explicit exam point');
 assert.equal(Nav.next(data.decks,entries,'lec9',121,includeClass).deck,'lec7');
 assert.equal(Nav.next(data.decks,entries,'lec9',121,false).page,5,'Exam-only advances to CR/redundancy in lec7');
 assert.equal(Nav.next(data.decks,entries,'lec7',72,includeClass),null);
}
const snapshot=JSON.stringify(data);
assert.ok(!snapshot.includes('recRestColor@02:29:36'),'Unrelated conversation must not be published');
assert.ok(!snapshot.includes('recRestColor@02:02:40'),'Uncertain chatter must not be published');
const seconds=t=>t.split(':').map(Number).reduce((n,x)=>n*60+x,0);
for(const s of Object.values(data.sources).filter(x=>x.recording==='recColorMorph')){
 assert.ok(seconds(s.start)<48*60+11||seconds(s.start)>=58*60+12,'Break chatter must not be published');
 assert.ok(seconds(s.end)<=108*60+9,'Source cannot extend past the recording');
}
for(const s of Object.values(data.sources).filter(x=>x.recording==='recMorphSeg')){
 assert.ok(seconds(s.start)<28*60+4||seconds(s.start)>=38*60+19,'New recording break chatter must not be published');
 assert.ok(seconds(s.end)<=88*60+15,'Source cannot extend past the new recording');
}
for(const s of Object.values(data.sources).filter(x=>x.recording==='recSegProject')){
 const st=seconds(s.start);
 assert.ok(st<49*60+51||st>=58*60+25,'Seg continuation break 1 chatter must not be published');
 assert.ok(st<109*60+54||st>=125*60+44,'Seg continuation break 2 chatter must not be published');
 assert.ok(st<128*60+56||st>=139*60+21,'Pre-presentation chatter must not be published');
 assert.ok(seconds(s.end)<=140*60+30,'Student presentations must not be published as sources');
}
assert.ok(!data.recordings.recMorphSeg.date,'Do not infer the teaching date from the export or slide cover');
assert.ok(data.slides.lec8[74].note.sourceIds.includes('recMorphSeg@02:38'),'Teacher correction must be traceable');
assert.ok(data.slides.lec9[24].note.sourceIds.includes('recMorphSeg@01:27:22'),'Mexican hat closes the first segmentation recording');
assert.ok(data.slides.lec9[97].note.sourceIds.includes('recSegProject@01:49:09'),'Split-and-merge P98 closes the continuation recording');
assert.ok(data.slides.lec9[98].note.sourceIds.includes('recWatershedComp@02:50'),'Watershed P99 starts the Dec 21 recording');
assert.ok(data.slides.lec9[119].note.sourceIds.includes('recWatershedComp@21:49'),'Watershed P120 closes the Dec 21 watershed segment');
assert.ok(data.slides.lec7[0].note.sourceIds.includes('recWatershedComp@24:12'),'Lec7 P1 starts compression segment');
assert.ok(data.slides.lec7[70].note.sourceIds.includes('recWatershedComp@01:41:39'),'Lec7 P71 closes compression segment');
assert.equal(data.slides.lec7[71].audioSupported,false,'Lec7 P72 summary stays slideOnly');
assert.equal(data.examGuide.entries.find(e=>e.id==='compression-huffman-exam-must').category,'explicit');
assert.ok(data.slides.lec7[31].examIds.includes('compression-huffman-exam-must'),'Huffman P32 linked to exam entry');
assert.equal(data.examGuide.entries.find(e=>e.id==='compression-cr-redundancy-exam').category,'explicit');
assert.ok(data.slides.lec7[4].examIds.includes('compression-cr-redundancy-exam'),'CR/redundancy P5 linked to exam entry');
const signature=new Set();
for(const d of data.decks)for(const p of data.slides[d.id])if(p.note){
 const s=JSON.stringify(p.note.paragraphs);assert.ok(!signature.has(s),'Repeated range summary');signature.add(s);
}
assert.equal(signature.size,1045);
console.log('PASS: 1045 pages; 878 audio notes + 167 slide-based notes; original PDFs incl. Lec7 compression; watershed P99-120 & Huffman/CR exam entries; transcript privacy.');
