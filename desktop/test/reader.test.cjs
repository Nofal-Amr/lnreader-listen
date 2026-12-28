const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{JSDOM}=require('jsdom');
const source=p=>fs.readFileSync(path.join(__dirname,'../src',p),'utf8');
test('reader imports, navigates, retains progress, applies timer and sync metadata',async()=>{
  const dom=new JSDOM(source('index.html'),{runScripts:'outside-only',url:'https://vonkai.local/'});
  const w=dom.window;w.HTMLElement.prototype.scrollIntoView=()=>{};w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;};
  let file={name:'Novel.txt',ext:'.txt',text:'First paragraph.\nSecond paragraph.\nThird paragraph.'},lastSave,exported;
  w.vonkai={load:async()=>null,save:async value=>{lastSave=value;},import:async()=>file,export:async value=>{exported=value;return true;},voices:async()=>['Test Voice'],speak:async()=>new Promise(()=>{}),stop:async()=>true,external:async()=>true};
  const tick=()=>new Promise(r=>setTimeout(r,20));
  try{
    w.eval(source('core.js')+'\n'+source('renderer.js'));await tick();
    const $=id=>w.document.getElementById(id);
    $('import').click();await tick();
    assert.equal($('title').textContent,'Chapter 1',$('status').textContent);assert.equal(w.document.querySelectorAll('article [data-index]').length,3);
    $('next').click();await tick();assert.equal(w.document.querySelector('article .active').textContent,'Second paragraph.');assert.equal(lastSave.books[0].chapters[0].index,1);
    $('play').click();assert.equal($('play').textContent,'Ⅱ Pause');$('play').click();assert.equal($('play').textContent,'▶ Play');
    $('timer').click();Array.from($('timerOptions').children).find(x=>x.textContent==='5 min').click();assert.match($('timer').textContent,/^5:00|^4:59/);
    $('settings').click();await tick();$('newRule').click();assert.equal(w.document.querySelectorAll('.rule').length,1);
    file={name:'Vonkai-sync-v1-phone.json',ext:'.json',text:JSON.stringify({version:1,novels:[{pluginId:'demo',path:'/book',name:'Synced novel',cover:null,chapters:[{path:'/chapter',name:'Chapter 8',position:8,chapterNumber:8,scanlator:null,progress:50,unread:true,bookmark:false,readTime:null}]}]})};
    $('import').click();await tick();Array.from($('books').children).find(x=>x.textContent.includes('Synced novel')).click();
    $('attach').click();$('textInput').value='One\nTwo\nThree\nFour';$('saveText').click();await tick();assert.equal(w.document.querySelector('article .active').textContent,'Three');
    $('export').click();await tick();assert.equal(exported.novels[0].chapters[0].progress,50);
  }finally{dom.window.close();}
});
