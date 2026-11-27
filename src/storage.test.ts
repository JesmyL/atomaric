import { useSyncExternalStore } from 'react';
import { produce } from 'immer';
import { AtomaricStorageEvent } from '../types';
import { configureAtomaric } from './lib';
import { AtomaricLocalStorage } from './storage';

const storage = new AtomaricLocalStorage();

configureAtomaric({
  useSyncExternalStore,
  produce,
  keyPathSeparator: '.',
  storage,
});

describe('AtomaricLocalStorage', () => {
  test('set/get/rem/has/keys roundtrip', () => {
    const key = 'storage:test-roundtrip';

    storage.set(key, '{"value":1}');
    expect(storage.get(key)).toBe('{"value":1}');
    expect(storage.has(key)).toBe(true);
    expect(storage.keys()).toContain(key);

    storage.set(key, '{"value":2}');
    expect(storage.get(key)).toBe('{"value":2}');

    storage.rem(key);
    expect(storage.get(key)).toBeUndefined();
    expect(storage.has(key)).toBe(false);
  });

  test('protect blocks direct localStorage changes only', () => {
    const key = 'storage:test-protected';

    storage.protect(key);
    localStorage.setItem(key, 'direct');
    expect(localStorage.getItem(key)).toBeNull();

    storage.set(key, 'own');
    expect(localStorage.getItem(key)).toBe('own');

    localStorage.removeItem(key);
    expect(localStorage.getItem(key)).toBe('own');
  });

  test('listen receives external changes and unsubscribes', () => {
    const key = 'storage:test-listen';
    const received: AtomaricStorageEvent[] = [];
    const unsubscribe = storage.listen(key, event => received.push(event));

    window.dispatchEvent(new StorageEvent('storage', { key, newValue: 'b', oldValue: 'a' }));
    expect(received).toEqual([{ newValue: 'b' }]);

    window.dispatchEvent(new StorageEvent('storage', { key, newValue: 'same', oldValue: 'same' }));
    window.dispatchEvent(new StorageEvent('storage', { newValue: 'b', oldValue: 'a' }));
    expect(received).toHaveLength(1);

    unsubscribe();
    window.dispatchEvent(new StorageEvent('storage', { key, newValue: 'c', oldValue: 'b' }));
    expect(received).toHaveLength(1);
  });

  test('patch is installed once for every instance', () => {
    const key = 'storage:test-singleton-listen';
    const protectedKey = 'storage:test-singleton-protected';
    const received: AtomaricStorageEvent[] = [];
    const unsubscribe = storage.listen(key, event => received.push(event));
    const secondStorage = new AtomaricLocalStorage();

    window.dispatchEvent(new StorageEvent('storage', { key, newValue: 'b', oldValue: 'a' }));
    expect(received).toEqual([{ newValue: 'b' }]);

    storage.protect(protectedKey);
    storage.set(protectedKey, 'first');
    expect(secondStorage.get(protectedKey)).toBe('first');

    localStorage.setItem(protectedKey, 'direct');
    expect(localStorage.getItem(protectedKey)).toBe('first');

    unsubscribe();
  });

  test('listenStorageChanges: false disables listen and protect', () => {
    const key = 'storage:test-disabled';
    const disabledStorage = new AtomaricLocalStorage({ listenStorageChanges: false });
    const received: AtomaricStorageEvent[] = [];

    disabledStorage.protect(key);
    localStorage.setItem(key, 'direct');
    expect(localStorage.getItem(key)).toBe('direct');

    const unsubscribe = disabledStorage.listen(key, event => received.push(event));
    window.dispatchEvent(new StorageEvent('storage', { key, newValue: 'external', oldValue: 'direct' }));
    expect(received).toHaveLength(0);

    disabledStorage.set(key, 'own');
    expect(disabledStorage.get(key)).toBe('own');

    unsubscribe();
  });
});
