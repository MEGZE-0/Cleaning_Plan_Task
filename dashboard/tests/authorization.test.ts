import { describe, expect, it } from 'vitest';
import { isAdministrator } from '../src/utils/authorization';
describe('administrator access policy', () => {
  it('allows only the trusted admin role', () => { expect(isAdministrator({ role: 'admin' })).toBe(true); expect(isAdministrator({ role: 'staff' })).toBe(false); expect(isAdministrator(null)).toBe(false); expect(isAdministrator(undefined)).toBe(false); });
});
