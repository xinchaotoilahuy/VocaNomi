'use strict';
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('VocaNomiDesktop',{info:()=>ipcRenderer.invoke('vocanomi:info'),update:{status:()=>ipcRenderer.invoke('vocanomi:update:status'),check:()=>ipcRenderer.invoke('vocanomi:update:check'),download:()=>ipcRenderer.invoke('vocanomi:update:download'),install:()=>ipcRenderer.invoke('vocanomi:update:install')}});
