import { seed } from '../../seed.js';

const STORAGE_KEY = 'vitalflow-data';

export function emptyData() {
  return Object.fromEntries(Object.keys(seed).map((key) => [key, []]));
}

export function loadSeedData() {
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
