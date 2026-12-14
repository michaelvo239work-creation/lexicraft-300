import type { Essay } from '../types';
import ClozeQuiz from './ClozeQuiz';
import { ReferenceContent } from './ReferencePanel';

/** Vocabulary and grammar from one essay, followed by a fill-in-the-blank self-test. */
export default function StudySheet({ essay, onCloze }: { essay: Essay; onCloze: (score: number, total: number) => void }) {
  return (
    <div className="study">
      <div className="card">
        <ReferenceContent essay={essay} />
      </div>
      <h2 className="study-h">Cloze self-test</h2>
      <p className="muted small-text">Fill each gap with the phrase from the essay. The clues give the meaning.</p>
      <ClozeQuiz essay={essay} onResult={onCloze} />
    </div>
  );
}
