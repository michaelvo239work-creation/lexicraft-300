import { useEffect, useRef, useState } from 'react';
import { parseTyped, type TargetToken } from '../lib/typing';

interface Props {
  typed: string;
  tokens: TargetToken[];
  disabled: boolean;
  /** Increments each time a separator is refused, to replay the shake animation. */
  flash: number;
  onChange: (value: string) => void;
}

/**
 * The learner sees our own rendering of what they typed (green = correct word, red = typo)
 * while a transparent textarea on top receives the real input. This gives colour control and
 * still works with mobile keyboards.
 */
export default function TypingBox({ typed, tokens, disabled, flash, onChange }: Props) {
  const taRef = useRef<HTMLTextAreaElement>(null);
  const viewRef = useRef<HTMLDivElement>(null);
  const [focused, setFocused] = useState(false);
  const { committed, partial } = parseTyped(typed);
  const target = tokens[committed]?.text ?? '';
  const partialBad = partial !== '' && !target.startsWith(partial);

  useEffect(() => {
    if (!disabled) taRef.current?.focus();
  }, [disabled]);

  useEffect(() => {
    const v = viewRef.current;
    if (v) v.scrollTop = v.scrollHeight;
  }, [typed]);

  // Little shake when a separator is refused because the current word is wrong.
  useEffect(() => {
    if (flash > 0) {
      viewRef.current?.animate(
        [{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(0)' }],
        { duration: 180 },
      );
    }
  }, [flash]);

  const parts = typed.split(/(\s+)/).filter((p) => p !== '');
  let wi = 0;

  const toEnd = () => {
    const ta = taRef.current;
    if (ta) ta.setSelectionRange(ta.value.length, ta.value.length);
  };

  return (
    <div
      className={`typing ${focused ? 'is-focused' : ''} ${disabled ? 'is-done' : ''}`}
      onMouseDown={(e) => {
        e.preventDefault();
        taRef.current?.focus();
        toEnd();
      }}
    >
      <div className="typing-view" ref={viewRef}>
        {typed === '' && <span className="typing-placeholder">Start typing the essay here, word for word…</span>}
        {parts.map((p, i) => {
          if (/^\s+$/.test(p)) return <span key={i}>{p}</span>;
          const idx = wi++;
          const cls = idx < committed ? 'tw-ok' : partialBad ? 'tw-bad' : 'tw-cur';
          return (
            <span key={i} className={cls}>
              {p}
            </span>
          );
        })}
        {!disabled && <span className="caret" />}
      </div>
      <textarea
        ref={taRef}
        className="typing-input"
        value={typed}
        disabled={disabled}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
        aria-label="Type the essay here"
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => {
          setFocused(true);
          toEnd();
        }}
        onBlur={() => setFocused(false)}
        onPaste={(e) => e.preventDefault()}
        onDrop={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if (['ArrowLeft', 'ArrowUp', 'Home', 'PageUp'].includes(e.key)) e.preventDefault();
        }}
      />
    </div>
  );
}
