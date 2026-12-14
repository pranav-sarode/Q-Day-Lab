import { describe, expect, it } from 'vitest';
import { PACKAGE } from '../src/index';

describe('@qday/proof', () => {
  it('is wired up', () => {
    expect(PACKAGE).toBe('@qday/proof');
  });
});