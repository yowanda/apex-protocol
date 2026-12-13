import React from 'react';
import ReactDOM from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import './index.css';
import { CommandCenterApp } from './ui/CommandCenterApp';

registerSW({
  immediate: true,
  onOfflineReady() {
    console.info('[PWA] APEX PROTOCOL siap dimainkan 100% offline.');
  },
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <CommandCenterApp />
  </React.StrictMode>
);
