import type { Essay } from '../types';
import { CATEGORY_META } from '../types';
import { patternsFor } from '../lib/patterns';

/** Every collocation and grammar frame in one essay. Used in the workspace and the study sheet. */
export function ReferenceContent({ essay }: { essay: Essay }) {
  const highlights = essay.paragraphs.flatMap((p) => p.highlights);
  const patterns = patternsFor(essay);
  return (
    <div className="ref-grid">
      <section>
        <h3 className="side-h">Vocabulary ({highlights.length})</h3>
        <ul className="ref-list">
          {highlights.map((h, i) => (
            <li key={i} className={`hl-${h.category}`}>
              <span className="learned-phrase">{h.phrase}</span>
              <span className="learned-cat">
                {[CATEGORY_META[h.category].label, h.lemma && h.lemma.toLowerCase() !== h.phrase.toLowerCase() ? `base: ${h.lemma}` : '', h.cefr_level, h.source_bank]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
              <span>{h.meaning}</span>
              {h.usage_tip && <span className="muted small-text">{h.usage_tip}</span>}
              {h.example && <span className="ref-example">“{h.example}”</span>}
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h3 className="side-h">Core writing verbs &amp; patterns ({patterns.length})</h3>
        {patterns.length === 0 ? (
          <p className="muted small-text">No patterns for this essay.</p>
        ) : (
          <ul className="ref-list">
            {patterns.map((g, i) => (
              <li key={i} className="grammar">
                <span className="learned-phrase">{g.pattern}</span>
                <span className="ref-example">“{g.example_from_essay}”</span>
                <span>{g.explanation}</span>
                <span className="muted small-text">{g.how_to_use}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function ReferencePanel({ essay }: { essay: Essay }) {
  return (
    <details className="ref-panel">
      <summary>Vocabulary &amp; Grammar Reference</summary>
      <ReferenceContent essay={essay} />
    </details>
  );
}
