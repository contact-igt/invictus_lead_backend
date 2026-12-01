import banks from "../../../../decoding-of-practice-2/lib/server/vls-banks.json" with { type: "json" };

const pick = (questions, count, subject) => [...questions]
  .sort(() => Math.random() - 0.5)
  .slice(0, count)
  .map(({ id, prompt, choices }) => ({ id, prompt, choices, subject }));

export const assignQuestions = () => banks.banks.flatMap((bank) => pick(bank.questions, 3, bank.subject));
