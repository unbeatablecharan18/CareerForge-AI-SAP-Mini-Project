import { randomBytes } from 'node:crypto';

export function sessionSecret(env: NodeJS.ProcessEnv) {
  const secret = env.AUTH_SECRET?.trim();
  if (env.NODE_ENV === 'production' && (!secret || secret.length < 32)) {
    throw new Error('Set a new random AUTH_SECRET of at least 32 characters before starting production.');
  }
  return secret || randomBytes(32).toString('hex');
}

export function readStore<T extends object>(data: string, defaults: T): T {
  const parsed = JSON.parse(data);
  if (!parsed || !Array.isArray(parsed.users)) throw new Error('Invalid user store');
  for (const key of Object.keys(defaults)) {
    if (Object.hasOwn(parsed, key) && !Array.isArray(parsed[key])) {
      throw new Error('Invalid database collection: ' + key);
    }
  }
  return { ...defaults, ...parsed };
}

export function scoreAnswer(value: unknown) {
  if (!value || typeof value !== 'object') return null;
  const result = value as Record<string, unknown>;
  const weights = { technicalAccuracy: 30, problemSolving: 25, completeness: 20, roleRelevance: 15, communication: 10 };
  let total = 0;
  for (const [key, weight] of Object.entries(weights)) {
    const score = result[key];
    if (typeof score !== 'number' || !Number.isFinite(score) || score < 0 || score > 10) return null;
    total += score * weight;
  }
  for (const field of ['strengths', 'missingConcepts']) {
    const list = result[field];
    if (!Array.isArray(list) || !list.every(item => typeof item === 'string')) return null;
  }
  for (const key of ['technicalCorrection', 'improvementAdvice', 'betterAnswerStructure', 'followUpQuestion']) {
    if (result[key] != null && typeof result[key] !== 'string') return null;
  }
  return Math.round(total / 10);
}

export function disabledDemo(id: string, mode = process.env.NODE_ENV) {
  return mode === 'production' && (id === 'usr_admin_master' || id === 'usr_candidate_demo');
}
