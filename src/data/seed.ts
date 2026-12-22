import type { Deck, Doc, Task } from '../types';
import { autoDocFormatFor } from '../lib/config';
import { blankSlide } from '../lib/slides';
import { addDaysISO, todayISO, uid } from '../lib/utils';

function isoHoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 3600 * 1000).toISOString();
}

export function seedDocs(): Doc[] {
  const now = new Date();
  const date = now.toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' });
  const created = now.toISOString();

  return [
    {
      id: uid('doc'),
      title: 'The Quiet Cost of Student Sleep Debt',
      kind: 'essay',
      course: 'PSYC 204 · Cognitive Psychology',
      author: 'Maya Chen',
      instructor: 'Dr. Elena Reyes',
      date,
      wordTarget: 900,
      format: autoDocFormatFor('essay'),
      createdAt: created,
      updatedAt: isoHoursAgo(2),
      content: `## Introduction
University students often treat sleep as the first thing to trade for a few more hours of study. Yet a growing body of research suggests that the trade is a poor one: memory consolidation, attention, and emotional regulation all depend on consistent rest.

**Thesis:** Protecting sleep is not a break from studying — it is one of the most reliable ways to study well.

## The attention tax
A single night of restricted sleep can slow reaction time and weaken working memory. Students may feel awake enough to attend a lecture, but their ability to hold several ideas in mind at once drops.

## Memory and consolidation
Sleep is not a passive pause. During deep sleep, the brain replays and stabilizes new information. Pulling an all-nighter before an exam can therefore undermine the very material a student hoped to save.

> Rest is not the opposite of effort. It is where effort becomes memory.

## What helps
- Keep a consistent sleep and wake window, even on weekends.
- Study in focused blocks earlier in the day, then review briefly before bed.
- Treat caffeine after early afternoon as a borrowed hour, not free energy.

## Conclusion
Sleep is part of studying, not a rival to it. Small, repeatable habits protect attention better than last-minute sacrifices.`,
    },
    {
      id: uid('doc'),
      title: 'BIO 210 — Enzyme Kinetics Lab Report',
      kind: 'lab',
      course: 'BIO 210 · Cell Biology',
      author: 'Maya Chen',
      instructor: 'Prof. Daniel Okafor',
      date,
      wordTarget: null,
      format: autoDocFormatFor('lab'),
      createdAt: created,
      updatedAt: isoHoursAgo(26),
      content: `## Objective
Measure how substrate concentration affects the initial reaction rate of an enzyme-catalyzed reaction, and estimate the concentration at which the enzyme begins to saturate.

## Materials
- Catalase solution (1 mg/mL)
- Hydrogen peroxide substrate at 0.5, 1.0, 2.0, and 4.0 mM
- Spectrophotometer, cuvettes, pipettes, and a stopwatch

## Procedure
1. Prepare four cuvettes with 2.0 mL of substrate at each concentration.
2. Add 0.2 mL of catalase to the first cuvette and start the stopwatch.
3. Record the absorbance every 10 seconds for one minute.
4. Repeat steps 2–3 for each substrate concentration.

## Results
The initial rate increased with substrate concentration, then began to level off at the highest concentration tested.

| Substrate (mM) | Reaction rate (µmol/min) |
| --- | --- |
| 0.5 | 1.8 |
| 1.0 | 3.1 |
| 2.0 | 5.0 |
| 4.0 | 5.6 |

## Discussion
The pattern is consistent with Michaelis–Menten kinetics. At low substrate concentrations, more substrate leads to more frequent enzyme–substrate collisions. At higher concentrations, most active sites are occupied, so adding more substrate produces a smaller change in rate. The small increase between 2.0 and 4.0 mM may reflect the start of saturation or normal measurement variation.

## Conclusion
Reaction rate rose with substrate concentration and approached a plateau near 4.0 mM. A follow-up experiment with more replicates would help estimate Vmax and Km more precisely.`,
    },
    {
      id: uid('doc'),
      title: 'STAT 101 — Confidence Intervals',
      kind: 'notes',
      course: 'STAT 101 · Introduction to Statistics',
      author: 'Maya Chen',
      instructor: 'Dr. Priya Nair',
      date,
      wordTarget: null,
      format: autoDocFormatFor('notes'),
      createdAt: created,
      updatedAt: isoHoursAgo(5),
      content: `## Key ideas
- A confidence interval gives a range of plausible values for a population parameter.
- The confidence level describes the method: about 95% of intervals from repeated samples would catch the true value.
- A wider interval means more confidence but less precision.

## Formula
**Statistic ± (critical value) × (standard error)**

## Questions to review
1. Why does a 99% interval come out wider than a 95% interval?
2. What happens to the margin of error when the sample size grows?
3. When is a confidence interval not trustworthy?

## Summary
Confidence intervals combine an estimate with a measure of uncertainty. Always report the parameter, the confidence level, and the method in plain language.`,
    },
  ];
}

export function seedDecks(): Deck[] {
  const created = new Date().toISOString();
  return [
    {
      id: uid('deck'),
      title: 'The Future of Urban Gardens',
      course: 'Sustainability seminar',
      themeId: 'botanic',
      createdAt: created,
      updatedAt: isoHoursAgo(4),
      slides: [
        blankSlide('cover', {
          eyebrow: 'SUSTAINABILITY SEMINAR',
          title: 'The Future of Urban Gardens',
          subtitle: 'How growing food in cities changes more than what we eat',
        }),
        blankSlide('bullets', {
          eyebrow: 'THE BIG PICTURE',
          title: 'Cities are becoming growing spaces',
          body: 'Rooftops, courtyards, and unused lots are turning into productive green space.\nUrban farms shorten the distance between producer and plate.\nCommunity plots give neighbors a shared project.',
        }),
        blankSlide('stat', {
          eyebrow: 'BY THE NUMBERS',
          stat: '68%',
          title: 'of people will live in cities by 2050',
          body: 'Urban agriculture can help cities feed more people with shorter food miles and greener neighborhoods.',
          notes: 'Source: UN World Urbanization Prospects. Check the latest figure before you present.',
        }),
        blankSlide('twoCol', {
          eyebrow: 'TWO KINDS OF VALUE',
          title: 'What changes when a city grows food',
          body: 'For people\nFresher produce\nStronger community ties\nNew green jobs',
          rightBody: 'For the planet\nCooler streets\nMore pollinator habitat\nHealthier soil',
        }),
        blankSlide('quote', {
          eyebrow: 'A DIFFERENT WAY TO THINK',
          body: 'The garden is not just a place to grow food. It is a place to grow neighbors.',
          subtitle: 'A community gardener, Eastside Collective',
        }),
        blankSlide('closing', {
          title: 'Grow something where you are',
          subtitle: 'Start small. Start local. Start this semester.',
        }),
      ],
    },
    {
      id: uid('deck'),
      title: 'Confidence Intervals, Clearly',
      course: 'STAT 101 · Week 6',
      themeId: 'midnight',
      createdAt: created,
      updatedAt: isoHoursAgo(22),
      slides: [
        blankSlide('cover', {
          eyebrow: 'STAT 101 · WEEK 6',
          title: 'Confidence Intervals, Clearly',
          subtitle: 'What a 95% interval really says — and what it does not',
        }),
        blankSlide('bullets', {
          eyebrow: 'THE CORE IDEA',
          title: 'What a 95% interval really says',
          body: 'If we repeated our sample many times, about 95% of the intervals we built would contain the true value.\nIt does not mean there is a 95% chance the fixed parameter is inside this one interval.\nThe confidence level is about the method, not a single result.',
        }),
        blankSlide('stat', {
          eyebrow: 'READ IT CAREFULLY',
          stat: '95%',
          title: 'confidence, not certainty',
          body: 'A wider interval means more certainty about the method, but less precision about the value.',
        }),
        blankSlide('bullets', {
          eyebrow: 'THE RECIPE',
          title: 'Four steps, every time',
          body: 'Check the conditions: random sample, independence, and sample size.\nFind the statistic and its standard error.\nChoose the critical value for your confidence level.\nBuild the interval: statistic ± margin of error.',
        }),
        blankSlide('closing', {
          title: 'Questions to ask before you report',
          subtitle: 'What is the parameter? What is the method? What could bias the sample?',
        }),
      ],
    },
  ];
}

export function seedTasks(): Task[] {
  const created = new Date().toISOString();
  return [
    {
      id: uid('task'),
      title: 'Finish PSYC 204 essay draft',
      course: 'PSYC 204',
      due: todayISO(),
      priority: 'high',
      done: false,
      notes: 'Tighten the introduction and check the references.',
      createdAt: created,
    },
    {
      id: uid('task'),
      title: 'Review enzyme kinetics calculations',
      course: 'BIO 210',
      due: todayISO(),
      priority: 'medium',
      done: false,
      notes: 'Practice the two problems from Thursday’s lab.',
      createdAt: created,
    },
    {
      id: uid('task'),
      title: 'Read Chapter 6 for STAT 101',
      course: 'STAT 101',
      due: addDaysISO(1),
      priority: 'medium',
      done: false,
      notes: '',
      createdAt: created,
    },
    {
      id: uid('task'),
      title: 'Book a library room for the group project',
      course: 'Campus',
      due: addDaysISO(3),
      priority: 'low',
      done: false,
      notes: 'Need a room for four people on Friday afternoon.',
      createdAt: created,
    },
    {
      id: uid('task'),
      title: 'Submit lab report',
      course: 'BIO 210',
      due: addDaysISO(-1),
      priority: 'high',
      done: true,
      notes: 'Uploaded to the course portal.',
      createdAt: created,
    },
    {
      id: uid('task'),
      title: 'Print peer-review worksheet',
      course: 'PSYC 204',
      due: addDaysISO(-2),
      priority: 'low',
      done: true,
      notes: '',
      createdAt: created,
    },
  ];
}
