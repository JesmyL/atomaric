import { useSyncExternalStore } from 'react';
import { produce } from 'immer';
import { atom, configureAtomaric } from '../lib';
import { AtomaricLocalStorage } from '../storage';
import { wait } from '../utils';

configureAtomaric({
  useSyncExternalStore,
  produce,
  keyPathSeparator: '.',
  storage: new AtomaricLocalStorage(),
});

describe('Number', () => {
  test('do actions', async () => {
    const testAtom = atom(100, { do: (set, get) => ({ switchSign: () => set(-get()) }) });
    const testFuncAtom = atom(() => 200, { do: (set, get) => ({ switchSign: () => set(-get()) }) });

    testAtom.do.increment();
    testAtom.do.switchSign();

    testFuncAtom.do.increment(-3);
    testFuncAtom.do.switchSign();
    await wait();

    expect(testAtom.get()).toEqual(-101);
    expect(testFuncAtom.get()).toEqual(-197);
  });
});
