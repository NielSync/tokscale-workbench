import type { TokenBreakdown } from '../types';

export type TokenPartKey = keyof TokenBreakdown;

export const TOKEN_PARTS: { key: TokenPartKey; label: string; short: string; color: string }[] = [
  { key: 'input', label: 'Input', short: 'In', color: '#4263eb' },
  { key: 'output', label: 'Output', short: 'Out', color: '#ff7547' },
  { key: 'cacheRead', label: 'Cache read', short: 'Cache', color: '#8dbd3f' },
  { key: 'cacheWrite', label: 'Cache write', short: 'Write', color: '#e6ae3a' },
  { key: 'reasoning', label: 'Reasoning', short: 'Think', color: '#8b6fd6' },
];

export const CLIENT_COLORS: Record<string, string> = {
  claude: '#e56a3d',
  'claude-code': '#e56a3d',
  codex: '#3f63e8',
  opencode: '#7ba834',
  gemini: '#d99a23',
  cursor: '#8366d8',
  copilot: '#2f9e8f',
  amp: '#d2547d',
  droid: '#3d8fbd',
  goose: '#b27332',
  cline: '#5b8def',
  default: '#6e7a70',
};

const FALLBACK_COLORS = ['#d2547d', '#3d8fbd', '#8366d8', '#2f9e8f', '#b27332', '#5b8def'];

export function clientColor(client: string): string {
  const key = client.toLowerCase();
  if (CLIENT_COLORS[key]) return CLIENT_COLORS[key];
  let hash = 0;
  for (let index = 0; index < key.length; index += 1) {
    hash = (hash * 31 + key.charCodeAt(index)) >>> 0;
  }
  return FALLBACK_COLORS[hash % FALLBACK_COLORS.length];
}

export function softColor(hex: string, alpha = '1f'): string {
  return /^#[0-9a-f]{6}$/i.test(hex) ? `${hex}${alpha}` : hex;
}

export function partValue(tokens: TokenBreakdown, key: TokenPartKey): number {
  return tokens[key];
}
