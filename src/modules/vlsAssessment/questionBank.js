import banks from "./vls-banks.json" with { type: "json" };
import criminal from "./criminal-judge-banks.json" with { type: "json" };

const pick = (questions, count, subject) => [...questions]
  .sort(() => Math.random() - 0.5)
  .slice(0, count)
  .map(({ id, prompt, choices }) => ({ id, prompt, choices, subject }));

export const assignQuestions = (pageKey = "decoding-of-practice") => {
  const source = pageKey === "criminal-judge" ? criminal : banks;
  return source.banks.flatMap((bank) => pick(bank.questions, 3, bank.subject));
};
