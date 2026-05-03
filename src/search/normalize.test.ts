import { normalizeText } from './normalize';

describe('normalizeText', () => {
  it('lowercases text', () => {
    expect(normalizeText('ABC')).toBe('abc');
  });

  it('trims leading and trailing whitespace', () => {
    expect(normalizeText('  hello  ')).toBe('hello');
  });

  it('collapses multiple spaces into one', () => {
    expect(normalizeText('hello   world')).toBe('hello world');
  });

  it('strips Polish diacritics', () => {
    expect(normalizeText('ą')).toBe('a');
    expect(normalizeText('ć')).toBe('c');
    expect(normalizeText('ę')).toBe('e');
    expect(normalizeText('ł')).toBe('l');
    expect(normalizeText('ń')).toBe('n');
    expect(normalizeText('ó')).toBe('o');
    expect(normalizeText('ś')).toBe('s');
    expect(normalizeText('ź')).toBe('z');
    expect(normalizeText('ż')).toBe('z');
  });

  it('normalizes kość to kosc', () => {
    expect(normalizeText('kość')).toBe('kosc');
  });

  it('leaves plain latin unchanged', () => {
    expect(normalizeText('kosz')).toBe('kosz');
  });

  it('handles mixed case with diacritics', () => {
    expect(normalizeText('Łódź')).toBe('lodz');
  });
});
