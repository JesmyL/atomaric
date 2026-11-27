/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  AtomOptions,
  AtomaricStorage,
  AtomSecureLevel,
  AtomSetDeferredMethod,
  AtomSetMethod,
  AtomStorageKey,
  AtomSubscribeMethod,
  Atom as AtomType,
  DefaultActions,
} from '../types';
import { configuredOptions } from './lib';
import { makeDoFillerActions } from './makeDoFillerActions';

type Subscriber<Value> = (value: Value) => void;

type Tools = { exp?: number };

export class Atom<Value, Actions extends Record<string, AnyFunc> = Record<string, AnyFunc>> implements AtomType<
  Value,
  Actions
> {
  private rawInitialValue: Value | (() => Value);
  private rawOptions: AtomStorageKey | AtomOptions<Value, Actions> | undefined;
  private isInited = false;
  private doActions?: Actions & DefaultActions<Value>;

  constructor(
    initialValue: Value | (() => Value),
    storageKeyOrOptions: AtomStorageKey | AtomOptions<Value, Actions> | undefined,
  ) {
    this.rawInitialValue = initialValue;
    this.rawOptions = storageKeyOrOptions;
  }

  get initialValue(): Value {
    this.init();
    return this.initialValue;
  }

  get get(): () => Value {
    this.init();
    return this.get;
  }

  get set(): AtomSetMethod<Value> {
    this.init();
    return this.set;
  }

  get setDeferred(): AtomSetDeferredMethod<Value> {
    this.init();
    return this.setDeferred;
  }

  get reset(): () => void {
    this.init();
    return this.reset;
  }

  get subscribe(): AtomSubscribeMethod<Value> {
    this.init();
    return this.subscribe;
  }

  get isInitialValue(): () => boolean {
    this.init();
    return this.isInitialValue;
  }

  get do(): Actions & DefaultActions<Value> {
    this.init();
    return (this.doActions ??= makeDoFillerActions(this.initialValue, this, this.rawOptions) as Actions &
      DefaultActions<Value>);
  }

  private init() {
    if (this.isInited) return;
    this.isInited = true;

    const initialValue =
      typeof this.rawInitialValue === 'function' ? (this.rawInitialValue as () => Value)() : this.rawInitialValue;

    const updateCurrentValue = (value: Value) => (______current_value_____ = value);
    const getCurrentValue = () => ______current_value_____;
    const subscribers = new Set<Subscriber<Value>>();
    const invokeSubscriber = (sub: Subscriber<Value>) => sub(get());

    let isQueueWait = true;
    let lastIsPreventSave = false as boolean | nil;
    let mapValue: Required<AtomOptions<Value, Actions>>['map'] = val => val;

    let ______current_value_____ = initialValue;
    let debounceTimeout: ReturnType<typeof setTimeout> | number | undefined;
    let save: (val: Value) => void = () => {};
    let get = () => getCurrentValue();
    let tools: Tools | null | undefined = null;
    let resetFn: () => void = () => {
      set(initialValue, true);
    };
    let key = '';

    const promiseResolver = () => {
      isQueueWait = true;
      if (lastIsPreventSave !== true) save(get());
      lastIsPreventSave = false;

      if (!key) return;

      try {
        updateHere.postMessage({ key, value: getCurrentValue() });
      } catch (_e) {
        //
      }
    };

    const set: typeof this.set = (value, isPreventSave) => {
      let nextValue = typeof value === 'function' ? (value as (value: Value) => Value)(get()) : value;
      nextValue = mapValue(nextValue, get());

      if (nextValue === get()) return;

      updateCurrentValue(nextValue);
      lastIsPreventSave = isPreventSave;

      if (isQueueWait) {
        isQueueWait = false;
        subscribers.forEach(invokeSubscriber);

        queueMicrotask(promiseResolver);
      }
    };

    const defineMember = (name: string, value: unknown) =>
      Object.defineProperty(this, name, { value, writable: false, configurable: true, enumerable: true });

    defineMember('initialValue', initialValue);
    defineMember('get', () => get());
    defineMember('set', (value: Value | ((prev: Value) => Value), isPreventSave?: boolean) =>
      set(value, isPreventSave),
    );
    defineMember('isInitialValue', () => initialValue === getCurrentValue());
    defineMember('subscribe', (sub: Subscriber<Value>) => {
      subscribers.add(sub);
      return () => {
        subscribers.delete(sub);
      };
    });
    defineMember('reset', () => resetFn());

    const deferredTimeOut = (value: Value, isPreventSave: boolean) => {
      set(value, isPreventSave);
      debounceTimeout = undefined;
    };

    defineMember(
      'setDeferred',
      (value: Value | ((prev: Value) => Value), debounceMs = 500, isPreventSave?: boolean, isInitInvoke = true) => {
        if (isInitInvoke && debounceTimeout === undefined) set(value, isPreventSave);
        clearTimeout(debounceTimeout);
        debounceTimeout = setTimeout(deferredTimeOut, debounceMs, value, isPreventSave);
      },
    );

    const rawOptions = this.rawOptions;

    if (rawOptions == null) return;

    let storageKey: AtomStorageKey | null = null;
    let exp = null;
    let warnOnDuplicateStorageKey = true;
    let securifyKeyLevel: AtomSecureLevel = 0;
    let securifyValueLevel: AtomSecureLevel = 0;
    let expTimeout = -1 as never as ReturnType<typeof setTimeout>;

    let unzipValue: AtomOptions<Value, Actions>['unzipValue'] =
      initialValue instanceof Set
        ? strValue => new Set(strValue)
        : initialValue instanceof Map
          ? strValue => new Map(strValue)
          : val => val;

    let zipValue: AtomOptions<Value, Actions>['zipValue'] =
      initialValue instanceof Set
        ? val => {
            if (val instanceof Set) return Array.from(val);

            console.error(val);
            throw 'The value is not Set instance';
          }
        : initialValue instanceof Map
          ? val => {
              if (val instanceof Map) {
                const arr: [unknown, unknown][] = [];

                val.forEach((value, key) => arr.push([key, value]));

                return arr;
              }

              console.error(val);
              throw 'The value is not Set instance';
            }
          : val => val;

    if (typeof rawOptions === 'string') {
      storageKey = rawOptions;
    } else {
      mapValue = rawOptions.map ?? mapValue;

      if (!('storageKey' in rawOptions)) return;

      warnOnDuplicateStorageKey = rawOptions.warnOnDuplicateStorageKey ?? warnOnDuplicateStorageKey;
      storageKey = rawOptions.storageKey;

      unzipValue = rawOptions.unzipValue ?? unzipValue;
      zipValue = rawOptions.zipValue ?? zipValue;
      securifyKeyLevel = rawOptions.securifyKeyLevel ?? configuredOptions.securifyKeyLevel ?? securifyKeyLevel;
      securifyValueLevel = rawOptions.securifyValueLevel ?? configuredOptions.securifyValueLevel ?? securifyValueLevel;
      exp = rawOptions.exp ?? exp;
    }

    const storage = configuredOptions.storage;
    if (!storage) throw 'call configureAtomaric({storage: new AtomaricLocalStorage()}) before all!';

    const keyPostfix = securifyKeyLevel ? stringifySecure(storageKey, securifyKeyLevel) : storageKey;
    key = `${securifyValueLevel ? sequrePrefix : prefix}${keyPostfix}`;

    if (securifyKeyLevel) {
      const unsequreKey = `${prefix}${storageKey}`;
      if (storage.has(unsequreKey)) {
        storage.set(key, storage.get(unsequreKey)!);
        storage.rem(unsequreKey);
      }
    } else {
      const sequreKey = `${prefix}${stringifySecure(storageKey, securifyKeyLevel)}`;
      if (storage.has(sequreKey)) {
        storage.set(key, storage.get(sequreKey)!);
        storage.rem(sequreKey);
      }
    }

    const stringifyValue =
      exp === null || !(exp(this, storage.has(key)) instanceof Date)
        ? (value: Value) => stringifySecure([zipValue!(value)], 0)
        : (value: Value) => {
            tools ??= {};
            tools.exp = exp(this, storage.has(key)).getTime();

            if (tools.exp - Date.now() < 24 * 60 * 60 * 1000) {
              clearTimeout(expTimeout);
              clearTimeout(initResetTimeouts[key]);
              expTimeout = setTimeout(() => this.reset(), tools.exp - Date.now());
            }

            tools.exp = Math.trunc(tools.exp / 1000);

            return stringifySecure([zipValue!(value), tools], 0);
          };

    if (securifyValueLevel) {
      const unsecureKey = `${prefix}${keyPostfix}`;
      const zip = zipValue;
      const unzip = unzipValue;

      zipValue = value => {
        try {
          return stringifySecure([zip(value)], securifyValueLevel);
        } catch (_e) {
          storage.rem(key);
          return '';
        }
      };

      if (storage.has(unsecureKey)) {
        const secureKey = `${prefix}${stringifySecure(storageKey, securifyKeyLevel)}`;

        try {
          storage.set(secureKey, stringifyValue(unzipValue(parseSecure(storage.get(unsecureKey)!, 0)[0])));
          storage.rem(unsecureKey);
        } catch (_e) {
          //
        }
      }

      unzipValue = value => {
        try {
          return unzip(parseSecure(value, securifyValueLevel)[0]);
        } catch (_e) {
          storage.rem(key);
          return '' as Value;
        }
      };
    } else storage.rem(`${sequrePrefix}${keyPostfix}`);

    const parseValue = (value: string): Value => {
      const val = parseSecure(value, 0);
      tools = val[1];

      return unzipValue(val[0]);
    };

    let isInactualValue = true;
    registeredAtoms[key] = this;

    const legacyValue = storage.get(`atom/${storageKey}`);
    if (legacyValue !== undefined) {
      if (!storage.get(key)) storage.set(key, `[${legacyValue}]`);
      storage.rem(`atom/${storageKey}`);
    }

    get = () => {
      get = getCurrentValue;

      if (isInactualValue) {
        isInactualValue = false;
        try {
          const storedValue = storage.get(key);

          updateCurrentValue(storedValue !== undefined ? parseValue(storedValue) : initialValue);
        } catch (_e) {
          console.warn('Invalid json value', storage.get(key));
        }
      }

      return getCurrentValue();
    };

    save = value => {
      if (value === initialValue) {
        this.reset();
        return;
      }
      storage.set(key, stringifyValue(value));
    };

    resetFn = () => {
      storage.rem(key);
      set(initialValue, true);
    };

    if (warnOnDuplicateStorageKey && listenedKeys.has(key)) console.warn('Duplicate Atom key', storageKey);
    listenedKeys.add(key);

    const isUnchangable = storage.unchangable ?? false;

    if (isUnchangable) {
      storage.protect?.(key);

      let isCantChange = false;
      let timeout: ReturnType<typeof setTimeout>;

      unchangableAtoms[key] = this as never;
      storage.listen(key, () => {
        clearTimeout(timeout);
        timeout = setTimeout(() => (isCantChange = false), 10);

        if (isCantChange) return;
        isCantChange = true;

        storage.set(key, stringifyValue(getCurrentValue()));
      });
    } else
      storage.listen(key, event => {
        if (event.newValue === null) {
          this.reset();
          return;
        }

        try {
          set(parseValue(event.newValue));
        } catch (_e) {
          console.warn('Invalid json value', event.newValue);
        }
      });
  }
}

let updateHere: BroadcastChannel;
try {
  updateHere = new BroadcastChannel('updateHere');
  updateHere.addEventListener('message', event => {
    unchangableAtoms[event.data.key]?.set(event.data.value, true);
  });
} catch (_e) {
  //
}

const listenedKeys = new Set<string>();
const unchangableAtoms: Partial<Record<string, Atom<unknown>>> = {};
const expMatcherReg = /"exp":\s*(\d+)/;
const prefix = `atom\\`;
const sequrePrefix = 'atom`s\\';
const registeredAtoms: Record<string, Atom<any>> = {};
const initResetTimeouts: Record<string, ReturnType<typeof setTimeout>> = {};
const findLettersReg = /[a-z]/gi;
const unsecureLength = 5;
const lettersCaseSwitcedDict: Record<string, string> = {};

for (let i = 54; i < 80; i++) {
  if (i === 68 || i === 72 || i === 55) continue;

  const upper = String.fromCharCode(i + 43).toUpperCase();
  const lower = String.fromCharCode(i + 43).toLowerCase();

  lettersCaseSwitcedDict[upper] = lower;
  lettersCaseSwitcedDict[lower] = upper;
}

const switchLetterCase = (letter: string) => lettersCaseSwitcedDict[letter] ?? letter;

const stringifySecure = (() => {
  const stringifyDict: Record<AtomSecureLevel, (value: any) => string> = [
    value => JSON.stringify(value),
    value => btoa(encodeURI(stringifyDict[0](value))),
    value => {
      const newValue = stringifyDict[1](value);

      return `${newValue.slice(0, unsecureLength)}${newValue
        .slice(unsecureLength)
        .replace(findLettersReg, switchLetterCase)}`;
    },
    value => btoa(stringifyDict[2](value)),
  ];

  return (value: any, level: AtomSecureLevel) => {
    try {
      return stringifyDict[level](value);
    } catch (e) {
      if (level === 0) throw e;
      return stringifyDict[0](value);
    }
  };
})();

const parseSecure = (() => {
  const parseDict: Record<AtomSecureLevel, (value: string) => any> = [
    value => JSON.parse(value),
    value => parseDict[0](decodeURI(atob(value))),
    value =>
      parseDict[1](
        `${value.slice(0, unsecureLength)}${value.slice(unsecureLength).replace(findLettersReg, switchLetterCase)}`,
      ),
    value => parseDict[2](atob(value)),
  ];

  return (value: string, level: AtomSecureLevel) => {
    try {
      return parseDict[level](value);
    } catch (e) {
      if (level === 0) throw e;
      return parseDict[0](value);
    }
  };
})();

let isExpWatcherInited = false;

export const initExpWatcher = (storage: AtomaricStorage) => {
  if (isExpWatcherInited) return;
  isExpWatcherInited = true;

  setTimeout(() => {
    storage.keys().forEach(key => {
      if (!key.startsWith(prefix) && !key.startsWith(sequrePrefix)) return;

      const secTsStr = storage.get(key)?.match(expMatcherReg)?.[1];

      if (!secTsStr || +secTsStr * 1000 - Date.now() > 24 * 60 * 60 * 1000) return;

      const jsonValue = parseSecure(storage.get(key)!, 0);

      if (!Array.isArray(jsonValue) || jsonValue[1] == null || !('exp' in jsonValue[1]) || jsonValue[1].exp !== secTsStr)
        return;

      initResetTimeouts[key] = setTimeout(
        () => {
          if (registeredAtoms[key]) registeredAtoms[key].reset();
          else storage.rem(key);
        },
        +secTsStr * 1000 - Date.now(),
      );
    });
  }, 1000);
};
