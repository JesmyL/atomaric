import { AtomaricLocalStorageOptions, AtomaricStorage, AtomaricStorageEvent } from '../types';

const rawSetItem = localStorage.setItem.bind(localStorage);
const rawRemoveItem = localStorage.removeItem.bind(localStorage);
const listeners = new Map<string, Set<(event: AtomaricStorageEvent) => void>>();
const protectedKeys = new Set<string>();
let isPatchInstalled = false;

function installPatch() {
  if (isPatchInstalled) return;
  isPatchInstalled = true;

  const storagePrototype = Object.getPrototypeOf(localStorage) as Storage;
  const prototypeSetItem = storagePrototype.setItem;
  const prototypeRemoveItem = storagePrototype.removeItem;

  storagePrototype.setItem = function (this: Storage, key, value) {
    if (protectedKeys.has(key)) return;
    prototypeSetItem.call(this, key, value);
  };
  storagePrototype.removeItem = function (this: Storage, key) {
    if (protectedKeys.has(key)) return;
    prototypeRemoveItem.call(this, key);
  };

  window.addEventListener('storage', event => {
    if (event.key === null || event.newValue === event.oldValue) return;
    listeners.get(event.key)?.forEach(listener => listener({ newValue: event.newValue }));
  });
}

export class AtomaricLocalStorage implements AtomaricStorage {
  private listenStorageChanges: boolean;
  readonly unchangable: boolean;

  constructor({ listenStorageChanges = true, unchangable = false }: AtomaricLocalStorageOptions = {}) {
    this.listenStorageChanges = listenStorageChanges;
    this.unchangable = unchangable;

    if (!listenStorageChanges) return;

    installPatch();
  }

  set = (key: string, value: string) => rawSetItem(key, value);
  get = (key: string) => localStorage.getItem(key) ?? undefined;
  rem = (key: string) => rawRemoveItem(key);
  has = (key: string) => localStorage.getItem(key) !== null;
  keys = () =>
    Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index)).filter(
      (key): key is string => key !== null,
    );
  listen = (key: string, listener: (event: AtomaricStorageEvent) => void) => {
    if (!this.listenStorageChanges) return () => {};
    let keyListeners = listeners.get(key);
    if (!keyListeners) listeners.set(key, (keyListeners = new Set()));
    keyListeners.add(listener);
    return () => keyListeners.delete(listener);
  };
  protect = (key: string) => {
    if (!this.listenStorageChanges) return;
    protectedKeys.add(key);
  };
}
