// جسر آمن ومحدود بين واجهة البرنامج ونظام Windows
const { contextBridge, ipcRenderer } = require('electron');
const call = (name, arg) => ipcRenderer.invoke('zlab:' + name, arg);
contextBridge.exposeInMainWorld('zlabDesktop', {
  info: () => call('info'),
  pickFile: () => call('pick-file'),
  pickFolder: () => call('pick-folder'),
  openData: () => call('open-data'),
  savePdf: opts => call('save-pdf', opts),
  relaunch: () => call('relaunch')
});
