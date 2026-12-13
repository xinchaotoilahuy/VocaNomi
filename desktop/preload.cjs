'use strict';
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('VocaNomiDesktop',{info:()=>ipcRenderer.invoke('vocanomi:info')});
