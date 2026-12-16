import { useState } from 'react';
import type { Essay, Mode, SessionResult, Source, WritingAttempt } from '../types';
import PracticeStudio from './PracticeStudio';
import ChunkGame from './ChunkGame';
import StudySheet from './StudySheet';
import ReferencePanel from './ReferencePanel';
import SentenceLab from './SentenceLab';
import WritingStudio from './WritingStudio';

export type Task = 'typing' | 'chunk' | 'lab' | 'write' | 'review';

interface Props {
  essay: Essay;
  source: Source;
  initialTask: Task;
  initialMode: Mode;
  onComplete: (result: SessionResult) => void;
  onCloze: (score: number, total: number) => void;
  onGame: (firstTry: number, total: number, hard: boolean) => void;
  /** The learner's latest saved draft and feedback for this essay. */
  saved?: WritingAttempt;
  onWriting: (attempt: WritingAttempt) => void;
  onHistory: () => void;
  onNew: () => void;
}

const TASKS: { id: Task; label: string; hint: string }[] = [
  { id: 'typing', label: 'Typing Studio', hint: 'Task A: type it for muscle memory' },
  { id: 'chunk', label: 'Sentence Assembly', hint: 'Task B: rebuild sentences from blocks' },
  { id: 'lab', label: 'Sentence Lab', hint: 'Task C: diagnose, combine and create sentences' },
  { id: 'write', label: 'Writing Studio', hint: 'Task D: write your own paragraph and get feedback' },
  { id: 'review', label: 'Vocab & Grammar', hint: 'Study sheet and cloze test' },
];

export default function Workspace({ essay, source, initialTask, initialMode, onComplete, onCloze, onGame, saved, onWriting, onHistory, onNew }: Props) {
  const [task, setTask] = useState<Task>(initialTask);
  // Tasks stay mounted once opened, so switching does not throw away half-typed work.
  const [opened, setOpened] = useState<Set<Task>>(() => new Set([initialTask]));

  const show = (t: Task) => {
    setTask(t);
    setOpened((o) => new Set(o).add(t));
  };

  return (
    <div className="studio">
      <div className="studio-head">
        <div>
          <h1 className="studio-title">{essay.title}</h1>
          {essay.source_summary && <p className="studio-sub">{essay.source_summary}</p>}
          {source.kind === 'ai' && <p className="studio-ai">Bài do AI viết. Số liệu và tên riêng chưa được kiểm chứng, hãy tra lại trước khi trích dẫn.</p>}
          {essay.source_url && (
            <a className="small-text" href={essay.source_url} target="_blank" rel="noreferrer noopener">
              Original article
            </a>
          )}
        </div>
        <div className="seg-toggle task-switch" role="tablist" aria-label="Task">
          {TASKS.map((t) => (
            <button key={t.id} role="tab" aria-selected={task === t.id} className={task === t.id ? 'on' : ''} title={t.hint} onClick={() => show(t.id)}>
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {task !== 'review' && <ReferencePanel essay={essay} />}

      {opened.has('typing') && (
        <div hidden={task !== 'typing'}>
          <PracticeStudio
            essay={essay}
            source={source}
            initialMode={initialMode}
            onComplete={onComplete}
            onReview={() => show('review')}
            onHistory={onHistory}
            onNew={onNew}
          />
        </div>
      )}
      {opened.has('chunk') && (
        <div hidden={task !== 'chunk'}>
          <ChunkGame essay={essay} onFinish={onGame} />
        </div>
      )}
      {opened.has('lab') && (
        <div hidden={task !== 'lab'}>
          <SentenceLab essay={essay} />
        </div>
      )}
      {opened.has('write') && (
        <div hidden={task !== 'write'}>
          <WritingStudio essay={essay} saved={saved} onSubmitted={onWriting} />
        </div>
      )}
      {opened.has('review') && (
        <div hidden={task !== 'review'}>
          <StudySheet essay={essay} onCloze={onCloze} />
        </div>
      )}
    </div>
  );
}
