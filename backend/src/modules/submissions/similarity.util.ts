/**
 * Advisory Text Similarity Engine (PDF Section 6.2, Page 10):
 * Supports tokenization, normalization, N-gram overlap, TF-IDF cosine similarity, and MinHash shingling.
 * IMPORTANT: Similarity scores are advisory signals only and NEVER trigger automatic plagiarism/disciplinary actions.
 */

export function normalizeAndTokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1);
}

export function buildNGrams(tokens: string[], n = 3): Set<string> {
  const grams = new Set<string>();
  if (tokens.length < n) {
    if (tokens.length > 0) grams.add(tokens.join(' '));
    return grams;
  }
  for (let i = 0; i <= tokens.length - n; i++) {
    grams.add(tokens.slice(i, i + n).join(' '));
  }
  return grams;
}

export function nGramJaccardSimilarity(textA: string, textB: string, n = 3): number {
  const gramsA = buildNGrams(normalizeAndTokenize(textA), n);
  const gramsB = buildNGrams(normalizeAndTokenize(textB), n);
  if (gramsA.size === 0 || gramsB.size === 0) return 0;
  let intersection = 0;
  for (const g of gramsA) {
    if (gramsB.has(g)) intersection++;
  }
  const union = gramsA.size + gramsB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function tfidfCosineSimilarity(textA: string, textB: string, corpus: string[] = []): number {
  const docs = [textA, textB, ...corpus].map(normalizeAndTokenize);
  const vocab = new Set<string>();
  docs.forEach((d) => d.forEach((t) => vocab.add(t)));
  const N = docs.length;

  const idf = new Map<string, number>();
  for (const term of vocab) {
    let df = 0;
    for (const d of docs) {
      if (d.includes(term)) df++;
    }
    idf.set(term, Math.log((N + 1) / (df + 1)) + 1);
  }

  const vectorize = (tokens: string[]): Map<string, number> => {
    const tf = new Map<string, number>();
    for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
    const vec = new Map<string, number>();
    for (const [term, count] of tf.entries()) {
      vec.set(term, (count / Math.max(tokens.length, 1)) * (idf.get(term) ?? 1));
    }
    return vec;
  };

  const vecA = vectorize(docs[0]);
  const vecB = vectorize(docs[1]);

  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const [term, w] of vecA.entries()) {
    normA += w * w;
    if (vecB.has(term)) dot += w * (vecB.get(term) ?? 0);
  }
  for (const w of vecB.values()) normB += w * w;
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function fnv1aHash(str: string, seed: number): number {
  let hash = 0x811c9dc5 ^ seed;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function minHashSignature(text: string, numHashes = 32, shingleSize = 3): number[] {
  const shingles = Array.from(buildNGrams(normalizeAndTokenize(text), shingleSize));
  const sig = new Array(numHashes).fill(0xffffffff);
  for (let i = 0; i < numHashes; i++) {
    for (const s of shingles) {
      const h = fnv1aHash(s, i + 1);
      if (h < sig[i]) sig[i] = h;
    }
  }
  return sig;
}

export function minHashSimilarity(textA: string, textB: string): number {
  const sigA = minHashSignature(textA);
  const sigB = minHashSignature(textB);
  let matches = 0;
  for (let i = 0; i < sigA.length; i++) {
    if (sigA[i] === sigB[i]) matches++;
  }
  return matches / sigA.length;
}

export function computeAdvisorySimilarityReport(
  targetText: string,
  peerTexts: { submissionId: string; studentName: string; text: string }[],
) {
  const corpus = peerTexts.map((p) => p.text);
  return peerTexts
    .map((peer) => {
      const ngramOverlap = nGramJaccardSimilarity(targetText, peer.text);
      const cosine = tfidfCosineSimilarity(targetText, peer.text, corpus);
      const minHash = minHashSimilarity(targetText, peer.text);
      const combinedPercent = Math.round(((ngramOverlap + cosine + minHash) / 3) * 10000) / 100;
      return {
        comparedSubmissionId: peer.submissionId,
        ngramOverlapPercent: Math.round(ngramOverlap * 10000) / 100,
        cosineSimilarityPercent: Math.round(cosine * 10000) / 100,
        minHashSimilarityPercent: Math.round(minHash * 10000) / 100,
        advisoryScorePercent: combinedPercent,
        note: 'Advisory signal only. Teacher contextual review is required.',
      };
    })
    .sort((a, b) => b.advisoryScorePercent - a.advisoryScorePercent);
}
