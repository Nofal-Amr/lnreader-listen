'use strict';
const $=id=>document.getElementById(id), api=window.vonkai;
const emptySync=()=>({version:1,novels:[]});
let state={books:[],sync:emptySync(),bookId:null,chapterId:null,rules:[],settings:{voice:'',rate:0,pitch:0,volume:100,autoNext:true,black:false}};
let token=0,playing=false,ps=[],deadline=0,chapterTimer=false,attachMode=false,saveQueue=Promise.resolve();
const status=t=>{$('status').textContent=t;};
function save(){const snapshot=JSON.parse(JSON.stringify(state));saveQueue=saveQueue.catch(()=>{}).then(()=>api.save(snapshot)).catch(e=>status('Save failed: '+e.message));return saveQueue;}
const book=()=>state.books.find(b=>b.id===state.bookId), chapter=()=>book()?.chapters.find(c=>c.id===state.chapterId);
const button=(label,fn,cls='')=>{const el=document.createElement('button');el.textContent=label;el.className=cls;el.onclick=fn;return el;};
function halt(){token++;playing=false;void api.stop().catch(()=>{});$('play').textContent='▶ Play';}
function setSelection(b,c){halt();state.bookId=b.id;state.chapterId=c?.id??null;render();save();}
function currentSyncChapter(){const b=book(),c=chapter();if(!b?.remote||!c?.remotePath)return null;return state.sync.novels.find(n=>Core.identity(n)===b.remote)?.chapters.find(x=>x.path===c.remotePath);}
function updateProgress(finished=false){const c=chapter();if(!c)return;const p=Core.progressForIndex(c.index||0,ps.length,finished||c.finished);const r=currentSyncChapter();if(r&&ps.length){r.progress=Math.max(r.progress??0,p);r.readTime=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,19).replace('T',' ');if(finished)r.unread=false;}save();}
function paintPosition(scroll=false){const c=chapter(),i=c?.index||0;for(const [j,p] of Array.from($('text').querySelectorAll('[data-index]')).entries())p.classList.toggle('active',j===i);if(scroll)$('text').querySelector('.active')?.scrollIntoView({block:'center',behavior:'auto'});let percent=ps.length?Core.progressForIndex(i,ps.length,c?.finished):currentSyncChapter()?.progress??0;$('position').textContent=ps.length?'Paragraph '+(i+1)+' / '+ps.length:'No chapter text';$('progress').value=percent;$('percent').textContent=percent+'%';}
function render(){
  const b=book(),c=chapter();$('books').replaceChildren();$('chapters').replaceChildren();
  const q=$('search').value.toLowerCase();
  for(const n of state.books.filter(n=>n.name.toLowerCase().includes(q))){
    const el=button(n.name,()=>setSelection(n,n.chapters.find(x=>!x.finished)||n.chapters[0]),'item'+(n.id===b?.id?' active':''));const small=document.createElement('small');small.textContent=n.chapters.length+' chapters'+(n.remote?' • Android sync':'');el.append(small);$('books').append(el);
  }
  if(b)for(const n of b.chapters){const el=button(n.name,()=>setSelection(b,n),'item'+(n.id===c?.id?' active':''));const small=document.createElement('small');small.textContent=n.finished?'Finished':n.text?'Available offline':'Text needed';el.append(small);$('chapters').append(el);}
  $('chapterCount').textContent=b?.chapters.length??'';
  $('bookName').textContent=b?.name??'YOUR READING DESK';$('title').textContent=c?.name??'Open a novel';$('attach').hidden=!c;$('website').hidden=!c?.remotePath?.match(/^https?:\/\//);$('text').replaceChildren();
  ps=c?.text?Core.paragraphs(c.text):[];if(c)c.index=Math.max(0,Math.min(ps.length-1,c.index||0));
  if(!ps.length){const wrap=document.createElement('div');wrap.className='empty';const p=document.createElement('p');p.textContent=c?'This chapter has no local text yet. Attach text to read and listen at the synced progress.':'Import an EPUB or text file to start reading.';wrap.append(p,button(c?'Attach chapter text':'Import book',c?()=>openText(true):importBook));$('text').append(wrap);}
  else ps.forEach((text,i)=>{const p=document.createElement('p');p.textContent=text;p.dataset.index=i;p.tabIndex=0;p.onclick=()=>seek(i);p.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();seek(i);}};$('text').append(p);});
  for(const id of ['play','prev','next'])$(id).disabled=!ps.length;
  for(const id of ['prevChapter','nextChapter'])$(id).disabled=!b?.chapters.length;
  paintPosition(true);document.body.classList.toggle('black',state.settings.black);
}
function seek(index){if(!chapter()||!ps.length)return;const was=playing;halt();chapter().index=Math.max(0,Math.min(ps.length-1,index));chapter().finished=false;paintPosition(true);updateProgress();if(was)start();}
function chapterMove(delta,auto=false){const b=book(),c=chapter();if(!b||!c)return false;const n=b.chapters[b.chapters.indexOf(c)+delta];if(!n)return false;setSelection(b,n);if(auto&&n.text)start();return true;}
async function start(){
  if(!chapter()||!ps.length||playing)return;
  if(chapter().finished){chapter().index=0;chapter().finished=false;paintPosition(true);}
  const id=++token;playing=true;$('play').textContent='Ⅱ Pause';
  try{
    while(playing&&id===token){
      const c=chapter();if(!c||!ps.length)break;
      const i=c.index||0;paintPosition(true);status('Listening with Windows TTS');
      const text=Core.speakText(ps[i],state.rules);
      if(text)await api.speak({text,...state.settings});
      if(id!==token||!playing)return;
      if(i+1>=ps.length){c.finished=true;updateProgress(true);paintPosition();halt();status('Chapter completed');if(chapterTimer){chapterTimer=false;refreshTimer();return;}if(state.settings.autoNext)chapterMove(1,true);return;}
      c.index=i+1;updateProgress();
    }
  }catch(e){if(id===token){halt();status('Speech: '+e.message);}}
}
function toggle(){if(playing){halt();status('Paused');}else start();}
function parseHTML(html){const d=new DOMParser().parseFromString(html,'text/html');d.querySelectorAll('script,style,nav,header,footer,noscript,iframe,object').forEach(n=>n.remove());let blocks=[...d.querySelectorAll('p,h1,h2,h3,h4,h5,h6,li,blockquote,pre')].filter(e=>!e.querySelector('p,h1,h2,h3,h4,h5,h6,li,blockquote,pre')).map(e=>e.textContent.trim()).filter(Boolean);return {title:d.querySelector('h1,h2,title')?.textContent?.trim(),text:blocks.length?blocks.join('\n\n'):(d.body?.textContent||'').trim()};}
function parseEPUB(file){
  const xml=s=>{const d=new DOMParser().parseFromString(s||'','application/xml');if(d.querySelector('parsererror'))throw Error('Invalid EPUB XML');return d;};
  const container=xml(file.entries['META-INF/container.xml']);const opf=container.getElementsByTagNameNS('*','rootfile')[0]?.getAttribute('full-path');if(!opf||!file.entries[opf])throw Error('EPUB package missing');
  const d=xml(file.entries[opf]),title=d.getElementsByTagNameNS('*','title')[0]?.textContent||file.name;
  const manifest=new Map([...d.getElementsByTagNameNS('*','item')].map(n=>[n.getAttribute('id'),n.getAttribute('href')]));
  const chapters=[];for(const item of d.getElementsByTagNameNS('*','itemref')){const href=manifest.get(item.getAttribute('idref'));if(!href)continue;const key=Core.resolveEntry(opf,href);if(!file.entries[key])continue;const parsed=parseHTML(file.entries[key]);if(parsed.text)chapters.push({id:Core.localId(),name:parsed.title||'Chapter '+(chapters.length+1),text:parsed.text,index:0,finished:false});}
  if(!chapters.length)throw Error('No readable EPUB chapters (encrypted EPUBs are unsupported)');return {id:Core.localId(),name:title,chapters};
}
function importSync(raw){state.sync=Core.mergeSnapshots(state.sync,raw);for(const n of state.sync.novels){const remote=Core.identity(n);let b=state.books.find(x=>x.remote===remote);if(!b){b={id:Core.localId(),name:n.name,remote,chapters:[]};state.books.push(b);}for(const c of n.chapters){let ch=b.chapters.find(x=>x.remotePath===c.path);if(!ch){ch={id:Core.localId(),name:c.name,remotePath:c.path,text:'',index:0,finished:c.unread===false};b.chapters.push(ch);}else if(ch.text){ch.index=Math.max(ch.index,Core.indexForProgress(c.progress,Core.paragraphs(ch.text).length));ch.finished=ch.finished||c.unread===false;}}}if(!book()&&state.books.length){const b=state.books[0];setSelection(b,b.chapters.find(c=>!c.finished)||b.chapters[0]);}else{halt();render();save();}}
async function importBook(){try{const file=await api.import();if(!file)return;if(file.ext==='.json'){importSync(Core.normalizeSnapshot(JSON.parse(file.text)));status('Android sync imported (metadata only)');return;}let b;if(file.ext==='.epub')b=parseEPUB(file);else{const parsed=file.ext==='.txt'?{text:file.text}:parseHTML(file.text);if(!parsed.text.trim())throw Error('No readable text');b={id:Core.localId(),name:parsed.title||file.name.replace(/\.[^.]+$/,''),chapters:[{id:Core.localId(),name:parsed.title||'Chapter 1',text:parsed.text,index:0,finished:false}]};}state.books.push(b);setSelection(b,b.chapters[0]);status('Imported '+b.name);}catch(e){status('Import failed: '+e.message);}}
function openText(attach){attachMode=attach;$('textDialogTitle').textContent=attach?'Attach chapter text':'Add a novel or chapter';$('novelLabel').hidden=attach;$('chapterLabel').hidden=attach;$('novelInput').value=attach?'':book()?.name||'';$('chapterInput').value='';$('textInput').value=attach?chapter()?.text||'':'';$('textDialog').showModal();}
function saveText(){const text=$('textInput').value.trim();try{const p=Core.paragraphs(text);if(!p.length)throw Error('Enter chapter text');if(attachMode){const c=chapter();if(!c)throw Error('No chapter');halt();c.text=text;const remote=currentSyncChapter();if(remote){c.index=Core.indexForProgress(remote.progress,p.length);c.finished=remote.unread===false;}else c.index=0;render();save();}else{const name=$('novelInput').value.trim();if(!name)throw Error('Enter novel title');let b=state.books.find(x=>x.name===name&&!x.remote);if(!b){b={id:Core.localId(),name,chapters:[]};state.books.push(b);}const c={id:Core.localId(),name:$('chapterInput').value.trim()||'Chapter '+(b.chapters.length+1),text,index:0,finished:false};b.chapters.push(c);setSelection(b,c);}$('textDialog').close();status('Chapter saved');}catch(e){status(e.message);}}
function rulesUI(){$('rules').replaceChildren();state.rules.forEach((rule,i)=>{const r=document.createElement('div');r.className='rule';const find=document.createElement('input'),replace=document.createElement('input'),enabled=document.createElement('input');find.placeholder='Find';find.value=rule.find;find.setAttribute('aria-label','Find text');replace.placeholder='Replace with';replace.value=rule.replace;replace.setAttribute('aria-label','Replacement');enabled.type='checkbox';enabled.checked=rule.enabled!==false;enabled.setAttribute('aria-label','Enable rule');for(const [input,key] of [[find,'find'],[replace,'replace'],[enabled,'enabled']])input.onchange=()=>{rule[key]=input.type==='checkbox'?input.checked:input.value;save();};r.append(find,replace,enabled,button('Delete',()=>{state.rules.splice(i,1);rulesUI();save();}));$('rules').append(r);});}
async function settings(){for(const key of ['rate','pitch','volume']){$(key).value=state.settings[key];$(key+'Value').textContent=state.settings[key];}for(const key of ['autoNext','black'])$(key).checked=state.settings[key];rulesUI();$('preferences').showModal();try{const voices=await api.voices();$('voice').replaceChildren(new Option('System default',''));for(const voice of voices)$('voice').add(new Option(voice,voice));$('voice').value=state.settings.voice;if($('voice').selectedIndex<0)$('voice').selectedIndex=0;}catch(e){status('Voice list: '+e.message);}}
function refreshTimer(){const ms=deadline?Math.max(0,deadline-Date.now()):0;if(deadline&&!ms){deadline=0;halt();status('Sleep timer ended');}const seconds=Math.ceil(ms/1000);let label=chapterTimer?'End of chapter':ms?Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'):'Off';$('timer').textContent=label==='Off'?'Timer off':label;$('timerStatus').textContent=label;$('extend5').disabled=$('extend10').disabled=!ms;}
function setTimer(m){if(!Number.isInteger(m)||m<1||m>1440){status('Enter 1–1440 minutes');return;}chapterTimer=false;deadline=Date.now()+m*60000;refreshTimer();$('timerDialog').close();}
$('import').onclick=importBook;$('emptyImport').onclick=importBook;$('export').onclick=async()=>{try{if(!state.sync.novels.length){status('No Android sync metadata to export');return;}if(await api.export(state.sync))status('Sync snapshot exported');}catch(e){status(e.message);}};$('add').onclick=()=>openText(false);$('attach').onclick=()=>openText(true);$('saveText').onclick=saveText;$('website').onclick=()=>api.external(chapter().remotePath).catch(e=>status(e.message));$('search').oninput=()=>{$('books').querySelectorAll('.item').forEach(el=>el.hidden=!el.textContent.toLowerCase().includes($('search').value.toLowerCase()));};
$('play').onclick=toggle;$('prev').onclick=()=>seek((chapter()?.index||0)-1);$('next').onclick=()=>seek((chapter()?.index||0)+1);$('prevChapter').onclick=()=>chapterMove(-1);$('nextChapter').onclick=()=>chapterMove(1);
$('settings').onclick=settings;$('newRule').onclick=()=>{state.rules.push({find:'',replace:'',enabled:true});rulesUI();save();};
for(const key of ['rate','pitch','volume'])$(key).oninput=()=>{state.settings[key]=Number($(key).value);$(key+'Value').textContent=$(key).value;save();};
for(const key of ['autoNext','black'])$(key).onchange=()=>{state.settings[key]=$(key).checked;document.body.classList.toggle('black',state.settings.black);save();};$('voice').onchange=()=>{state.settings.voice=$('voice').value;save();};
$('timer').onclick=()=>{refreshTimer();$('timerDialog').showModal();};for(const m of [5,10,15,30,45,60,90])$('timerOptions').append(button(m+' min',()=>setTimer(m)));$('customSet').onclick=()=>setTimer(Number($('customMinutes').value));for(const m of [5,10])$('extend'+m).onclick=()=>{if(deadline>Date.now()){deadline+=m*60000;refreshTimer();$('timerDialog').close();}};$('chapterEnd').onclick=()=>{deadline=0;chapterTimer=true;refreshTimer();$('timerDialog').close();};$('cancelTimer').onclick=()=>{deadline=0;chapterTimer=false;refreshTimer();$('timerDialog').close();};setInterval(refreshTimer,250);
window.addEventListener('keydown',e=>{if(e.code==='Space'&&!e.repeat&&!['INPUT','TEXTAREA','SELECT','BUTTON'].includes(e.target.tagName)&&!document.querySelector('dialog[open]')){e.preventDefault();toggle();}});
(async()=>{try{const saved=await api.load();if(saved&&Array.isArray(saved.books))state={...state,...saved,settings:{...state.settings,...saved.settings}};render();}catch(e){status('Could not load library: '+e.message);render();}})();
