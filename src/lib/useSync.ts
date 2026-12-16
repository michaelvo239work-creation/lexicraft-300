import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppData } from '../types';
import { mergeState } from '../../shared/merge.mjs';
import { getApiStatus } from './api';
import { authenticate, getAccount, getSyncKey, hasCustomKey, newSyncKey, pullState, pushState, setAccount, setSyncKey } from './cloud';
import { cleanData, emptyData, forgetOldCopies, loadData, saveData } from './storage';

export type SyncStatus = 'off' | 'syncing' | 'synced' | 'error';

const DIRTY = 'lexicraft300.sync.dirty';
const SYNCED_WITH = 'lexicraft300.sync.with';

const read = (k: string) => {
  try {
    return localStorage.getItem(k) ?? '';
  } catch {
    return '';
  }
};
const write = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* ignore */
  }
};

const fingerprint = (d: AppData) =>
  [
    ...[d.sources, d.history].map((list) => list.map((x) => `${x.id}@${x.updatedAt}`).sort().join()),
    Object.entries(d.toolkit ?? {}).map(([kind, s]) => `${kind}@${s?.updatedAt}`).sort().join(),
  ].join('|');

/**
 * Owns the app data. Local first: every change is cached at once and pushed shortly after.
 * The server merges, and the result is merged again here, unless the user changed something meanwhile.
 */
export function useSync() {
  const [data, setData] = useState<AppData>(() => loadData());
  const [status, setStatus] = useState<SyncStatus>('off');
  const [key, setKeyState] = useState(() => getSyncKey());
  const [account, setAccountState] = useState(() => getAccount());
  const dataRef = useRef(data);
  const version = useRef(0);
  const cloud = useRef<boolean | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const timer = useRef<number | undefined>(undefined);
  const syncRef = useRef<() => Promise<void>>(async () => {});

  const apply = useCallback((next: AppData) => {
    dataRef.current = next;
    setData(next);
    saveData(next);
  }, []);

  const schedule = useCallback((ms: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void syncRef.current(), ms);
  }, []);

  /** One request at a time, so an older copy can never land after a newer one. */
  const sync = useCallback(() => {
    queue.current = queue.current.then(async () => {
      if (cloud.current === null) {
        const health = await getApiStatus();
        if (!health) {
          setStatus('error');
          schedule(15_000);
          return;
        }
        cloud.current = Boolean(health.cloud);
        if (health.defaultKey && !hasCustomKey()) {
          setSyncKey(health.defaultKey, false);
          setKeyState(health.defaultKey);
        }
      }
      if (!cloud.current) return; // local dev: no KV

      const k = getSyncKey();
      // Push if this device has unsent changes, or has never been merged with this key.
      const push = read(DIRTY) === '1' || read(SYNCED_WITH) !== k;
      const startVersion = version.current;
      setStatus('syncing');
      const remote = push ? await pushState(dataRef.current) : await pullState();
      if (k !== getSyncKey()) return; // key changed mid-flight: the next run handles it
      if (!remote) {
        setStatus('error');
        schedule(10_000);
        return;
      }
      if (version.current !== startVersion) {
        schedule(300); // edited while waiting: send again, keep local for now
        return;
      }
      // Merge instead of replacing: KV can serve an older copy for up to a minute.
      const merged = mergeState(dataRef.current, remote);
      apply(cleanData(merged));
      // Anything the server copy lacks goes up again on the next sync.
      write(DIRTY, fingerprint(merged) === fingerprint(remote) ? '' : '1');
      write(SYNCED_WITH, k);
      setStatus('synced');
    });
    return queue.current;
  }, [apply, schedule]);
  syncRef.current = sync;

  const change = useCallback(
    (fn: (d: AppData) => AppData) => {
      const next = fn(dataRef.current);
      if (next === dataRef.current) return;
      version.current += 1;
      write(DIRTY, '1');
      apply(next);
      schedule(800);
    },
    [apply, schedule],
  );

  /** Switch to another sync key; `bringLocal` merges this device's essays and sources into it. */
  const changeKey = useCallback(
    async (nextKey: string, bringLocal: boolean) => {
      await sync(); // flush pending changes to the old key first
      setSyncKey(nextKey, true);
      setKeyState(nextKey);
      version.current += 1;
      write(SYNCED_WITH, '');
      if (!bringLocal) apply(emptyData());
      await sync();
    },
    [apply, sync],
  );

  const signIn = useCallback(
    async (action: 'login' | 'register', username: string, password: string, bringLocal: boolean) => {
      const result = await authenticate(action, username, password);
      await changeKey(result.syncKey, bringLocal);
      setAccount(result.username);
      setAccountState(result.username);
    },
    [changeKey],
  );

  /** Leaves nothing of the account on this device. Refused while there are unsent changes. */
  const signOut = useCallback(async () => {
    await sync();
    if (read(DIRTY) === '1') throw new Error('Some changes are not saved to the account yet. Go online and try again.');
    await changeKey(newSyncKey(), false);
    forgetOldCopies();
    setAccount('');
    setAccountState('');
  }, [changeKey, sync]);

  useEffect(() => {
    void sync();
    const wake = () => document.visibilityState === 'visible' && void sync();
    window.addEventListener('focus', wake);
    window.addEventListener('online', wake);
    document.addEventListener('visibilitychange', wake);
    return () => {
      window.removeEventListener('focus', wake);
      window.removeEventListener('online', wake);
      document.removeEventListener('visibilitychange', wake);
      window.clearTimeout(timer.current);
    };
  }, [sync]);

  return { data, change, status, syncKey: key, account, changeKey, signIn, signOut };
}
