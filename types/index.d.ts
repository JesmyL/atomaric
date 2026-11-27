/* eslint-disable @typescript-eslint/no-explicit-any */
import { useSyncExternalStore } from 'react';
import { produce } from 'immer';
import { IAtomArrayDoActions } from './do.classes.model/IArray';
import { IAtomBooleanDoActions } from './do.classes.model/IBoolean';
import { IAtomMapDoActions } from './do.classes.model/IMap';
import { IAtomNumberDoActions } from './do.classes.model/INumber';
import { IAtomObjectDoActions } from './do.classes.model/IObject';
import { IAtomSetDoActions } from './do.classes.model/ISet';
import { Path, PathValue, PathValueDonor } from './paths';

export type AtomSecureLevel = 0 | 1 | 2 | 3;

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface Register {}

export type ObjectActionsSetDeepPartialSeparator = Register extends {
  keyPathSeparator: infer Separator extends string;
}
  ? Separator
  : '.';

type Sunscriber<Value> = (value: Value) => void;

export type AtomStorageKey = `${string}${string}:${string}${string}`;

/** storage change event delivered to AtomaricStorage listen listeners */
export type AtomaricStorageEvent = {
  /** new stored value, null when the key was removed */
  newValue: string | null;
};

/** implement this contract to keep atom values in your own storage instead of localStorage */
export type AtomaricStorage = {
  /** save value by key, must overwrite an already existing value */
  set: (key: string, value: string) => void;
  /** read value by key, must return undefined when the key is absent */
  get: (key: string) => string | undefined;
  /** remove key, must do nothing when the key is absent */
  rem: (key: string) => void;
  /** check is the key present in storage */
  has: (key: string) => boolean;
  /** list every key currently present in storage */
  keys: () => string[];
  /** are all atom values of this storage unchangable from outside:
   * atoms restore their current value on external changes instead of applying them,
   * and atomaric calls protect for every used key
   */
  unchangable?: boolean;
  /**
   * subscribe on key changes made from outside of this storage instance
   * (other tabs/windows or scripts bypassing the storage methods);
   * listener must NOT be invoked for changes made via this storage own set/rem;
   * returns unsubscribe function
   */
  listen: (key: string, listener: (event: AtomaricStorageEvent) => void) => () => void;
  /**
   * forbid external modifications of the key (used when the storage `unchangable` is true):
   * same-tab set/rem attempts that bypass the storage methods must be silently ignored;
   * omit this member when your storage cannot block direct writes — unchangable atoms will still revert
   * external changes via listen, but bypassing writes will not be blocked
   */
  protect?: (key: string) => void;
};

export type AtomaricLocalStorageOptions = {
  /** listen localStorage changes between tabs/windows and protect unchangable values
   * **default: true**
   */
  listenStorageChanges?: boolean;
  /** make all atom values of this storage unchangable from outside: atoms restore their current value on external changes instead of applying them, and their keys are protected from external modifications
   * **default: false**
   */
  unchangable?: boolean;
};

/** default AtomaricStorage implementation on top of window.localStorage */
export declare class AtomaricLocalStorage implements AtomaricStorage {
  constructor(options?: AtomaricLocalStorageOptions);
  readonly unchangable: boolean;
  set(key: string, value: string): void;
  get(key: string): string | undefined;
  rem(key: string): void;
  has(key: string): boolean;
  keys(): string[];
  listen(key: string, listener: (event: AtomaricStorageEvent) => void): () => void;
  protect(key: string): void;
}

export type AtomOptions<Value, Actions extends Record<string, AnyFunc> = Record<string, AnyFunc>> = {
  /** **default: true** */
  warnOnDuplicateStorageKey?: boolean;

  /** zip Value to stringifiable value */
  zipValue?: (value: Value) => any;
  /** unzip stringifiable value to Value */
  unzipValue?: (packedValue: any) => Value;

  /** return value expire Date */
  exp?: (self: Atom<Value>, isValueWasStoraged: boolean) => Date;

  /** map setted value */
  map?: (newValue: Value, prevValue: Value) => Value;
} & (
  | {
      /** save in localStorage by this key */
      storageKey: AtomStorageKey;
      securifyKeyLevel?: AtomSecureLevel;
      securifyValueLevel?: AtomSecureLevel;
    }
  | {
      /** declare your custom actions */
      do: (
        set: AtomSetMethod<Value>,
        get: () => Value,
        self: Atom<Value>,
        setDeferred: AtomSetDeferredMethod<Value>,
      ) => Actions;
    }
);

export type AtomSetMethod<Value> = (value: Value | ((prev: Value) => Value), isPreventSave?: boolean) => void;
export type AtomSetDeferredMethod<Value> = (
  value: Value | ((prev: Value) => Value),
  debounceMs?: number,
  isPreventSave?: boolean,
  isInitInvoke?: boolean,
) => void;

export type AtomSubscribeMethod<Value> = (subscriber: Sunscriber<Value>) => () => void;

/** typed action setting a deep value by flat path
 * @deprecated use `update` (immer) or `setPartial` instead */
export type ObjectActionsSetDeepPartialDoAction<Value> = <
  ValuePath extends Path<Value, Sep>,
  Val extends PathValue<Value, Sep, ValuePath>,
  Sep extends string = ObjectActionsSetDeepPartialSeparator,
>(
  path: ValuePath,
  value: Val | ((value: Val) => Val),
  donor: PathValueDonor<Value, Sep, ValuePath> | null,
  separator?: Sep,
) => void;

export type DefaultActions<Value> =
  Value extends Set<infer Val>
    ? IAtomSetDoActions<Val>
    : Value extends Map<infer Key, infer Val>
      ? IAtomMapDoActions<Value, Key, Val>
      : Value extends boolean
        ? IAtomBooleanDoActions
        : Value extends (infer Val)[]
          ? IAtomArrayDoActions<Val>
          : Value extends number
            ? IAtomNumberDoActions
            : Value extends object
              ? IAtomObjectDoActions<Value>
              : object;

declare class Atom<Value, Actions extends Record<string, AnyFunc> = Record<string, AnyFunc>> {
  constructor(
    initialValue: Value | (() => Value),
    storageKeyOrOptions: StorageKeyOrOptions<Value, Actions> | undefined,
  );

  /** initial value */
  readonly initialValue: Value;
  /** get current value */
  readonly get: () => Value;
  /** set current value */
  readonly set: AtomSetMethod<Value>;
  /** set current value with debounce */
  readonly setDeferred: AtomSetDeferredMethod<Value>;
  /** set current value as default (initial) */
  readonly reset: () => void;
  /** subscribe on value changes */
  readonly subscribe: AtomSubscribeMethod<Value>;
  /** your custom actions */
  readonly do: Actions & DefaultActions<Value>;
  /** check is current value not changed */
  readonly isInitialValue: () => boolean;
}

export function useAtom<Value>(atom: Atom<Value>): [Value, AtomSetMethod<Value>];

/** observable atom value */
export function useAtomValue<Value>(atom: Atom<Value>): Value;

export function useAtomSet<Value>(atom: Atom<Value>): AtomSetMethod<Value>;
export function useAtomSetDeferred<Value>(atom: Atom<Value>): AtomSetDeferredMethod<Value>;
export function useAtomGet<Value>(atom: Atom<Value>): () => Value;

/** get your custom actions */
export function useAtomDo<Value, Actions extends Record<string, AnyFunc> = Record<string, AnyFunc>>(
  atom: Atom<Value, Actions>,
): Actions & DefaultActions<Value>;

export type StorageKeyOrOptions<Value, Actions extends Record<string, AnyFunc> = Record<string, AnyFunc>> =
  | AtomStorageKey
  | AtomOptions<Value, Actions>;

export function atom<Value, Actions extends Record<string, AnyFunc> = Record<string, AnyFunc>>(
  value: Value | (() => Value),
  storageKeyOrOptions?: StorageKeyOrOptions<Value, Actions>,
): Atom<Value, Actions>;

/** invoke this function before all atom usages */
export function configureAtomaric(options: {
  useSyncExternalStore: typeof useSyncExternalStore;
  produce: typeof produce;
  keyPathSeparator: ObjectActionsSetDeepPartialSeparator;
  securifyKeyLevel?: AtomSecureLevel;
  securifyValueLevel?: AtomSecureLevel;
  /** storage to keep atom values in, pass `new AtomaricLocalStorage()` or your own AtomaricStorage implementation */
  storage: AtomaricStorage;
}): void;
