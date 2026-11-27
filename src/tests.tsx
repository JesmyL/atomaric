import React, { useSyncExternalStore } from 'react';
import { produce } from 'immer';
import { createRoot } from 'react-dom/client';
import { atom, configureAtomaric } from './lib';
import { AtomaricLocalStorage } from './storage';

configureAtomaric({
  useSyncExternalStore,
  produce,
  keyPathSeparator: '.',
  storage: new AtomaricLocalStorage(),
});

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

const testAtom = atom('', {
  storageKey: '1:1',
  securifyKeyLevel: 2,
  securifyValueLevel: 2,
});

testAtom.set('1:1');

function App() {
  return <></>;
}
