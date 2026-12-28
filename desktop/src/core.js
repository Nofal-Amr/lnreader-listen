'use strict';
const MAX_TEXT = 8_000_000;
const localId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2,"0")).join("");
const identity = n => JSON.stringify([n.pluginId, n.path]);
const string = v => typeof v === 'string' ? v.slice(0,8192) : '';
const numeric = v => typeof v === 'number' && Number.isFinite(v) ? v : null;
function normalizeChapter(c) {
  if (!c || !string(c.path)) throw Error('Invalid chapter path');
  return {path:string(c.path),name:string(c.name)||'Chapter',position:numeric(c.position)===null?null:Math.trunc(c.position),chapterNumber:numeric(c.chapterNumber),scanlator:typeof c.scanlator==='string'?string(c.scanlator):null,progress:numeric(c.progress)===null?null:Math.min(100,Math.max(0,c.progress)),unread:typeof c.unread==='boolean'?c.unread:null,bookmark:typeof c.bookmark==='boolean'?c.bookmark:null,readTime:typeof c.readTime==='string'?c.readTime.slice(0,64):null};
}
function normalizeSnapshot(s) {
  if (!s || s.version!==1 || !Array.isArray(s.novels) || s.novels.length>10000) throw Error('Expected Vonkai sync version 1');
  return {version:1,novels:s.novels.map(n=>{
    if(!n||!string(n.pluginId)||!string(n.path)||!Array.isArray(n.chapters)||n.chapters.length>100000)throw Error('Invalid novel');
    return {pluginId:string(n.pluginId),path:string(n.path),name:string(n.name)||'Novel',cover:typeof n.cover==='string'?string(n.cover):null,chapters:n.chapters.map(normalizeChapter)};
  })};
}
function mergeSnapshots(a,b) {
  const items=new Map();
  for(const snapshot of [normalizeSnapshot(a),normalizeSnapshot(b)]) for(const n of snapshot.novels){
    const id=identity(n),old=items.get(id);
    if(!old){items.set(id,n);continue;}
    const chapters=new Map(old.chapters.map(c=>[c.path,c]));
    for(const c of n.chapters){const p=chapters.get(c.path);chapters.set(c.path,p?{...p,progress:p.progress===null&&c.progress===null?null:Math.max(p.progress??0,c.progress??0),unread:p.unread!==false&&c.unread!==false,bookmark:p.bookmark===true||c.bookmark===true,readTime:[p.readTime,c.readTime].filter(Boolean).sort().at(-1)??null}:c);}
    items.set(id,{...old,chapters:[...chapters.values()]});
  }
  return {version:1,novels:[...items.values()]};
}
function paragraphs(text) {
  if(typeof text!=='string'||text.length>MAX_TEXT) throw Error('Chapter too large');
  return text.replace(/\r\n?/g,'\n').split(/\n+/).map(x=>x.trim()).filter(Boolean).flatMap(x=>{
    if(x.length<=1200)return [x];
    const chunks=[];while(x.length>1200){let i=x.lastIndexOf(' ',1200);if(i<400)i=1200;chunks.push(x.slice(0,i));x=x.slice(i).trimStart();}if(x)chunks.push(x);return chunks;
  });
}
function speakText(text,rules) {
  let result=text;
  for(const rule of rules||[]){
    if(!rule||rule.enabled===false||typeof rule.find!=='string')continue;
    for(const phrase of rule.find.split(/\r?\n/).filter(Boolean)){
      const escaped=phrase.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
      result=result.replace(new RegExp(escaped,rule.matchCase?'g':'gi'),()=>typeof rule.replace==='string'?rule.replace:'');
    }
  }
  return result.trim();
}
function indexForProgress(progress,length){return Math.max(0,Math.min(length-1,Math.floor((progress||0)*length/100)));}
function progressForIndex(index,length,finished=false){return finished?100:length?Math.floor(100*index/length):0;}
function resolveEntry(base,href){
  const parts=base.split('/');parts.pop();
  for(let p of decodeURIComponent(href.split('#')[0]).split('/')){if(!p||p==='.')continue;if(p==='..'){if(!parts.length)throw Error('Invalid EPUB path');parts.pop();}else parts.push(p);}
  return parts.join('/');
}
const Core={normalizeSnapshot,mergeSnapshots,paragraphs,speakText,indexForProgress,progressForIndex,resolveEntry,identity,localId};

if(typeof module!=='undefined')module.exports=Core;
