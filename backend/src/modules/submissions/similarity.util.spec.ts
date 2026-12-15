import {
  nGramJaccardSimilarity,
  tfidfCosineSimilarity,
  minHashSimilarity,
  computeAdvisorySimilarityReport,
} from './similarity.util';

describe('Advisory Text Similarity Engine (PDF Section 6.2)', () => {
  it('detects high similarity on near-identical submissions and returns advisory note', () => {
    const textA = 'Photosynthesis converts light energy into chemical energy stored in glucose molecules inside plant chloroplasts.';
    const textB = 'Photosynthesis converts light energy into chemical energy stored inside glucose molecules in plant chloroplasts.';
    const textC = 'Quadratic equations can be solved using factorization, completing the square, or the quadratic formula.';

    expect(nGramJaccardSimilarity(textA, textB)).toBeGreaterThan(0.25);
    expect(tfidfCosineSimilarity(textA, textB)).toBeGreaterThan(0.7);
    expect(minHashSimilarity(textA, textB)).toBeGreaterThanOrEqual(0.25);

    const report = computeAdvisorySimilarityReport(textA, [
      { submissionId: 's2', studentName: 'Peer 1', text: textB },
      { submissionId: 's3', studentName: 'Peer 2', text: textC },
    ]);
    expect(report[0].comparedSubmissionId).toBe('s2');
    expect(report[0].advisoryScorePercent).toBeGreaterThan(report[1].advisoryScorePercent);
    expect(report[0].note).toContain('Teacher contextual review');
  });
});
