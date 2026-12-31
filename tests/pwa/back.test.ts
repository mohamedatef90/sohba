import { describe, expect, it } from 'vitest';
import { answerBack, onBack } from '@/lib/back';

describe("the phone's back button", () => {
  it('closes the last thing opened, then the one under it', () => {
    const closed: string[] = [];
    const offA = onBack(() => { closed.push('a'); offA(); });
    const offB = onBack(() => { closed.push('b'); offB(); });
    expect(answerBack('/')).toBe('handled');
    expect(answerBack('/')).toBe('handled');
    expect(closed).toEqual(['b', 'a']);
    expect(answerBack('/')).toBe('home');
  });

  it('leaves the app from home only', () => {
    expect(answerBack('/')).toBe('home');
    expect(answerBack('/quran/')).toBe('go');
  });
});
