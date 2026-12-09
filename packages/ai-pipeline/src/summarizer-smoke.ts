import { LocalExtractiveSummarizer } from './index';

async function main() {
  const summarizer = new LocalExtractiveSummarizer();
  const segments = [
    {
      id: 'seg_1',
      speakerLabel: 'Asha',
      englishText: 'We agreed to ship the API by Thursday.',
      startMs: 0,
    },
    {
      id: 'seg_2',
      speakerLabel: 'Dev',
      englishText: 'I have a blocker because the design mockups are missing.',
      startMs: 2000,
    },
    {
      id: 'seg_3',
      speakerLabel: 'Dev',
      englishText: 'Please follow up with the design team tomorrow.',
      startMs: 4000,
    },
  ];

  const summary = await summarizer.summarize(segments);
  const actions = await summarizer.extractActionItems(segments);
  const email = await summarizer.generateFollowUpEmail(summary, 'Readiness Check');

  assertIncludes(summary.abstractText, 'We agreed to ship the API by Thursday', 'summary abstract');
  assertIncludes(summary.blockers.join(' '), 'design mockups are missing', 'summary blockers');
  assertIncludes(summary.decisions.join(' '), 'ship the API by Thursday', 'summary decisions');
  assertIncludes(summary.nextSteps.join(' '), 'follow up with the design team tomorrow', 'summary next steps');

  if (actions.length < 2) {
    throw new Error(`Expected at least 2 action items, got ${actions.length}`);
  }
  assertIncludes(actions.map((item) => item.title).join(' '), 'follow up with the design team tomorrow', 'action items');
  assertIncludes(email.body, 'design mockups are missing', 'follow-up email');

  console.log('Local summarizer smoke passed');
  console.log(JSON.stringify({ summary, actions, email }, null, 2));
}

function assertIncludes(value: string, expected: string, label: string) {
  if (!value.toLowerCase().includes(expected.toLowerCase())) {
    throw new Error(`${label} did not include "${expected}". Got: ${value}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
