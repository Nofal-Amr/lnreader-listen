'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell }=require('electron');
const fs=require('node:fs/promises');
const path=require('node:path');
const {spawn}=require('node:child_process');
const {unzipSync,strFromU8}=require('fflate');
const core=require('./core.js');
const MAX_FILE=25_000_000;
let window, speech;
let writes=Promise.resolve(), closing=false;
const speechScript=`
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [System.Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
try {
  Add-Type -AssemblyName System.Speech
  $s = New-Object System.Speech.Synthesis.SpeechSynthesizer
  $req = [Console]::In.ReadToEnd() | ConvertFrom-Json
  if ($req.action -eq 'voices') {
    $s.GetInstalledVoices() | Where-Object Enabled | ForEach-Object { $_.VoiceInfo.Name } | ConvertTo-Json -Compress
  } else {
    if ($req.voice) { $s.SelectVoice([string]$req.voice) }
    $s.Rate = [int]$req.rate
    $s.Volume = [int]$req.volume
    if ($req.pitch -ne 0) {
      $safe = [System.Security.SecurityElement]::Escape([string]$req.text)
      $culture = $s.Voice.Culture.Name
      $pitch = [int]$req.pitch
      $sign = if ($pitch -ge 0) {'+'} else {''}
      $ssml = "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='$culture'><prosody pitch='$sign$pitch%'>$safe</prosody></speak>"
      $s.SpeakSsml($ssml)
    } else { $s.Speak([string]$req.text) }
    'ok'
  }
  $s.Dispose()
} catch { [Console]::Error.WriteLine($_.Exception.Message); exit 1 }
`;
function nativeSpeech(req) {
  if(process.platform!=='win32')return Promise.reject(new Error('Windows speech engine is unavailable'));
  return new Promise((resolve,reject)=>{
    const proc=spawn('powershell.exe',['-NoLogo','-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(speechScript,'utf16le').toString('base64')],{windowsHide:true,stdio:['pipe','pipe','pipe']});
    let out='',err='',settled=false;
    if(req.action==='speak')speech={proc,cancel:()=>{if(!settled){settled=true;proc.kill();resolve({cancelled:true});}}};
    proc.stdout.on('data',d=>{out+=d.toString();});
    proc.stderr.on('data',d=>{err+=d.toString();});
    proc.stdin.on('error',()=>{});
    proc.on('error',e=>{if(!settled){settled=true;reject(e);}});
    proc.on('close',code=>{if(speech?.proc===proc)speech=undefined;if(settled)return;settled=true;if(code===0)resolve(out.trim());else reject(Error(err.trim().slice(0,500)||'Speech failed'));});
    proc.stdin.end(JSON.stringify(req));
  });
}
function stopSpeech(){speech?.cancel();speech=undefined;}
function bounded(v,min,max,def){return Number.isFinite(v)?Math.min(max,Math.max(min,Math.round(v))):def;}
function register(name,handler){ipcMain.handle(name,(event,...args)=>{if(!window||event.sender!==window.webContents)throw Error('Unauthorized sender');return handler(...args);});}
function setup(){
  const data=path.join(app.getPath('userData'),'library.json');
  register('load',async()=>{try{return JSON.parse(await fs.readFile(data,'utf8'));}catch(e){if(e.code==='ENOENT')return null;throw e;}});

  register('save',async value=>{
    const json=JSON.stringify(value);if(json.length>60_000_000)throw Error('Library too large');
    const operation=writes.catch(()=>{}).then(async()=>{await fs.mkdir(path.dirname(data),{recursive:true});const temp=data+'.tmp';await fs.writeFile(temp,json,'utf8');await fs.rename(temp,data);});
    writes=operation;await operation;return true;
  });
  register('import',async()=>{
    const result=await dialog.showOpenDialog(window,{properties:['openFile'],filters:[{name:'Books and Vonkai sync',extensions:['epub','txt','json','html','htm']}]});
    if(result.canceled)return null;const file=result.filePaths[0],stat=await fs.stat(file);if(stat.size>MAX_FILE)throw Error('File exceeds 25 MB');
    const buf=await fs.readFile(file),name=path.basename(file),ext=path.extname(file).toLowerCase();
    if(ext==='.epub'){
      let total=0, count=0;
      const zip=unzipSync(new Uint8Array(buf),{filter(f){if(!/\.(xhtml|html|htm|opf|xml)$/i.test(f.name))return false;total+=f.originalSize;count++;if(total>40_000_000||count>10000||f.originalSize>MAX_FILE)throw Error('EPUB exceeds safe extraction limits');return true;}});
      return {name,ext,entries:Object.fromEntries(Object.entries(zip).map(([k,v])=>[k,strFromU8(v)]))};
    }
    return {name,ext,text:buf.toString('utf8')};
  });
  register('export',async snapshot=>{const valid=core.normalizeSnapshot(snapshot);const result=await dialog.showSaveDialog(window,{defaultPath:'Vonkai-sync-v1-desktop.json',filters:[{name:'Vonkai sync',extensions:['json']}]});if(result.canceled)return false;await fs.writeFile(result.filePath,JSON.stringify(valid,null,2),'utf8');return true;});
  register('voices',async()=>{const out=await nativeSpeech({action:'voices'});if(!out)return [];const parsed=JSON.parse(out);return Array.isArray(parsed)?parsed:[parsed];});
  register('speak',async(req)=>{if(!req||typeof req.text!=='string'||req.text.length>12000)throw Error('Invalid speech text');stopSpeech();return nativeSpeech({action:'speak',text:req.text,voice:typeof req.voice==='string'?req.voice.slice(0,256):'',rate:bounded(req.rate,-10,10,0),pitch:bounded(req.pitch,-30,30,0),volume:bounded(req.volume,0,100,100)});});
  register('stop',()=>{stopSpeech();return true;});
  register('external',async url=>{const parsed=new URL(url);if(!['https:','http:'].includes(parsed.protocol)||parsed.username||parsed.password)throw Error('Invalid website URL');await shell.openExternal(parsed.href);});
}
app.whenReady().then(()=>{
  if(!app.requestSingleInstanceLock()){app.quit();return;}
  setup();
  window=new BrowserWindow({width:1240,height:840,minWidth:760,minHeight:520,backgroundColor:'#121517',title:'Vonkai Desktop',autoHideMenuBar:true,webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false,webSecurity:true,backgroundThrottling:false}});
  window.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  window.webContents.on('will-navigate',e=>e.preventDefault());
  window.webContents.session.setPermissionRequestHandler((_wc,_permission,callback)=>callback(false));
  window.loadFile(path.join(__dirname,'index.html'));
  app.on('second-instance',()=>{if(window?.isMinimized())window.restore();window?.focus();});
});
app.on('before-quit',event=>{stopSpeech();if(!closing){event.preventDefault();closing=true;writes.finally(()=>app.quit()).catch(()=>{});}});
app.on('window-all-closed',()=>app.quit());
