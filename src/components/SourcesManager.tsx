import { useState, type FormEvent } from 'react';
import type { ConfiguredSource } from '../types';

interface Props {
  sources: ConfiguredSource[];
  onSave: (s: ConfiguredSource) => void;
  onDelete: (id: string) => void;
}

const BLANK = { name: '', url: '', category: '', type: 'url' as ConfiguredSource['type'] };
const CATEGORIES = ['Economy', 'Data Journalism', 'Tech', 'Strategy'];

export default function SourcesManager({ sources, onSave, onDelete }: Props) {
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState(BLANK);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const cancel = () => {
    setEditing(null);
    setForm(BLANK);
    setError('');
  };

  function submit(e: FormEvent) {
    e.preventDefault();
    const url = form.url.trim();
    if (!form.name.trim() || !/^https?:\/\/\S+\.\S+/i.test(url)) {
      setError('Give the source a name and a full http(s) link.');
      return;
    }
    onSave({
      id: editing ?? `src-${Date.now().toString(36)}`,
      name: form.name.trim(),
      url,
      category: form.category.trim() || 'General',
      type: form.type,
      updatedAt: '',
    });
    cancel();
  }

  return (
    <div className="sources-manager">
      <ul className="source-list">
        {sources.map((s) => (
          <li key={s.id}>
            <div className="source-info">
              <strong>{s.name}</strong>
              <span className="tag">{s.category}</span>
              <span className="tag">{s.type === 'rss' ? 'RSS Feed' : 'Direct URL'}</span>
              <span className="muted small-text source-url">{s.url}</span>
            </div>
            <div className="source-actions">
              <button
                className="btn small"
                onClick={() => {
                  setEditing(s.id);
                  setForm({ name: s.name, url: s.url, category: s.category, type: s.type });
                  setError('');
                }}
              >
                Edit
              </button>
              {confirmId === s.id ? (
                <button className="btn small danger" onClick={() => { onDelete(s.id); setConfirmId(null); if (editing === s.id) cancel(); }}>
                  Confirm delete
                </button>
              ) : (
                <button className="btn small ghost" onClick={() => setConfirmId(s.id)}>
                  Delete
                </button>
              )}
            </div>
          </li>
        ))}
        {sources.length === 0 && <li className="muted">No saved sources yet. Add one below.</li>}
      </ul>

      <form className="source-form" onSubmit={submit}>
        <h3 className="side-h">{editing ? 'Edit source' : 'Add a source'}</h3>
        <input placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} aria-label="Source name" />
        <input placeholder="https://…" type="url" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} aria-label="Source link" />
        <input placeholder="Category" list="source-categories" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} aria-label="Category" />
        <datalist id="source-categories">
          {[...new Set([...CATEGORIES, ...sources.map((s) => s.category)])].map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as ConfiguredSource['type'] })} aria-label="Type">
          <option value="url">Direct URL</option>
          <option value="rss">RSS Feed</option>
        </select>
        {error && <p className="notice err">{error}</p>}
        <div className="row">
          <button className="btn primary" type="submit">
            {editing ? 'Save changes' : 'Add source'}
          </button>
          {editing && (
            <button className="btn ghost" type="button" onClick={cancel}>
              Cancel
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
