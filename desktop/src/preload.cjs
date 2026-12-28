const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('vonkai',{
  load:()=>ipcRenderer.invoke('load'),
  save:value=>ipcRenderer.invoke('save',value),
  import:()=>ipcRenderer.invoke('import'),
  export:value=>ipcRenderer.invoke('export',value),
  voices:()=>ipcRenderer.invoke('voices'),
  speak:req=>ipcRenderer.invoke('speak',req),
  stop:()=>ipcRenderer.invoke('stop'),
  external:url=>ipcRenderer.invoke('external',url)
});
