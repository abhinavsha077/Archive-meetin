import { createTranslator } from './index';

async function main() {
  const translator = createTranslator();
  const cases = [
    {
      text: 'Haan, maine kal wala task complete kar diya hai.',
      lang: 'hi-en',
    },
    {
      text: 'Mera ek blocker hai - design team se mockups chahiye.',
      lang: 'hi-en',
    },
    {
      text: 'The API is ready for review.',
      lang: 'en',
    },
  ];

  for (const item of cases) {
    const result = await translator.translate(item.text, item.lang);
    console.log(`[${item.lang}] ${item.text}`);
    console.log(`=> ${result.englishText}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
