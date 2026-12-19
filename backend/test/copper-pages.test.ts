import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync(new URL('../../site/copper/landing.html', import.meta.url), 'utf8');

describe('Copper public tour', () => {
  it('compiles the inline tour and keeps its startup check in the initializing script', () => {
    const scripts = Array.from(source.matchAll(/<script>([\s\S]*?)<\/script>/g), m => m[1] ?? '');
    expect(scripts.length).toBeGreaterThan(0);
    for (const js of scripts) expect(() => new Function(js)).not.toThrow();
    expect(scripts.find(js => js.includes('window.landingReady=true'))).toContain('window.frameElement.publicTotals');
  });
  it('uses public totals and delegates account actions to the existing gate', () => {
    expect(source).toContain('href="#access-signin"');
    expect(source).toContain('window.frameElement?.openAccount');
    expect(source).not.toMatch(/live-(news|events)\.json|markets\.json|postings\.json|SUPABASE_SERVICE/);
  });
});
