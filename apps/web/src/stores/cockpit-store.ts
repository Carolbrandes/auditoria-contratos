import { create } from 'zustand';

const DEFAULT_QUESTION = 'Qual LPU vale para a data de execução desta medição?';

type CockpitState = {
  questions: Record<string, string>;
  setQuestion: (exceptionId: string, question: string) => void;
  reset: () => void;
};

export const useCockpitStore = create<CockpitState>((set, get) => ({
  questions: {},
  setQuestion: (exceptionId, question) => {
    set({
      questions: {
        ...get().questions,
        [exceptionId]: question,
      },
    });
  },
  reset: () => {
    set({ questions: {} });
  },
}));

export function questionFor(exceptionId: string, questions: Record<string, string>): string {
  return questions[exceptionId] ?? DEFAULT_QUESTION;
}
