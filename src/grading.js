/** Shared grading rules (used by the API and the seed generator). */
const WEIGHTS = { lessons: 0.30, quizzes: 0.35, assignments: 0.35 };
/** lessonsPct 0-100, quizPcts: best % per published quiz, assign: {earned,max} over assignments that count (or null). Weights are re-normalised over the parts that exist. */
function finalPercent({ lessonsPct, quizPcts, assign }) {
  const parts = [[WEIGHTS.lessons, lessonsPct]];
  if (quizPcts && quizPcts.length) parts.push([WEIGHTS.quizzes, quizPcts.reduce((a, b) => a + b, 0) / quizPcts.length]);
  if (assign && assign.max > 0) parts.push([WEIGHTS.assignments, assign.earned / assign.max * 100]);
  const w = parts.reduce((a, p) => a + p[0], 0);
  return Math.round(parts.reduce((a, p) => a + p[0] * p[1], 0) / w * 10) / 10;
}
const letter = p => p >= 85 ? 'A' : p >= 70 ? 'B' : p >= 55 ? 'C' : p >= 40 ? 'D' : 'F';
module.exports = { WEIGHTS, finalPercent, letter };
