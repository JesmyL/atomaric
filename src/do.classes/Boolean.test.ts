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

describe('Boolean', () => {
  test('do actions', async () => {
    const testAtom = atom(false, {
      do: (set, get) => ({
        switch(news?: boolean) {
          set(news ?? !get());
        },
      }),
    });

    testAtom.do.switch(true);
    testAtom.do.switch();
    testAtom.do.toggle();
    await wait();

    expect(testAtom.get() === true).toBeTruthy();
  });
});
