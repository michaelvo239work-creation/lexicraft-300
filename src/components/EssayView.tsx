import { useEffect, useRef, useState } from 'react';
import type { PreparedEssay } from '../lib/essay';
import { CATEGORY_META } from '../types';

interface Props {
  prepared: PreparedEssay;
  /** Index of the word the learner is about to type (tokens.length when finished). */
  cursor: number;
  /** Sentence id currently blurred (Ghost mode), or -1. */
  blurSent: number;
  /** Mark the current word and dim finished ones (Shadow mode). */
  trackCursor: boolean;
}

interface PopState {
  hl: number;
  rect: DOMRect;
}

const POP_W = 300;

export default function EssayView({ prepared, cursor, blurSent, trackCursor }: Props) {
  const { paras, highlights, sentHasHl, essay } = prepared;
  const [hover, setHover] = useState<PopState | null>(null);
  const [pinned, setPinned] = useState<PopState | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  // Keep the word being typed in view.
  useEffect(() => {
    const el = rootRef.current?.querySelector<HTMLElement>('.w-cur');
    el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [cursor]);

  // Close popovers on Escape, outside click, or any scroll.
  useEffect(() => {
    const clear = () => {
      setHover(null);
      setPinned(null);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && clear();
    const onDown = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest?.('.hl, .popover')) setPinned(null);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onDown);
    window.addEventListener('scroll', clear, true);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('scroll', clear, true);
    };
  }, []);

  const pop = pinned ?? hover;
  const popHl = pop ? highlights[pop.hl] : null;

  return (
    <div className="essay" ref={rootRef}>
      <h2 className="essay-title">{essay.title}</h2>
      {essay.paragraphs.map((_, pi) => (
        <p key={pi} className="essay-p">
          {paras[pi].segs.map((s, si) => {
            const cls = ['seg'];
            if (sentHasHl[s.sent]) cls.push('sent-hl');
            if (s.hl >= 0) cls.push('hl', `hl-${highlights[s.hl].category}`);
            if (trackCursor && s.tok >= 0) {
              if (s.tok < cursor) cls.push('w-done');
              else if (s.tok === cursor) cls.push('w-cur');
            }
            const blurred = s.sent === blurSent;
            if (blurred) cls.push('blurred');
            return (
              <span
                key={si}
                className={cls.join(' ')}
                onMouseEnter={
                  s.hl >= 0 && !blurred
                    ? (e) => setHover({ hl: s.hl, rect: e.currentTarget.getBoundingClientRect() })
                    : undefined
                }
                onMouseLeave={s.hl >= 0 ? () => setHover(null) : undefined}
                onClick={
                  s.hl >= 0 && !blurred
                    ? (e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        setPinned((p) => (p?.hl === s.hl ? null : { hl: s.hl, rect }));
                      }
                    : undefined
                }
              >
                {s.text}
              </span>
            );
          })}
        </p>
      ))}

      {pop && popHl && <Popover hl={popHl} rect={pop.rect} pinned={!!pinned} />}
    </div>
  );
}

function Popover({
  hl,
  rect,
  pinned,
}: {
  hl: { phrase: string; category: keyof typeof CATEGORY_META; meaning: string; usage_tip: string };
  rect: DOMRect;
  pinned: boolean;
}) {
  const left = Math.max(8, Math.min(rect.left, window.innerWidth - POP_W - 8));
  const flip = rect.bottom + 190 > window.innerHeight;
  const style: React.CSSProperties = flip
    ? { left, top: rect.top - 8, width: POP_W, transform: 'translateY(-100%)' }
    : { left, top: rect.bottom + 8, width: POP_W };
  return (
    <div className={`popover pop-${hl.category}`} style={style} role="tooltip">
      <div className="pop-cat">
        <span className="dot" />
        {CATEGORY_META[hl.category].label}
        {pinned && <span className="pop-pin">pinned</span>}
      </div>
      <div className="pop-phrase">{hl.phrase}</div>
      <p className="pop-meaning">{hl.meaning || 'No definition provided.'}</p>
      {hl.usage_tip && <p className="pop-tip">{hl.usage_tip}</p>}
    </div>
  );
}
