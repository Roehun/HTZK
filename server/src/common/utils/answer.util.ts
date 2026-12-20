import { QuestionType } from '../../modules/question/entities/question.entity';
import { round2, sumScores } from './score.util';

/** 全角转半角（含全角空格），用于填空题答案比对 */
export function toHalfWidth(value: string): string {
  return value
    .replace(/\u3000/g, ' ')
    .replace(/[\uFF01-\uFF5E]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0xfee0));
}

/** 填空题答案归一：忽略首尾空格、全角半角差异与英文大小写（Q-07） */
export function normalizeBlankAnswer(value: unknown, caseSensitive = false): string {
  if (value === null || value === undefined) {
    return '';
  }
  const text = toHalfWidth(String(value)).trim();
  return caseSensitive ? text : text.toLowerCase();
}

export interface BlankRule {
  blankIndex: number;
  acceptableAnswers: string[];
  score: string | number;
  caseSensitive: number;
}

export interface JudgeTarget {
  type: QuestionType;
  standardAnswer: string | string[] | null;
  blankCount: number;
  maxScore: number | string;
  blankAnswers?: BlankRule[];
  /** 1 全对得分 2 半分制 */
  multiChoiceStrategy?: number;
}

export interface JudgeOutcome {
  /** 客观题与填空题返回是否答对；问答题返回 null（需人工阅卷） */
  correct: boolean | null;
  score: number;
}

function asArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => String(item));
  }
  if (value === null || value === undefined || value === '') {
    return [];
  }
  return [String(value)];
}

function normalizeChoice(value: unknown): string[] {
  return asArray(value)
    .map((item) => item.trim().toUpperCase())
    .filter(Boolean)
    .sort();
}

function normalizeJudge(value: unknown): string | null {
  if (typeof value === 'boolean') {
    return value ? 'true' : 'false';
  }
  const text = String(value ?? '').trim().toLowerCase();
  if (['true', '1', '对', '正确', 't', 'y', 'yes'].includes(text)) {
    return 'true';
  }
  if (['false', '0', '错', '错误', 'f', 'n', 'no'].includes(text)) {
    return 'false';
  }
  return null;
}

/**
 * 客观题与填空题判分（EXAM-08 / Q-07）：
 * 单选、判断完全匹配得分；多选全对得分（半分制时部分正确得一半），错选不得分；
 * 填空按空累加，一空多个可接受答案任一匹配即得分。
 */
export function judgeObjective(question: JudgeTarget, answer: unknown): JudgeOutcome {
  const maxScore = Number(question.maxScore) || 0;

  switch (question.type) {
    case QuestionType.SINGLE:
    case QuestionType.MULTIPLE: {
      const expected = normalizeChoice(question.standardAnswer);
      const actual = normalizeChoice(answer);
      const exact = expected.length === actual.length && expected.every((item, index) => item === actual[index]);
      if (exact) {
        return { correct: true, score: round2(maxScore) };
      }
      if (question.type === QuestionType.MULTIPLE && question.multiChoiceStrategy === 2) {
        const isSubset = actual.length > 0 && actual.every((item) => expected.includes(item));
        if (isSubset) {
          return { correct: false, score: round2(maxScore / 2) };
        }
      }
      return { correct: false, score: 0 };
    }
    case QuestionType.JUDGE: {
      const expected = normalizeJudge(question.standardAnswer);
      const actual = normalizeJudge(answer);
      const correct = expected !== null && expected === actual;
      return { correct, score: correct ? round2(maxScore) : 0 };
    }
    case QuestionType.BLANK: {
      const rules = [...(question.blankAnswers ?? [])].sort((a, b) => a.blankIndex - b.blankIndex);
      const answers = asArray(answer);
      if (rules.length === 0) {
        return { correct: false, score: 0 };
      }
      const fallbackScore = round2(maxScore / rules.length);
      let score = 0;
      let correctCount = 0;
      for (const rule of rules) {
        const raw = answers[rule.blankIndex - 1];
        const actual = normalizeBlankAnswer(raw, rule.caseSensitive === 1);
        if (!actual) {
          continue;
        }
        const matched = rule.acceptableAnswers.some(
          (item) => normalizeBlankAnswer(item, rule.caseSensitive === 1) === actual,
        );
        if (matched) {
          correctCount += 1;
          const ruleScore = Number(rule.score);
          score += ruleScore > 0 ? ruleScore : fallbackScore;
        }
      }
      return { correct: correctCount === rules.length, score: round2(Math.min(score, maxScore)) };
    }
    case QuestionType.ESSAY:
      return { correct: null, score: 0 };
    default:
      return { correct: false, score: 0 };
  }
}

/** 客观题总分：单选、多选、判断、填空均自动判分 */
export function sumObjective(entries: Array<{ type: QuestionType; score: number }>): number {
  return sumScores(entries.filter((entry) => entry.type !== QuestionType.ESSAY).map((entry) => entry.score));
}

const OPTION_KEYS = 'ABCDEFGHIJ';

/** 判断/单选/多选的标准答案键值化，供快照与展示复用 */
export function normalizeStandardAnswer(value: unknown): string | string[] | null {
  if (Array.isArray(value)) {
    const keys = value.map((item) => String(item).trim().toUpperCase()).filter(Boolean);
    return keys.length > 0 ? keys.sort() : null;
  }
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const text = String(value).trim();
  return text;
}

/** 选项标识必须是 A-J 中的单个字母 */
export function isOptionKey(value: string): boolean {
  return value.length === 1 && OPTION_KEYS.includes(value);
}
