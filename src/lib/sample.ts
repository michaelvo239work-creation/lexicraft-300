import type { Essay } from '../types';

/** Built-in essay so the Practice Studio can be tried without an AI key. */
export const SAMPLE_ESSAY: Essay = {
  title: 'The Quiet Power of Deliberate Practice',
  source_summary: 'Slowing down and practising with full attention builds lasting expertise better than rushing.',
  word_count: 0, // recomputed by normalizeEssay
  source_url: '',
  created_at: '',
  paragraphs: [
    {
      index: 0,
      text: 'In an age of endless notifications, the ability to focus has become a rare and valuable skill. Most of us spend our days skimming headlines, jumping from one tab to another, and rarely staying with a single idea long enough to understand it. Yet the people who make real progress in their careers tend to share one habit: they practise deliberately. This essay argues that slowing down, far from being a luxury, is the most reliable way to build lasting expertise. Attention, after all, is the raw material of every skill.',
      highlights: [
        {
          phrase: 'In an age of',
          category: 'syntactic_frame',
          meaning: 'During a period of history defined by a particular feature.',
          usage_tip: 'A scene-setting opener: "In an age of + noun phrase, ..." frames the whole argument.',
        },
        {
          phrase: 'make real progress',
          category: 'collocation',
          meaning: 'To improve or advance in a way that clearly counts.',
          usage_tip: 'We "make" progress, never "do" progress; "real" stresses that it is genuine, not superficial.',
        },
        {
          phrase: 'far from being a luxury',
          category: 'syntactic_frame',
          meaning: 'The opposite of a luxury; actually a necessity.',
          usage_tip: '"Far from being X, Y is Z" corrects an expectation with a strong contrast.',
        },
        {
          phrase: 'lasting expertise',
          category: 'collocation',
          meaning: 'Deep skill that stays with you over many years.',
          usage_tip: '"Lasting" pairs with outcomes such as impact, change, peace and expertise.',
        },
      ],
    },
    {
      index: 1,
      text: 'Deliberate practice means working at the edge of your current ability and seeking immediate feedback on every attempt. It is uncomfortable, which is precisely why it works. Feedback turns raw effort into steady improvement, and improvement keeps learners motivated. When a pianist repeats a difficult passage at half speed, she is not wasting time; she is training her fingers to commit the pattern to memory. The same principle applies to language learners who copy good writing by hand. At first glance, this looks like mindless repetition, but the real benefit comes from noticing how skilled writers choose words, build sentences, and connect ideas. On the other hand, copying without attention teaches almost nothing, so the mind must stay engaged throughout.',
      highlights: [
        {
          phrase: 'seeking immediate feedback',
          category: 'collocation',
          meaning: 'Actively looking for quick responses that show how well you are doing.',
          usage_tip: 'People "seek" feedback, advice or approval; "immediate" is a common intensifier here.',
        },
        {
          phrase: 'which is precisely why',
          category: 'syntactic_frame',
          meaning: 'This is exactly the reason that.',
          usage_tip: 'Adds a relative clause that turns a surprising fact into the explanation.',
        },
        {
          phrase: 'commit the pattern to memory',
          category: 'idiom',
          meaning: 'To learn something so well that you can recall it without effort.',
          usage_tip: 'Fixed expression: "commit X to memory". Do not say "put X to memory".',
        },
        {
          phrase: 'At first glance',
          category: 'syntactic_frame',
          meaning: 'On a quick first look, before thinking deeply.',
          usage_tip: 'Usually followed by "but" or "however" to introduce a deeper truth.',
        },
        {
          phrase: 'the real benefit comes from',
          category: 'syntactic_frame',
          meaning: 'The true advantage is found in.',
          usage_tip: 'Pivots from a surface view to the main point: "the real X comes from Y".',
        },
        {
          phrase: 'On the other hand',
          category: 'syntactic_frame',
          meaning: 'Introducing a contrasting point of view.',
          usage_tip: 'Pairs with "on the one hand"; on its own it signals balance in an argument.',
        },
        {
          phrase: 'stay engaged',
          category: 'collocation',
          meaning: 'Keep your attention and effort actively involved.',
          usage_tip: '"Stay" + adjective of state: stay focused, stay motivated, stay engaged.',
        },
      ],
    },
    {
      index: 2,
      text: 'Ultimately, mastery is less about talent than about the quality of our attention. Mastery rewards patience far more often than speed. If we are willing to put in the hours and pay close attention to the details, small daily efforts add up to remarkable results. So the next time you feel tempted to rush, take a deep breath and slow down. Choose one paragraph, read it carefully, and make it your own. Over time, those quiet habits will pay off in ways that no shortcut ever could.',
      highlights: [
        {
          phrase: 'less about talent than about',
          category: 'syntactic_frame',
          meaning: 'More a matter of one thing than the other.',
          usage_tip: '"X is less about A than about B" is a neat way to redefine a concept.',
        },
        {
          phrase: 'put in the hours',
          category: 'idiom',
          meaning: 'To spend the necessary time working on something.',
          usage_tip: 'Informal and positive; often used for practice, training or long projects.',
        },
        {
          phrase: 'pay close attention',
          category: 'collocation',
          meaning: 'To watch or listen very carefully.',
          usage_tip: 'We "pay" attention (like a cost); "close" is the usual adjective.',
        },
        {
          phrase: 'add up to',
          category: 'idiom',
          meaning: 'To combine gradually into a larger total or result.',
          usage_tip: 'Phrasal verb; subject is usually many small things: "small efforts add up to ...".',
        },
        {
          phrase: 'take a deep breath',
          category: 'collocation',
          meaning: 'To pause and calm yourself before acting.',
          usage_tip: 'We "take" a breath; "deep" is the standard adjective in this expression.',
        },
        {
          phrase: 'make it your own',
          category: 'idiom',
          meaning: 'To adapt something so that it reflects your personal style.',
          usage_tip: 'Often used as advice after learning from a model or template.',
        },
        {
          phrase: 'Over time',
          category: 'syntactic_frame',
          meaning: 'Gradually, across a long period.',
          usage_tip: 'Sentence-opening time frame, followed by a comma, for gradual change.',
        },
        {
          phrase: 'pay off',
          category: 'idiom',
          meaning: 'To produce a good result after effort or investment.',
          usage_tip: 'Phrasal verb; effort "pays off" (intransitive).',
        },
      ],
    },
  ],
  grammar_structures: [
    {
      pattern: 'X is less about A than about B.',
      example_from_essay: 'Ultimately, mastery is less about talent than about the quality of our attention.',
      explanation: 'Redefines an idea by shifting the emphasis from a common belief (A) to a better one (B).',
      how_to_use: 'Use it in a conclusion: "Leadership is less about authority than about trust."',
    },
    {
      pattern: 'Y, far from being X, is ...',
      example_from_essay: 'This essay argues that slowing down, far from being a luxury, is the most reliable way to build lasting expertise.',
      explanation: 'An inserted phrase that rejects an expectation before stating the real point.',
      how_to_use: 'Set it between commas right after the subject.',
    },
    {
      pattern: '..., which is precisely why ...',
      example_from_essay: 'It is uncomfortable, which is precisely why it works.',
      explanation: 'A relative clause referring to the whole previous idea and turning it into a reason.',
      how_to_use: 'Follow a surprising drawback with it to show why the drawback helps.',
    },
    {
      pattern: 'When A does X, she is not doing B; she is doing C.',
      example_from_essay: 'When a pianist repeats a difficult passage at half speed, she is not wasting time; she is training her fingers to commit the pattern to memory.',
      explanation: 'A semicolon pairs a rejected reading with the correct one.',
      how_to_use: 'Use it to correct a misunderstanding with a concrete example.',
    },
    {
      pattern: 'If we are willing to X, Y will ...',
      example_from_essay: 'If we are willing to put in the hours and pay close attention to the details, small daily efforts add up to remarkable results.',
      explanation: 'A conditional that links a commitment to its payoff.',
      how_to_use: 'Use "be willing to" when the condition takes effort or patience.',
    },
  ],
};
