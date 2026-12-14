/**
 * Word-by-word typing engine.
 *
 * `typed` is the single source of truth. Every completed word in it is guaranteed correct,
 * because a separator (space / Enter) is only accepted when the word being typed matches
 * the target exactly. Backspace may go back across words freely.
 */

export interface TargetToken {
  text: string;
  paraStart: boolean;
}

export function parseTyped(typed: string): { committed: number; partial: string } {
  const words = typed.match(/\S+/g) ?? [];
  const endsWithSpace = /\s$/.test(typed);
  return {
    committed: endsWithSpace ? words.length : Math.max(0, words.length - 1),
    partial: endsWithSpace ? '' : (words[words.length - 1] ?? ''),
  };
}

export interface InputResult {
  typed: string;
  /** Keystrokes that were inserted (not deletions). */
  keys: number;
  /** Keystrokes that were wrong (typo, or a separator pressed on a wrong word). */
  errors: number;
  /** A separator was refused because the current word is wrong/incomplete. */
  blocked: boolean;
}

export function applyInput(prev: string, nextRaw: string, tokens: TargetToken[]): InputResult {
  const unchanged: InputResult = { typed: prev, keys: 0, errors: 0, blocked: false };
  const next = nextRaw.replace(/\r\n?/g, '\n').replace(/^\s+/, '');
  if (next === prev) return unchanged;

  // Deletion at the end (Backspace, Ctrl+Backspace, selection delete)
  if (prev.startsWith(next)) {
    // Removing part of a separator removes the whole separator.
    return { ...unchanged, typed: next.replace(/\s+$/, '') };
  }
  // Edits anywhere except the end are ignored (keeps the invariant simple).
  if (!next.startsWith(prev)) return unchanged;

  const added = next.slice(prev.length);
  let cur = prev;
  let keys = 0;
  let errors = 0;
  let blocked = false;

  for (const ch of added) {
    const { committed, partial } = parseTyped(cur);
    if (committed >= tokens.length) break; // essay complete
    const target = tokens[committed].text;

    if (/\s/.test(ch)) {
      if (partial === '') continue; // repeated separators are ignored
      keys++;
      if (partial === target) {
        cur += tokens[committed + 1]?.paraStart ? '\n\n' : ' ';
      } else {
        errors++;
        blocked = true;
      }
    } else {
      if (partial.length >= target.length + 8) continue; // stop runaway typing
      // Em dashes are not on most keyboards: "-" (or "--") types one.
      if (ch === '-' && partial.endsWith('—') && target[partial.length] !== '-') continue;
      const typedChar = ch === '-' && target[partial.length] === '—' ? '—' : ch;
      keys++;
      cur += typedChar;
      if (!target.startsWith(partial + typedChar)) errors++;
    }
  }
  return { typed: cur, keys, errors, blocked };
}

export function isComplete(typed: string, tokens: TargetToken[]): boolean {
  if (tokens.length === 0) return false;
  const { committed, partial } = parseTyped(typed);
  return committed >= tokens.length || (committed === tokens.length - 1 && partial === tokens[tokens.length - 1].text);
}
