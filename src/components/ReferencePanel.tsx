import type { Essay } from '../types';
import { CATEGORY_META } from '../types';

/** Every collocation and grammar frame in one essay. Used in the workspace and the study sheet. */
export function ReferenceContent({ essay }: { essay: Essay }) {
  const highlights = essay.paragraphs.flatMap((p) => p.highlights);
  return (
    <div className="ref-grid">
      <section>
        <h3 className="side-h">Vocabulary ({highlights.length})</h3>
        <ul className="ref-list">
          {highlights.map((h, i) => (
            <li key={i} className={`hl-${h.category}`}>
              <span className="learned-phrase">{h.phrase}</span>
              <span className="learned-cat">{CATEGORY_META[h.category].label}</span>
              <span>{h.meaning}</span>
              {h.usage_tip && <span className="muted small-text">{h.usage_tip}</span>}
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h3 className="side-h">Grammar structures ({essay.grammar_structures.length})</h3>
        {essay.grammar_structures.length === 0 ? (
          <p className="muted small-text">This essay was saved before grammar notes existed. Generate a new one to get them.</p>
        ) : (
          <ul className="ref-list">
            {essay.grammar_structures.map((g, i) => (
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
