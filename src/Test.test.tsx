import { render, screen } from '@testing-library/react';
import { useSyncExternalStore } from 'react';
import { produce } from 'immer';
import { atom, configureAtomaric, useAtomValue } from './lib';
import { AtomaricLocalStorage } from './storage';
import { makeFullKey, makeFullSecureKey, wait } from './utils';

configureAtomaric({
  useSyncExternalStore,
  produce,
  keyPathSeparator: '.',
  storage: new AtomaricLocalStorage(),
});

describe('Atom', () => {
  test('init value', () => {
    const initValue = 'HeLlO!';
    const initValueAtom = atom(initValue);

    const App = () => {
      const initValue = useAtomValue(initValueAtom);
      return <>{initValue}</>;
    };

    render(<App />);
    expect(screen.getByText(initValue)).toBeInTheDocument();
  });

  test('custom do action', () => {
    const testAtom = atom(new Set<number>(), {
      do: set => ({
        add12num: () => set(prev => new Set(prev).add(12)),
      }),
    });

    testAtom.do.add12num();

    expect(testAtom.get().has(12)).toBeTruthy();
    expect(testAtom.get().has(121)).not.toBeTruthy();
  });

  test('save in localStorage', async () => {
    const storageKey = 'just:test';
    delete localStorage[makeFullKey(storageKey)];

    const testAtom = atom(new Set<number>(), storageKey);

    testAtom.do.add(1);

    await wait();

    expect(localStorage[makeFullKey(storageKey)]).toBe('[[1]]');
  });

  test('save in localStorage with expire time', async () => {
    const storageKey = 'just:test-with-exp';
    delete localStorage[makeFullKey(storageKey)];
    const date = new Date(Date.now() + 2 * 1000);

    const testAtom = atom(new Set<number>(), {
      storageKey,
      exp: () => date,
    });

    testAtom.do.add(1);

    const storagedVal = `[[1],{"exp":${Math.trunc(date.getTime() / 1000)}}]`;

    await wait();
    expect(localStorage[makeFullKey(storageKey)]).toBe(storagedVal);

    await wait(1100);
    expect(localStorage[makeFullKey(storageKey)]).toBe(storagedVal);

    await wait(2100);
    expect(localStorage[makeFullKey(storageKey)]).toBe(undefined);
  });

  test('value zipper', async () => {
    const storageKey = 'just:test-zipper';
    delete localStorage[makeFullKey(storageKey)];

    const testAtom = atom(new Set<number>(), {
      storageKey,
      zipValue: value => ({ $: Array.from(value) }),
      unzipValue: value => new Set(value.$),
    });

    testAtom.do.add(1);

    await wait();

    expect(localStorage[makeFullKey(storageKey)]).toBe(`[{"$":[1]}]`);
    expect(Array.from(testAtom.get())).toStrictEqual([1]);
  });

  test('set() batching', async () => {
    const testAtom = atom('');

    testAtom.set('1');
    testAtom.set('2');
    testAtom.set('3');

    await wait();

    expect(testAtom.get()).toEqual('3');
    testAtom.set('#$');
    testAtom.set(prev => prev.repeat(2));
    testAtom.set(prev => prev.repeat(2));

    await wait();

    expect(testAtom.get()).toEqual('#$#$#$#$');
  });

  test('secure key', async () => {
    const testAtom = atom('', {
      storageKey: '1:1',
      securifyKeyLevel: 2,
    });

    testAtom.set('1:1');

    await wait();

    expect(localStorage[makeFullKey('1:1')]).toEqual(undefined);
    expect(localStorage[makeFullKey('JTIyMtoXjtiY')]).toEqual('["1:1"]');
    expect(testAtom.get()).toEqual('1:1');
  });

  test('secure value', async () => {
    const testAtom = atom('', {
      storageKey: '1:1',
      securifyKeyLevel: 2,
      securifyValueLevel: 2,
    });

    testAtom.set('1:1');

    await wait();

    expect(localStorage[makeFullSecureKey('1:1')]).toEqual(undefined);
    expect(localStorage[makeFullSecureKey('JTIyMtoXjtiY')]).toEqual('["JTVCJtiYmtoXjtiYjtve"]');
    expect(testAtom.get()).toEqual('1:1');
  });

  test('map() values', async () => {
    const filteredNumAtom = atom(0, {
      do: () => ({}),
      map: (val, prev) => (val >= 10 && val < 20 ? val : prev),
    });

    filteredNumAtom.do.increment();

    await wait();

    expect(filteredNumAtom.get()).toEqual(0);

    filteredNumAtom.set(14);

    await wait();

    expect(filteredNumAtom.get()).toEqual(14);

    filteredNumAtom.set(24);

    await wait();

    expect(filteredNumAtom.get()).toEqual(14);
  });

  test('setDeferred: first call of a burst is instant', () => {
    const testAtom = atom('');
    const values: string[] = [];
    testAtom.subscribe(value => values.push(value));

    testAtom.setDeferred('first', 30);

    expect(testAtom.get()).toBe('first');
    expect(values).toStrictEqual(['first']);
  });

  test('setDeferred: burst applies only first and last values', async () => {
    const testAtom = atom('');
    const values: string[] = [];
    testAtom.subscribe(value => values.push(value));

    testAtom.setDeferred('first', 30);
    testAtom.setDeferred('second', 30);
    testAtom.setDeferred('third', 30);

    expect(testAtom.get()).toBe('first');
    expect(values).toStrictEqual(['first']);

    await wait(80);

    expect(testAtom.get()).toBe('third');
    expect(values).toStrictEqual(['first', 'third']);
  });

  test('setDeferred: single call notifies only once', async () => {
    const testAtom = atom('');
    const values: string[] = [];
    testAtom.subscribe(value => values.push(value));

    testAtom.setDeferred('only', 30);

    await wait(80);

    expect(values).toStrictEqual(['only']);
  });

  test('setDeferred: next burst starts instant after silence', async () => {
    const testAtom = atom('');
    const values: string[] = [];
    testAtom.subscribe(value => values.push(value));

    testAtom.setDeferred('a', 30);
    await wait(80);
    testAtom.setDeferred('b', 30);

    expect(testAtom.get()).toBe('b');
    expect(values).toStrictEqual(['a', 'b']);
  });

  test('setDeferred: isInitInvoke false defers even the first call', async () => {
    const testAtom = atom('');
    const values: string[] = [];
    testAtom.subscribe(value => values.push(value));

    testAtom.setDeferred('later', 30, undefined, false);

    expect(testAtom.get()).toBe('');
    expect(values).toStrictEqual([]);

    await wait(80);

    expect(testAtom.get()).toBe('later');
    expect(values).toStrictEqual(['later']);
  });

  test('do action setDeferred: instant first call', () => {
    const testAtom = atom('', {
      do: (_set, _get, _self, setDeferred) => ({
        setDeferredAction: (value: string, ms?: number, isInitInvoke?: boolean) =>
          setDeferred(value, ms, undefined, isInitInvoke),
      }),
    });
    const values: string[] = [];
    testAtom.subscribe(value => values.push(value));

    testAtom.do.setDeferredAction('first', 30);

    expect(testAtom.get()).toBe('first');
    expect(values).toStrictEqual(['first']);
  });

  test('do action setDeferred: isInitInvoke false defers first call', async () => {
    const testAtom = atom('', {
      do: (_set, _get, _self, setDeferred) => ({
        setDeferredAction: (value: string, ms?: number, isInitInvoke?: boolean) =>
          setDeferred(value, ms, undefined, isInitInvoke),
      }),
    });
    const values: string[] = [];
    testAtom.subscribe(value => values.push(value));

    testAtom.do.setDeferredAction('later', 30, false);

    expect(testAtom.get()).toBe('');
    expect(values).toStrictEqual([]);

    await wait(80);

    expect(testAtom.get()).toBe('later');
    expect(values).toStrictEqual(['later']);
  });
});
