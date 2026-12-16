const STORAGE_KEY = 'vitalflow-data';
const COLLECTION_KEYS = ['donors', 'banks', 'hospitals', 'stock', 'recipients', 'requests', 'donations', 'appointments'];

export function emptyData() {
  return Object.fromEntries(COLLECTION_KEYS.map((key) => [key, []]));
}

export async function loadSeedData() {
  const { seed } = await import('../../seed.js');
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return saved ? { ...structuredClone(seed), ...saved } : structuredClone(seed);
  } catch {
    return structuredClone(seed);
  }
}

export function saveSeedData(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}
