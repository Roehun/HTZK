import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { judgeObjective, normalizeBlankAnswer, sumObjective } from '../src/common/utils/answer.util';
import { isValidScore, round2, sumScores, toScore } from '../src/common/utils/score.util';
import { QuestionType } from '../src/modules/question/entities/question.entity';

describe('score.util', () => {
  it('保留两位小数并避免浮点误差', () => {
    assert.equal(round2(0.1 + 0.2), 0.3);
    assert.equal(toScore(1), '1.00');
    assert.equal(toScore(undefined), '0.00');
  });

  it('累加分数忽略空值', () => {
    assert.equal(sumScores([1, '2.5', null, undefined, '']), 3.5);
  });

  it('校验分值最多两位小数', () => {
    assert.equal(isValidScore(2.5), true);
    assert.equal(isValidScore(2.555), false);
    assert.equal(isValidScore(-1), false);
  });
});

describe('judgeObjective', () => {
  it('单选题完全匹配得分', () => {
    const question = { type: QuestionType.SINGLE, standardAnswer: 'A', blankCount: 0, maxScore: 5 };
    assert.deepEqual(judgeObjective(question, 'A'), { correct: true, score: 5 });
    assert.deepEqual(judgeObjective(question, 'B'), { correct: false, score: 0 });
  });

  it('多选题全对得分，错选或漏选不得分', () => {
    const question = { type: QuestionType.MULTIPLE, standardAnswer: ['A', 'C'], blankCount: 0, maxScore: 5 };
    assert.deepEqual(judgeObjective(question, ['C', 'A']), { correct: true, score: 5 });
    assert.deepEqual(judgeObjective(question, ['A']), { correct: false, score: 0 });
    assert.deepEqual(judgeObjective(question, ['A', 'B']), { correct: false, score: 0 });
  });

  it('多选题半分制下部分正确得一半，错选不得分', () => {
    const question = { type: QuestionType.MULTIPLE, standardAnswer: ['A', 'C'], blankCount: 0, maxScore: 5, multiChoiceStrategy: 2 };
    assert.deepEqual(judgeObjective(question, ['A']), { correct: false, score: 2.5 });
    assert.deepEqual(judgeObjective(question, ['A', 'B']), { correct: false, score: 0 });
  });

  it('判断题兼容多种表达', () => {
    const question = { type: QuestionType.JUDGE, standardAnswer: 'true', blankCount: 0, maxScore: 2 };
    assert.deepEqual(judgeObjective(question, '对'), { correct: true, score: 2 });
    assert.deepEqual(judgeObjective(question, false), { correct: false, score: 0 });
  });

  it('填空题按空独立累加，忽略大小写、全半角与首尾空格', () => {
    const question = {
      type: QuestionType.BLANK,
      standardAnswer: null,
      blankCount: 2,
      maxScore: 6,
      blankAnswers: [
        { blankIndex: 1, acceptableAnswers: ['HTZK'], score: 3, caseSensitive: 0 },
        { blankIndex: 2, acceptableAnswers: ['公司'], score: 3, caseSensitive: 0 },
      ],
    };
    assert.equal(normalizeBlankAnswer('　ｈｔｚｋ '), 'htzk');
    assert.deepEqual(judgeObjective(question, [' ｈｔｚｋ ', '公司']), { correct: true, score: 6 });
    assert.deepEqual(judgeObjective(question, ['HTZK', '单位']), { correct: false, score: 3 });
  });

  it('问答题返回待人工阅卷', () => {
    const question = { type: QuestionType.ESSAY, standardAnswer: '参考答案', blankCount: 0, maxScore: 10 };
    assert.deepEqual(judgeObjective(question, '我的作答'), { correct: null, score: 0 });
  });

  it('客观题总分不包含问答题', () => {
    const total = sumObjective([
      { type: QuestionType.SINGLE, score: 2 },
      { type: QuestionType.ESSAY, score: 10 },
      { type: QuestionType.BLANK, score: 3 },
    ]);
    assert.equal(total, 5);
  });
});