import { useState, type FormEvent } from 'react';
import { MIN_KEY_LENGTH, newSyncKey } from '../lib/cloud';
import type { SyncStatus } from '../lib/useSync';

interface Props {
  status: SyncStatus;
  syncKey: string;
  account: string;
  onUseKey: (key: string, bringLocal: boolean) => Promise<void>;
  onSignIn: (action: 'login' | 'register', username: string, password: string, bringLocal: boolean) => Promise<void>;
  onSignOut: () => Promise<void>;
}

const LABEL: Record<SyncStatus, string> = { off: 'This device only', syncing: 'Syncing…', synced: 'Synced', error: 'Offline, retrying' };

export default function AccountMenu({ status, syncKey, account, onUseKey, onSignIn, onSignOut }: Props) {
  const [open, setOpen] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [value, setValue] = useState('');
  const [bring, setBring] = useState(true);
  const [reveal, setReveal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function run(task: () => Promise<void>, done: string) {
    setBusy(true);
    setMessage('Please wait…');
    try {
      await task();
      setPassword('');
      setValue('');
      setMessage(done);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  }

  const signIn = (action: 'login' | 'register') =>
    run(() => onSignIn(action, username.trim(), password, bring), action === 'register' ? 'Account created.' : 'Logged in.');

  function submitLogin(e: FormEvent) {
    e.preventDefault();
    void signIn('login');
  }

  function submitKey(e: FormEvent) {
    e.preventDefault();
    const next = value.trim();
    if (next.length < MIN_KEY_LENGTH || next.length > 128) {
      setMessage(`Use ${MIN_KEY_LENGTH} to 128 characters.`);
      return;
    }
    void run(() => onUseKey(next, bring), 'Now using that key.');
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(syncKey);
      setMessage('Key copied.');
    } catch {
      setReveal(true);
      setMessage('Copy the key shown above.');
    }
  }

  const ready = Boolean(username.trim() && password) && !busy;

  return (
    <div className="sync-menu">
      <button className={`cloud-badge ${status}`} onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        {account || 'Log in'} · {LABEL[status]}
      </button>
      {open && (
        <div className="sync-pop card">
          {account ? (
            <>
              <p>
                Signed in as <strong>{account}</strong>. Log in with the same name on any device to get your essays and sources.
              </p>
              <div className="row">
                <button className="btn small" disabled={busy} onClick={() => void run(onSignOut, 'Logged out. This device was cleared.')}>
                  Log out
                </button>
                <button className="btn small ghost" onClick={() => setOpen(false)}>
                  Close
                </button>
              </div>
              <p className="small-text muted">Logging out removes the essays from this device. They stay in your account.</p>
            </>
          ) : (
            <>
              <p className="small-text muted">Log in to keep your essays and sources on every device.</p>
              <form onSubmit={submitLogin}>
                <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Account name" aria-label="Account name" name="username" autoComplete="username" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
                <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" aria-label="Password" name="password" autoComplete="current-password" />
                <label className="check small-text">
                  <input type="checkbox" checked={bring} onChange={(e) => setBring(e.target.checked)} /> Add this device's essays to the account
                </label>
                <div className="row">
                  <button className="btn primary small" type="submit" disabled={!ready}>
                    Log in
                  </button>
                  <button className="btn small" type="button" disabled={!ready} onClick={() => void signIn('register')}>
                    Create account
                  </button>
                  <button className="btn small ghost" type="button" onClick={() => setOpen(false)}>
                    Close
                  </button>
                </div>
              </form>
              <details>
                <summary className="small-text muted">Advanced: sync key</summary>
                <div className="sync-current">
                  <code>{reveal ? syncKey : '•'.repeat(12)}</code>
                  <button className="btn small" onClick={() => setReveal((r) => !r)}>
                    {reveal ? 'Hide' : 'Show'}
                  </button>
                  <button className="btn small" onClick={copy}>
                    Copy
                  </button>
                </div>
                <form onSubmit={submitKey}>
                  <input value={value} onChange={(e) => setValue(e.target.value)} placeholder="Enter a key from another device" aria-label="Sync key" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
                  <div className="row">
                    <button className="btn small" type="submit" disabled={!value.trim() || busy}>
                      Use this key
                    </button>
                    <button className="btn small ghost" type="button" onClick={() => setValue(newSyncKey())}>
                      Generate new
                    </button>
                  </div>
                </form>
              </details>
            </>
          )}
          {status === 'off' && <p className="small-text muted">No cloud storage on this server: everything stays in this browser.</p>}
          {message && <p className="small-text" role="status">{message}</p>}
        </div>
      )}
    </div>
  );
}
