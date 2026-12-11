import questionBank from '../../shared/questions.json';

export type Question = {
  id: string;
  category: string;
  difficulty: 'WARM UP' | 'MEDIUM' | 'DEEP CUT';
  prompt: string;
  options: string[];
  answer: number;
  explanation: string;
  points: number;
};

// One source of truth is shared with the Socket.IO server.
export const questions = questionBank as Question[];
