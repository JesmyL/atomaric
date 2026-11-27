import { useSyncExternalStore } from 'react';
import { produce } from 'immer';
import { atom, configureAtomaric } from './lib';
import { AtomaricLocalStorage } from './storage';
import { makeFullKey, wait } from './utils';

configureAtomaric({
  useSyncExternalStore,
  produce,
  keyPathSeparator: '.',
  storage: new AtomaricLocalStorage({ unchangable: true }),
});

describe('unchangable storage', () => {
  test('atom reverts external storage changes', async () => {
    const storageKey = 'unchangable:test';
    const testAtom = atom('initial', { storageKey });

    testAtom.set('changed');
    await wait();

    const savedValue = localStorage[makeFullKey(storageKey)];
    expect(savedValue).toEqual('["changed"]');

    window.dispatchEvent(
      new StorageEvent('storage', { key: makeFullKey(storageKey), newValue: '["hacked"]', oldValue: savedValue }),
    );
    await wait();

    expect(testAtom.get()).toEqual('changed');
    expect(localStorage[makeFullKey(storageKey)]).toEqual(savedValue);
  });

  test('atom keys are protected from direct localStorage writes', async () => {
    const storageKey = 'unchangable:protected';
    const testAtom = atom('initial', { storageKey });

    testAtom.set('changed');
    await wait();

    localStorage.setItem(makeFullKey(storageKey), '["direct"]');
    await wait();

    expect(localStorage[makeFullKey(storageKey)]).toEqual('["changed"]');
    expect(testAtom.get()).toEqual('changed');
  });
});
