/** Quick-pick tracks for the Custom Prompt Studio. Tapping one fills the prompt box with a practical, editable request. */
export interface Preset {
  /** Sent to the server as preset_category. */
  id: 'ba_interview' | 'office_excel' | 'soft_skills' | 'coding' | 'random';
  label: string;
  prompts: string[];
}

export const PRESETS: Preset[] = [
  {
    id: 'ba_interview',
    label: 'BA Interview & Behavioral',
    prompts: [
      'How to answer a difficult stakeholder conflict behavioral question in a Business Analyst interview using STAR.',
      'How to answer "Tell me about a time requirements were unclear" in a Business Analyst interview, showing how I find the real need.',
      'How to answer a behavioral question about solving a hard problem under pressure in a Business Analyst interview, using STAR.',
    ],
  },
  {
    id: 'office_excel',
    label: 'Office & Excel Mindset',
    prompts: [
      'Step-by-step mindset for solving an Excel problem when I forget the formula.',
      'How to think through a broken spreadsheet step by step instead of memorizing formulas.',
      'How to turn a pile of numbers into a PowerPoint story that a manager can follow in two minutes.',
    ],
  },
  {
    id: 'soft_skills',
    label: 'Workplace Soft Skills',
    prompts: [
      'How to use critical thinking to challenge a request from a senior stakeholder without damaging the relationship.',
      'How to manage two stakeholders who want opposite things from the same project.',
      'How to give a teammate hard feedback so that they actually change what they do.',
    ],
  },
  {
    id: 'coding',
    label: 'Coding & Problem Decomposition',
    prompts: [
      'How to break a vague technical issue into small, testable parts before touching any code.',
      'How to read an unfamiliar piece of logic or an error message systematically, step by step.',
      'How to find the cause of a bug that only happens sometimes.',
    ],
  },
  {
    id: 'random',
    label: 'Random Deep-Dive',
    prompts: ['Surprise me: pick a surprising, practical real-world framework or case study that most professionals never learn, and teach it step by step.'],
  },
];

/** The prompt a tap should put in the box: another one of the track's prompts when it is already showing. */
export function nextPrompt(preset: Preset, current: string, random = Math.random): string {
  const others = preset.prompts.filter((p) => p !== current.trim());
  return others[Math.floor(random() * others.length)] ?? preset.prompts[0];
}
