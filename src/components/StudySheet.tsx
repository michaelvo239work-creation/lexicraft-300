import type { Essay } from '../types';
import ClozeQuiz from './ClozeQuiz';
import { ReferenceContent } from './ReferencePanel';
import { downloadText } from '../lib/csv';
import { toEssayJson, vocabularyAnki, vocabularyCsv, vocabularyOf } from '../lib/vocabExport';

const fileName = (title: string) => title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'essay';

/** Vocabulary and grammar from one essay, followed by a fill-in-the-blank self-test. */
export default function StudySheet({ essay, onCloze }: { essay: Essay; onCloze: (score: number, total: number) => void }) {
  return (
    <div className="study">
      <div className="card">
        <div className="row export-row">
          <button className="btn small" onClick={() => downloadText(`${fileName(essay.title)}-vocab.csv`, vocabularyCsv(vocabularyOf(essay).map((v) => ({ ...v, essay: essay.title }))))}>
            Vocabulary CSV
          </button>
          <button className="btn small" onClick={() => downloadText(`${fileName(essay.title)}-anki.txt`, vocabularyAnki(vocabularyOf(essay)), 'text/plain;charset=utf-8')}>
            Anki file
          </button>
          <button className="btn small" onClick={() => downloadText(`${fileName(essay.title)}.json`, toEssayJson(essay), 'application/json;charset=utf-8')}>
            Essay JSON
          </button>
        </div>
        <ReferenceContent essay={essay} />
      </div>
      <h2 className="study-h">Cloze self-test</h2>
      <p className="muted small-text">Fill each gap with the phrase from the essay. The clues give the meaning.</p>
      <ClozeQuiz essay={essay} onResult={onCloze} />
    </div>
  );
}
