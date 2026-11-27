import { useSyncExternalStore } from 'react';
import { produce } from 'immer';
import {
  atom as atomType,
  configureAtomaric as configureAtomaricType,
  useAtomDo as useAtomDoType,
  useAtomGet as useAtomGetType,
  useAtomSetDeferred as useAtomSetDeferredType,
  useAtomSet as useAtomSetType,
  useAtom as useAtomType,
  useAtomValue as useAtomValueType,
} from '../types';
import { Atom, initExpWatcher } from './class';

let useSyncExtStore = (() => {
  throw 'call configureAtomaric() before all!';
}) as typeof useSyncExternalStore;

export let immerProduce = (() => {
  throw 'call configureAtomaric() before all!';
}) as typeof produce;

export const configuredOptions: Partial<Parameters<typeof configureAtomaricType>[0]> = {};

export const configureAtomaric: typeof configureAtomaricType = options => {
  configuredOptions.useSyncExternalStore = useSyncExtStore = options.useSyncExternalStore;
  configuredOptions.produce = immerProduce = options.produce;
  configuredOptions.keyPathSeparator = options.keyPathSeparator;
  configuredOptions.securifyKeyLevel = options.securifyKeyLevel;
  configuredOptions.securifyValueLevel = options.securifyValueLevel;
  configuredOptions.storage = options.storage;
  initExpWatcher(options.storage);
};

export const useAtomValue: typeof useAtomValueType = atom => {
  return useSyncExtStore(atom.subscribe, atom.get);
};

export const useAtomSet: typeof useAtomSetType = atom => atom.set;
export const useAtomSetDeferred: typeof useAtomSetDeferredType = atom => atom.setDeferred;
export const useAtomGet: typeof useAtomGetType = atom => atom.get;
export const useAtomDo: typeof useAtomDoType = atom => atom.do;

export const useAtom: typeof useAtomType = atom => [useAtomValue(atom), useAtomSet(atom)];

export const atom: typeof atomType = (value, storageKeyOrOptions) => new Atom(value, storageKeyOrOptions);
