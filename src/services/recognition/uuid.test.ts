import { uuidv4 } from './uuid';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('uuidv4', () => {
  it('produces RFC 4122 version-4 formatted ids', () => {
    for (let i = 0; i < 100; i++) {
      expect(uuidv4()).toMatch(UUID_V4);
    }
  });

  it('produces distinct values', () => {
    const set = new Set(Array.from({ length: 1000 }, () => uuidv4()));
    expect(set.size).toBe(1000);
  });
});
