const test=require('node:test'),assert=require('node:assert/strict'),C=require('../src/core.js');
const chapter=(p,unread=true)=>({path:'c1',name:'Chapter 1',position:1,chapterNumber:1,scanlator:null,progress:p,unread,bookmark:false,readTime:null});
const novel=(p,unread=true)=>({version:1,novels:[{pluginId:'plugin',path:'novel',name:'Book',cover:null,chapters:[chapter(p,unread)]}]});
test('Android merge uses stable keys and never loses forward progress',()=>{let m=C.mergeSnapshots(novel(70),novel(20,false));assert.equal(m.novels.length,1);assert.equal(m.novels[0].chapters.length,1);assert.equal(m.novels[0].chapters[0].progress,70);assert.equal(m.novels[0].chapters[0].unread,false)});
test('snapshot rejects unsupported format',()=>assert.throws(()=>C.normalizeSnapshot({version:2,novels:[]})));
test('paragraph position stays bounded',()=>{assert.equal(C.indexForProgress(100,3),2);assert.equal(C.indexForProgress(50,10),5);assert.equal(C.progressForIndex(5,10),50);assert.equal(C.progressForIndex(2,3,true),100)});
test('literal rules ignore case, preserve literal replacement and disabled rules',()=>{assert.equal(C.speakText('A.B and a.b; story',[{find:'a.b',replace:'$&'},{find:'story',replace:'',enabled:false}]),'$& and $&; story')});
test('long paragraphs are separated for speech',()=>{const p=C.paragraphs('  first\r\n\n'+ 'x '.repeat(1200));assert.equal(p[0],'first');assert.ok(p.slice(1).every(x=>x.length<=1200))});
test('EPUB spine resolves relative paths',()=>{assert.equal(C.resolveEntry('OPS/package.opf','text/chapter%201.xhtml#foo'),'OPS/text/chapter 1.xhtml');assert.equal(C.resolveEntry('OPS/package.opf','../text/ch.xhtml'),'text/ch.xhtml');assert.throws(()=>C.resolveEntry('package.opf','../../etc/passwd'))});
