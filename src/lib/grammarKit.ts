/**
 * Minimum Writing Grammar: four rules, twelve connectors, and the exercises that go with them.
 * Connectors and exercises share one row shape so they import and export as a single JSON or CSV file.
 */
export interface GrammarItem {
  id: string;
  type: 'connector' | 'choice' | 'fix';
  /** Connector: Cause / Result / Contrast. Exercise: the rule it practises. */
  group: string;
  /** Connector: the connector itself. Choice: the question. Fix: the draft sentence to repair. */
  prompt: string;
  /** Choice only: options separated by " | ". */
  options: string;
  /** Choice: the right option, word for word. Fix: the model sentence. */
  answer: string;
  meaning_vi: string;
  explanation_vi: string;
  example: string;
}

export const RULES = [
  {
    name: 'Actor -> Action -> Target',
    rule_vi: 'Đặt người hoặc vật thật sự hành động làm chủ ngữ, rồi đến động từ, rồi đến đối tượng. Tránh “It” mơ hồ và danh từ hóa nặng.',
    bad: 'It was decided that a reduction of bus fares would be made.',
    good: 'The city cut bus fares.',
  },
  {
    name: 'Tense Consistency',
    rule_vi: 'Số liệu của một mốc đã qua: quá khứ. Điều vẫn đúng bây giờ: hiện tại. Đừng đổi thì giữa câu khi mốc thời gian không đổi.',
    bad: 'In 2024, sales rose 8% and profits fall.',
    good: 'In 2024, sales rose 8% and profits fell.',
  },
  {
    name: 'Countable Nouns & Articles',
    rule_vi: 'Danh từ đếm được số ít luôn cần a / an / the (hoặc từ hạn định). Nói chung chung thì dùng số nhiều, không mạo từ. Không thêm -s vào information, evidence, research.',
    bad: 'Government needs more evidences before it builds airport.',
    good: 'The government needs more evidence before it builds an airport.',
  },
  {
    name: 'Zero Comma Splices',
    rule_vi: 'Dấu phẩy không nối được hai câu hoàn chỉnh. Dùng dấu chấm, dấu chấm phẩy, hoặc thêm because / so / but / and.',
    bad: 'Rents rose, young workers moved out.',
    good: 'Rents rose, so young workers moved out.',
  },
];

const connector = (id: string, group: string, prompt: string, meaning_vi: string, example: string): GrammarItem => ({
  id, type: 'connector', group, prompt, options: '', answer: '', meaning_vi, explanation_vi: '', example,
});
const choice = (id: string, group: string, prompt: string, options: string[], answer: number, explanation_vi: string): GrammarItem => ({
  id, type: 'choice', group, prompt, options: options.join(' | '), answer: options[answer], meaning_vi: '', explanation_vi, example: '',
});
const fix = (id: string, group: string, prompt: string, answer: string, explanation_vi: string): GrammarItem => ({
  id, type: 'fix', group, prompt, options: '', answer, meaning_vi: '', explanation_vi, example: '',
});

const [ACTOR, TENSE, NOUNS, SPLICE] = RULES.map((r) => r.name);

export const GRAMMAR_ITEMS: GrammarItem[] = [
  connector('c-because', 'Cause', 'because', 'bởi vì', 'Sales fell because prices doubled.'),
  connector('c-as', 'Cause', 'as', 'vì, do (nhẹ hơn because)', 'As rents climbed, more students lived at home.'),
  connector('c-driven-by', 'Cause', 'driven by', 'được thúc đẩy bởi', 'Exports grew 9%, driven by phone sales.'),
  connector('c-due-to', 'Cause', 'due to', 'do (theo sau là danh từ)', 'Flights stopped due to heavy fog.'),
  connector('r-therefore', 'Result', 'therefore', 'vì vậy', 'The budget is fixed; therefore, the city must choose.'),
  connector('r-as-a-result', 'Result', 'as a result', 'kết quả là', 'The bridge closed. As a result, commutes doubled.'),
  connector('r-forcing', 'Result', 'forcing [actor] to', 'buộc [ai] phải', 'Fuel prices jumped, forcing airlines to cut routes.'),
  connector('r-leading-to', 'Result', 'leading to', 'dẫn đến (theo sau là danh từ)', 'Two ports closed, leading to food shortages.'),
  connector('k-meanwhile', 'Contrast', 'meanwhile', 'trong khi đó', 'Wages stalled. Meanwhile, rents rose 15%.'),
  connector('k-however', 'Contrast', 'however', 'tuy nhiên', 'Fares are free. However, buses are crowded.'),
  connector('k-in-contrast', 'Contrast', 'in contrast', 'ngược lại', 'Hanoi added buses. In contrast, Hue cut them.'),
  connector('k-despite', 'Contrast', 'despite', 'mặc dù (theo sau là danh từ / V-ing)', 'Despite higher pay, nurses keep quitting.'),

  choice('q-actor-1', ACTOR, 'Which sentence has a concrete actor and a strong verb?', ['It was found that there was a decline in hiring.', 'Tech firms cut hiring by 20%.', 'A cutting of hiring by 20% took place.'], 1, '“Tech firms” là chủ thể thật, “cut” là hành động.'),
  choice('q-actor-2', ACTOR, 'Which verb removes the nominalization in “conduct an analysis of the data”?', ['analyze the data', 'make an analysis of the data', 'perform data analysis work'], 0, 'Động từ analyze đã chứa hành động, không cần conduct + danh từ.'),
  choice('q-tense-1', TENSE, 'In 2023, the company opened three stores and ____ 200 people.', ['hires', 'hired', 'has hired'], 1, 'Cùng mốc 2023 đã qua: opened … hired.'),
  choice('q-tense-2', TENSE, 'The report, published last May, shows that young workers ____ more flexibility today.', ['wanted', 'want', 'had wanted'], 1, '“today” là điều đang đúng bây giờ: hiện tại đơn.'),
  choice('q-noun-1', NOUNS, 'Which phrase is correct?', ['many researches', 'a lot of research', 'a research'], 1, 'research không đếm được: không -s, không “a”.'),
  choice('q-noun-2', NOUNS, 'The city plans to build ____ new subway line.', ['a', '(no article)', 'an'], 0, 'line đếm được, số ít, nhắc lần đầu: a.'),
  choice('q-splice-1', SPLICE, 'Which sentence has no comma splice?', ['Prices rose, demand fell.', 'Prices rose, therefore demand fell.', 'Prices rose; therefore, demand fell.'], 2, 'therefore không phải liên từ nối: cần dấu chấm phẩy hoặc dấu chấm phía trước.'),
  choice('q-splice-2', SPLICE, 'The plan is popular ____ it is expensive.', [',', ', but', ', however'], 1, 'Hai câu hoàn chỉnh cần “, but”. Chỉ phẩy, hoặc phẩy + however, là comma splice.'),

  fix('f-actor-1', ACTOR, 'It is believed by many economists that there will be a rise in unemployment.', 'Many economists expect unemployment to rise.', 'Bỏ “It is believed by”, đưa economists lên làm chủ ngữ.'),
  fix('f-actor-2', ACTOR, 'The implementation of a new tax was carried out by the government.', 'The government introduced a new tax.', 'implementation … carried out = một động từ: introduced.'),
  fix('f-tense-1', TENSE, 'Last year, exports grew 6% and imports decline 2%.', 'Last year, exports grew 6% and imports declined 2%.', '“Last year” áp dụng cho cả hai động từ.'),
  fix('f-tense-2', TENSE, 'When the factory closed, 400 workers lose their jobs.', 'When the factory closed, 400 workers lost their jobs.', 'closed ở quá khứ nên lose phải thành lost.'),
  fix('f-noun-1', NOUNS, 'The study gives strong evidences that city needs more parks.', 'The study gives strong evidence that the city needs more parks.', 'evidence không đếm được; city cần the.'),
  fix('f-noun-2', NOUNS, 'Company hired engineer from Da Nang.', 'The company hired an engineer from Da Nang.', 'company và engineer đều đếm được, số ít: cần mạo từ.'),
  fix('f-splice-1', SPLICE, 'Free buses attract riders, they also drain the city budget.', 'Free buses attract riders, but they also drain the city budget.', 'Thêm but sau dấu phẩy.'),
  fix('f-splice-2', SPLICE, 'Rents doubled, many families left the city.', 'Rents doubled, so many families left the city.', 'Quan hệ nguyên nhân - kết quả: thêm so.'),
];
