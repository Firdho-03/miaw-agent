import type { Doc, DocKind } from '../types';
import { autoDocFormatFor } from './config';
import { uid } from './utils';

export interface DocTemplate {
  kind: DocKind;
  name: string;
  tagline: string;
  description: string;
  defaultTitle: string;
  content: string;
  wordTarget: number | null;
}

export const DOC_TEMPLATES: DocTemplate[] = [
  {
    kind: 'essay',
    name: 'Essay',
    tagline: 'Argument & analysis',
    description: 'A focused structure with an introduction, body sections, and a conclusion.',
    defaultTitle: 'Untitled essay',
    wordTarget: 900,
    content: `## Introduction
Open with a question, a scene, or a surprising fact. Then narrow toward your thesis.

**Thesis:** State your central claim in one clear sentence. [Replace this prompt with your thesis.]

## First body section
Develop one supporting idea. Use evidence from your reading, then explain how the evidence supports your claim.

> Add a quotation or a key passage here — and follow it with your own analysis.

## Second body section
Present a second idea, a counterexample, or a deeper layer of the argument. Connect it back to your thesis.

## Conclusion
Return to the question you opened with. Synthesize your main points, then say why the argument matters.

## References
Add your sources here in the citation style you selected.`,
  },
  {
    kind: 'lab',
    name: 'Lab report',
    tagline: 'Methods & findings',
    description: 'A practical scaffold for objective, method, results, discussion, and conclusion.',
    defaultTitle: 'Untitled lab report',
    wordTarget: null,
    content: `## Objective
State the purpose of the experiment and the question you are testing.

## Materials
- List the equipment and reagents you used.
- Include concentrations or specifications where they matter.

## Procedure
1. Describe each step in the order you performed it.
2. Use past tense and enough detail for another student to repeat the work.
3. Note any safety steps or changes from the lab manual.

## Results
Report what happened without interpreting it yet. Include a table or figure when it makes the pattern clearer.

| Measurement | Trial 1 | Trial 2 |
| --- | --- | --- |
| Add your data |  |  |

## Discussion
Explain what the results mean. Connect them to the hypothesis, compare with expected values, and name sources of error.

## Conclusion
Answer the experimental question in two or three sentences. Suggest one useful next step.

## References
Add your lab manual or background sources here.`,
  },
  {
    kind: 'research',
    name: 'Research paper',
    tagline: 'Abstract to references',
    description: 'A fuller academic structure for longer projects and literature-based papers.',
    defaultTitle: 'Untitled research paper',
    wordTarget: 1800,
    content: `## Abstract
Write 3–5 sentences that summarize your question, approach, main finding, and contribution.

**Keywords:** keyword one · keyword two · keyword three

## Introduction
Introduce the topic and explain why it matters now. Move from the broad context to the specific gap your paper addresses.

**Research question:** What are you trying to find out?

## Literature review
Synthesize the most relevant sources. Group them by idea rather than listing them one by one. Show where scholars agree, disagree, and leave room for your contribution.

## Methodology
Describe how you investigated the question. Include your sources, participants or materials, and the steps you took to keep the work reliable.

## Findings
Present your main findings in a clear order. Use a table only if it helps the reader see a pattern.

## Discussion
Interpret the findings. Explain what they mean, how they answer your question, and what limits the conclusions.

## Conclusion
Summarize the contribution, name one limitation, and suggest a direction for future work.

## References
List every source you cited, in alphabetical order and in the citation style you selected.`,
  },
  {
    kind: 'notes',
    name: 'Study notes',
    tagline: 'Review-ready notes',
    description: 'Cornell-style notes with key ideas, details, questions, and a summary.',
    defaultTitle: 'Untitled study notes',
    wordTarget: null,
    content: `## Key ideas
- Big idea one — explain it in your own words.
- Big idea two — connect it to something you already know.
- Big idea three — add an example or formula.

## Details & examples
Add the evidence, definitions, diagrams, or worked examples from the lecture or reading.

## Questions to review
1. What would I ask on an exam about this topic?
2. Where did I get stuck? Write the exact question here.
3. How does this topic connect to the previous chapter?

## Summary
Write a 3-sentence recap in your own words. If you can explain it simply, you are ready to review it.`,
  },
  {
    kind: 'cover',
    name: 'Cover page',
    tagline: 'A polished first page',
    description: 'A clean title page for your name, course, instructor, and submission date.',
    defaultTitle: 'Your paper title',
    wordTarget: null,
    content: `## Abstract
[Replace this with a short summary of your paper: the question, the method, the main finding, and why it matters.]

## Keywords
keyword one · keyword two · keyword three`,
  },
  {
    kind: 'blank',
    name: 'Blank page',
    tagline: 'Start with an empty canvas',
    description: 'No structure, no prompts. Just you and the page.',
    defaultTitle: 'Untitled document',
    wordTarget: null,
    content: `Start writing here. Use the toolbar to add headings, lists, quotes, and tables.`,
  },
];

export function getTemplate(kind: DocKind): DocTemplate {
  return DOC_TEMPLATES.find((template) => template.kind === kind) ?? DOC_TEMPLATES[DOC_TEMPLATES.length - 1];
}

export function kindLabel(kind: DocKind): string {
  return getTemplate(kind).name;
}

export function createDocFromTemplate(kind: DocKind, ownerName: string, now = new Date()): Doc {
  const template = getTemplate(kind);
  const stamp = now.toISOString();
  return {
    id: uid('doc'),
    title: template.defaultTitle,
    kind,
    course: '',
    author: ownerName,
    instructor: '',
    date: now.toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' }),
    content: template.content,
    format: autoDocFormatFor(kind),
    wordTarget: template.wordTarget,
    taskIds: [],
    sources: [],
    createdAt: stamp,
    updatedAt: stamp,
  };
}

export function createImportedDoc(
  title: string,
  content: string,
  ownerName: string,
  format: Doc['format'],
  kind: DocKind = 'blank',
  now = new Date(),
): Doc {
  const stamp = now.toISOString();
  return {
    id: uid('doc'),
    title: title || 'Imported document',
    kind,
    course: '',
    author: ownerName,
    instructor: '',
    date: now.toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' }),
    content,
    format,
    wordTarget: null,
    taskIds: [],
    sources: [],
    createdAt: stamp,
    updatedAt: stamp,
  };
}
