# atomaric

Manage your project state. Lazy atoms, localStorage persistence, built-in actions, and subscription through `useSyncExternalStore`.

## 🕹️installation

```sh
npm install atomaric immer
```

Runtime dependencies per `package.json` are `typescript` only. The library never imports React or immer itself: you pass the `useSyncExternalStore` hook and immer's `produce` yourself through `configureAtomaric`, importing them from `'react'` and `'immer'` in your app. Requires React 18+.

## 🚀quick start

```tsx
import { atom, useAtom, configureAtomaric, AtomaricLocalStorage } from 'atomaric';
import { useSyncExternalStore } from 'react';
import { produce } from 'immer';

configureAtomaric({
  useSyncExternalStore,
  produce,
  keyPathSeparator: '.',
  storage: new AtomaricLocalStorage(),
});

const nameAtom = atom(
  'World',
  'greats:name',
);

function App() {
  const [name, setName] = useAtom(nameAtom);

  return (
    <div onClick={() => setName(name === 'World' ? 'Man' : 'World')}>
      Hello <span className="color-accent">{name}</span>
    </div>
  );
}
```

Call `configureAtomaric` before using any hook. The second argument of `atom()` is an optional localStorage key, and it must contain a colon. In the example, the value `'World'` is stored under the `greats:name` key and survives a page reload.

## 🧭configureatomaric

```ts
configureAtomaric({
  useSyncExternalStore,
  produce,
  keyPathSeparator: '.',
  storage: new AtomaricLocalStorage(),
});
```

Configuration is mandatory before any hook usage, otherwise hooks throw `'call configureAtomaric() before all!'`.

- `useSyncExternalStore` is a required parameter; pass React's own hook.
- `produce` is a required parameter; pass immer's `produce`. It is what gives `do.update` its immer-style mutative drafting on arrays and objects. Before configuration the internal stub throws `'call configureAtomaric() before all!'`, the same as the React hook.
- `keyPathSeparator` is required in the types and sets the separator for `do.setDeepPartial` flat paths; `'.'` is the runtime default.
- `securifyKeyLevel` and `securifyValueLevel` are optional global security levels from `0` to `3`.
- `storage` is a required `AtomaricStorage` instance that persists atom values. Pass `new AtomaricLocalStorage()` for the default `localStorage`-backed storage or implement your own contract.

Creating atoms at module level is safe before configuration: an atom initializes lazily on the first access to any of its members.

```ts
const themeAtom = atom('light', 'app:theme');
```

## 💾storage

`configureAtomaric` requires a `storage` parameter: an `AtomaricStorage` instance the library uses to persist atom values instead of accessing `localStorage` directly.

### AtomaricLocalStorage

```ts
import { AtomaricLocalStorage, configureAtomaric } from 'atomaric';

configureAtomaric({
  useSyncExternalStore,
  produce,
  keyPathSeparator: '.',
  storage: new AtomaricLocalStorage(),
});
```

`AtomaricLocalStorage` is the default implementation on top of `window.localStorage`. Its constructor accepts `{ listenStorageChanges?: boolean; unchangable?: boolean }`:

- `listenStorageChanges` defaults to `true`. With `true`, the storage listens to `localStorage` changes made in other tabs/windows, resets an atom when its key is removed there, and protects atoms when the `unchangable` option is enabled on the storage. With `false`, there is no cross-tab listening and no `unchangable` protection.
- `unchangable` defaults to `false`. With `true`, every atom using this storage is unchangable from outside: an atom restores its current stored value instead of applying an external change, and direct `localStorage.setItem`/`removeItem` calls for the keys of its atoms are blocked. The protection relies on `listenStorageChanges`; with `listenStorageChanges: false` it is inert.

```ts
const storage = new AtomaricLocalStorage({ listenStorageChanges: false });
const lockedStorage = new AtomaricLocalStorage({ unchangable: true });
```

`localStorage` is accessed only when `AtomaricLocalStorage` is instantiated, so simply importing the library never touches it.

### unchangable

```ts
configureAtomaric({
  useSyncExternalStore,
  produce,
  keyPathSeparator: '.',
  storage: new AtomaricLocalStorage({ unchangable: true }),
});
```

`unchangable` is a constructor option of `AtomaricLocalStorage`, not an atom option, and it defaults to `false`. With `true`, every atom using this storage is unchangable from outside:

- when an external change arrives (another tab/window or a script bypassing the storage), the atom restores its current stored value instead of applying the external one;
- direct `localStorage.setItem`/`removeItem` calls for the keys of these atoms are blocked.

The protection is coupled with `listenStorageChanges` (default `true`). With `listenStorageChanges: false` it is inert: there is no cross-tab listening and no blocking. Because the flag lives on the storage, it applies to all atoms that use that storage instance.

### custom storage

Implement `AtomaricStorage` to keep values somewhere else, for example in memory:

```ts
import type { AtomaricStorage, AtomaricStorageEvent } from 'atomaric';

type Listener = (event: AtomaricStorageEvent) => void;

const values = new Map<string, string>();
const listeners = new Map<string, Set<Listener>>();

const memoryStorage: AtomaricStorage = {
  set: (key, value) => {
    values.set(key, value);
  },
  get: key => values.get(key),
  rem: key => {
    values.delete(key);
  },
  has: key => values.has(key),
  keys: () => Array.from(values.keys()),
  listen: (key, listener) => {
    const keyListeners = listeners.get(key) ?? new Set<Listener>();
    listeners.set(key, keyListeners);
    keyListeners.add(listener);
    return () => {
      keyListeners.delete(listener);
    };
  },
};
```

This in-memory storage has no external source of changes, so its listeners never fire; `protect` is omitted because the member is optional.

Contract members:

- `set(key, value)` saves a value by key and must overwrite an already existing value.
- `get(key)` reads a value by key and must return `undefined` when the key is absent.
- `rem(key)` removes a key and must do nothing when the key is absent.
- `has(key)` checks whether the key is present in storage.
- `keys()` lists every key currently present in storage.
- `listen(key, listener)` subscribes to key changes made from outside the storage instance (other tabs/windows or scripts bypassing its methods); the listener must NOT be invoked for changes made through the storage's own `set`/`rem`; returns an unsubscribe function.
- `protect?(key)` optionally forbids external modifications of a key (used when the storage `unchangable` option is enabled); same-tab `set`/`rem` attempts that bypass the storage methods must be silently ignored. Omit it when the storage cannot protect keys — atoms then lose that protection when `unchangable` is enabled.

The listener receives an `AtomaricStorageEvent` of the shape `{ newValue: string | null }`, where `newValue` is `null` when the key was removed.

## 🧩atom

Signature: `atom(value, storageKeyOrOptions?)`. The first argument is a raw value or a lazy initializer like `() => Value`, evaluated on the first access. The second argument is either a localStorage key string or an options object.

```ts
const lazyAtom = atom(() => expensiveComputation(), 'calc:result');
const plainAtom = atom(0);
```

The storage key must contain a colon, for example `'app:theme'`. Values are stored in localStorage under the `atom\` prefix as JSON. A `Set` is stored as an array, a `Map` as an array of entries, and this is handled automatically.

## 🪝hooks

### useAtom

```tsx
const [count, setCount] = useAtom(countAtom);
```

Returns the `[value, set]` pair, where `set` accepts a new value or an updater function like `prev => next`.

### useAtomValue

```tsx
const count = useAtomValue(countAtom);
```

Returns the value only and re-renders the component when it changes.

### useAtomSet

```tsx
const setCount = useAtomSet(countAtom);
```

Returns a stable setter, handy in callbacks and effects.

### useAtomSetDeferred

```tsx
const setSearch = useAtomSetDeferred(searchAtom);
setSearch('query', 300);
```

Returns a debounced setter: the first call of a burst applies immediately, and the final value applies after `debounceMs` of silence. By default `debounceMs` is `500`. Signature: `(value | fn, debounceMs?, isPreventSave?, isInitInvoke?)`, where `isInitInvoke` controls the immediate first apply.

### useAtomGet

```tsx
const getCount = useAtomGet(countAtom);
const current = getCount();
```

Reads the value without subscribing, so the component does not re-render.

### useAtomDo

```tsx
const countDo = useAtomDo(countAtom);
countDo.increment();
```

Returns the atom's built-in and custom actions.

## 🧬atom instance members

All members are usable outside React.

```ts
const counterAtom = atom(0, 'counter:c');

counterAtom.get();
counterAtom.set(5);
counterAtom.set(prev => prev + 1);
counterAtom.setDeferred(10, 300);
counterAtom.reset();
counterAtom.subscribe(v => console.log(v));
counterAtom.isInitialValue();
counterAtom.do.increment();
```

`set` is batched: the first `set` in a tick notifies subscribers immediately with that moment's value, further `set` calls in the same tick do not notify again, and the localStorage write is deferred to a microtask that stores the last value. If the next value is identical to the current one by `===`, nothing happens — mutate objects through `do.*`. In `set(value, isPreventSave?)` the second argument skips the localStorage write for that call. `reset()` deletes the stored key and restores the initial value without saving. `subscribe` returns an unsubscribe function.

## 📦batching

```ts
const testAtom = atom('');
testAtom.set('1');
testAtom.set('2');
testAtom.set('3');
testAtom.set(prev => prev.repeat(2));
```

The first `set` of a tick notifies subscribers immediately with the value at that moment (`'1'`); further `set` calls of the same tick do not notify again, and the localStorage write is deferred to a microtask that stores the last value of the tick (`'3'`). React components still end up with the final value because `useSyncExternalStore` re-reads `get()` on re-render.

## ⚙️atom options

The second argument of `atom()` can be passed as an options object.

### storageKey

```ts
const themeAtom = atom('light', { storageKey: 'app:theme' });
```

The key used to persist the value; the string form is its shorthand.

### warnOnDuplicateStorageKey

```ts
const dupAtom = atom(0, { storageKey: 'dup:key', warnOnDuplicateStorageKey: false });
```

Defaults to `true` and warns in the console with `'Duplicate Atom key'`.

### zipValue / unzipValue

On save the library calls `zipValue`, wraps the result in a one-element array, and persists it with `JSON.stringify` under the prefixed key. On read it runs `JSON.parse` and passes `parsed[0]` to `unzipValue`. So the full chain is: value → `zipValue` → `JSON.stringify` → localStorage string → `JSON.parse` → `unzipValue` → value.

Because `JSON.stringify` is the final step, `zipValue` MUST return JSON-serializable data: plain objects, arrays, strings, numbers, booleans, and null. Values JSON cannot represent are silently mangled or throw:

- `Date` becomes an ISO string and is not revived automatically — you get a string back unless your `unzipValue` restores it.
- Class instances lose their prototype and methods; only own enumerable fields survive.
- `undefined`, functions, and symbols are dropped from objects and become `null` in arrays.
- `NaN` and `Infinity` become `null`.
- Cyclic structures throw.
- `Set`, `Map`, and typed arrays do not survive plain JSON at all and need explicit conversion.

Defaults are chosen by the runtime type of the initial value:

- Initial value is a `Set`: the default `zipValue` is `val => Array.from(val)` and the default `unzipValue` is `arr => new Set(arr)`.
- Initial value is a `Map`: the default `zipValue` converts it to an array of `[key, value]` entry pairs and the default `unzipValue` is `entries => new Map(entries)`.
- Anything else: both are identity (`val => val`), so the value is stored as-is.

The default `zipValue` checks the type of every value being saved and throws if the value is not an instance of the initial value's type — for example, setting a plain array into a `Set` atom throws. A `Set` holding `1` persists as `'[[1]]'`, and a `Map` persists as an array of pairs such as `'[[["a",1]]]'`.

```ts
const setAtom = atom(new Set<number>([1]), 'set:numbers');
const mapAtom = atom(new Map<string, number>(), 'map:scores');
const plainAtom = atom({ theme: 'dark' }, 'ui:settings');

setAtom.do.add(2);
```

`setAtom` persists as `[[1,2]]` and revives as a real `Set` automatically. `mapAtom` persists as an array of `[key, value]` pairs. `plainAtom` is stored as-is, because plain objects are already JSON-serializable.

Use a custom pair whenever the value contains `Date`, class instances, typed arrays, `NaN`/`Infinity`, `undefined`, functions, or anything cyclic. Plain objects, arrays, strings, numbers, booleans, and null need no conversion.

```ts
type Session = { user: string; lastSeen: Date };

const sessionAtom = atom<Session>({ user: 'ann', lastSeen: new Date(0) }, {
  storageKey: 'session:data',
  zipValue: value => ({ user: value.user, lastSeen: value.lastSeen.toISOString() }),
  unzipValue: packed => ({ user: packed.user, lastSeen: new Date(packed.lastSeen) }),
});
```

Without the custom pair the `Date` would come back as an ISO string, not a `Date` instance.

```ts
class Money {
  constructor(public cents: number) {}
  format() {
    return `$${(this.cents / 100).toFixed(2)}`;
  }
}

const priceAtom = atom(new Money(1099), {
  storageKey: 'shop:price',
  zipValue: value => ({ cents: value.cents }),
  unzipValue: packed => new Money(packed.cents),
});
```

`zipValue` flattens the instance to plain data and `unzipValue` rebuilds it with its prototype and methods. A plain `JSON.stringify` of a class instance keeps the fields but loses the prototype, so methods would be gone on the next load.

If the stored string is not valid JSON on read, the atom falls back to the initial value and logs a console warning.

### exp

```ts
const sessionAtom = atom('', {
  storageKey: 'session:value',
  exp: () => new Date(Date.now() + 2 * 1000),
});
```

Sets the value's lifetime. The value is stored as `[value, {"exp": <unixSeconds>}]`. When it expires, the atom resets and the key is removed.

### map

```ts
const filteredNumAtom = atom(0, {
  do: () => ({}),
  map: (val, prev) => (val >= 10 && val < 20 ? val : prev),
});
```

Transforms or validates every new value; return `prevValue` to reject the change.

### do

```ts
const counterAtom = atom(0, {
  do: (set, get, self, setDeferred) => ({
    incrementBy: (delta: number) => set(get() + delta),
  }),
});
```

Declares custom actions. Details below.

## 🛠️do actions

Built-in actions are chosen automatically by the initial value's type.

### number

```ts
const counterAtom = atom(0);
counterAtom.do.increment();
counterAtom.do.increment(-3);
```

`increment(delta?)` adds `1` by default, and `increment(-3)` decrements by `3`.

### boolean

```ts
const isOpenAtom = atom(false);
isOpenAtom.do.toggle();
```

`toggle()` flips the value.

### array

```ts
const listAtom = atom<string[]>([]);
listAtom.do.push('a', 'b');
listAtom.do.unshift('z');
listAtom.do.update(list => {
  list.reverse();
});
listAtom.do.filter();
listAtom.do.add('only-if-absent');
listAtom.do.removeFirst('a');
listAtom.do.toggle('b', true);
```

Available are `push`, `unshift`, `update(updater)` with immer-style mutations, plus `filter(filter?)` which drops falsy values by default, `add(value)` which only adds an absent value, `removeFirst(value)` and `toggle(value, isAddToStart?)`.

Immer keeps structural sharing: untouched branches keep reference identity.

```ts
const listAtom = atom([{ nums: [1, 2, 3] }, { nums: [4, 5] }]);

listAtom.do.update(list => {
  list[0].nums.reverse();
});
```

### object

```ts
const userAtom = atom({ name: 'Ann', age: 20 });
userAtom.do.setPartial({ age: 21 });
userAtom.do.update(user => {
  user.age += 1;
});
userAtom.do.setDeepPartial('name', 'Bob', { name: '' });
```

`setPartial(partial | fn)` performs a shallow merge, `update(updater)` works through immer, and `setDeepPartial` updates a nested path (deprecated).

Two immer behaviors matter for `update` on arrays and objects. Immer's default `produce` deep-freezes the state it returns, so after the first `do.update` mutating an atom's value in place throws in development; always change state through `do.*` or `set`. Values immer cannot draft, such as class instances without the `[immerable]` symbol, pass through the recipe as-is: mutating them inside the recipe mutates the base value in place, and `update` then applies nothing because the new value is reference-equal to the previous one.

### set

```ts
const tagsAtom = atom(new Set<string>());
tagsAtom.do.add('react');
tagsAtom.do.delete('react');
tagsAtom.do.toggle('typescript');
tagsAtom.do.clear();
```

All operations are immutable and create a new `Set`.

### map

```ts
const scoresAtom = atom(new Map<string, number>());
scoresAtom.do.setValue('ann', 10);
scoresAtom.do.setIfNo('bob', 5);
scoresAtom.do.delete('ann');
scoresAtom.do.toggle('bob', 7);
scoresAtom.do.clear();
```

Available are `setValue(key, value)`, `setIfNo(key, value)`, `delete(key)`, `toggle(key, value)` and `clear`, all immutable.

## 🧑‍💻custom do actions

```ts
const testAtom = atom(new Set<number>(), {
  do: set => ({
    add12num: () => set(prev => new Set(prev).add(12)),
  }),
});

testAtom.do.add12num();
```

Custom actions receive `(set, get, self, setDeferred)` and use lazy getters, so they never go stale. Built-in actions take precedence over same-named custom ones. Custom actions can be combined with `storageKey` in the same options object.

```ts
const todoAtom = atom((): string[] => [], {
  storageKey: 'todo:list',
  do: (_set, _get, self) => ({
    addTodo: (todo: string) => self.do.push(todo),
  }),
});
```

## 🕳️setdeeppartial

```ts
const stateAtom = atom({ a: { b: [{ d: 8 }] } });

stateAtom.do.setDeepPartial('a.b.0.d', 123, { a: { b: [{}] } });
stateAtom.do.setDeepPartial('a+b+0+d', 123, null, '+');
```

Creates intermediate objects and arrays as needed, and numeric segments address array indices. `donor` is an optional typed template for TS inference; it may be `null`, but then an invalid path throws. The value may be an updater function. This action is deprecated; prefer `do.update` (immer) for nested changes or `do.setPartial` for shallow changes.

## 🔒security levels

`securifyKeyLevel` and `securifyValueLevel` accept values from `0` to `3` and are set per atom in options or globally in `configureAtomaric`. Level `1` is base64 of encoded JSON. Level `2` adds letter-case shuffling. Level `3` adds another base64 pass. Secured values are stored under the ``atom`s\`` prefix. Keys are auto-migrated between plain and secured forms on init. This is obfuscation, not cryptography.

```ts
const tokenAtom = atom('', {
  storageKey: 'auth:token',
  securifyKeyLevel: 2,
  securifyValueLevel: 2,
});
```

## 🩺faq / gotchas

- A key requires a colon — this is enforced at the TypeScript type level.
- `set` compares by identity, so change objects through `do.update`.
- Saving a value equal to the initial one deletes the storage key.
- Invalid JSON in storage falls back to the initial value with a console warning.
- SSR is not supported: the library touches `window`, and `localStorage` is accessed only when `AtomaricLocalStorage` is instantiated, that is inside `configureAtomaric`, not at import time.
