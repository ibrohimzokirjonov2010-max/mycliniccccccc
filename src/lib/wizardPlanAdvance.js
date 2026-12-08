export const WIZARD_SAVE_TIMEOUT_MS = 12000;

/** No priced services means finish the wizard without creating a 0 so'm invoice. */
export function planAdvanceDecision({ serviceCount = 0, price = 0 } = {}) {
  const count = Number(serviceCount) || 0;
  const amount = Number(price) || 0;
  if (count <= 0 || amount <= 0) return { createPlan: false, step: 3 };
  return { createPlan: true, step: 4 };
}

export function withTimeout(promise, ms = WIZARD_SAVE_TIMEOUT_MS, label = 'Saqlash') {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} vaqti tugadi`)), ms);
  });
  return Promise.race([Promise.resolve(promise), timeout]).finally(() => clearTimeout(timer));
}
