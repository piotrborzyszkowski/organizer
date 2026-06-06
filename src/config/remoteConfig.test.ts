import {
  REMOTE_CONFIG_DEFAULTS,
  parseRemoteConfig,
} from './remoteConfigDefaults';

describe('parseRemoteConfig', () => {
  const base = { ...REMOTE_CONFIG_DEFAULTS };

  it('falls back to defaults when payload is not an object', () => {
    expect(parseRemoteConfig(base, null).config).toEqual(base);
    expect(parseRemoteConfig(base, 'nope').config).toEqual(base);
    expect(parseRemoteConfig(base, 42).config).toEqual(base);
    expect(parseRemoteConfig(base, undefined).config.ItemAddingStartFromCamera).toBe(false);
  });

  it('overrides the default with a valid hosted value (values wrapper)', () => {
    const parsed = parseRemoteConfig(base, {
      version: 3,
      values: { ItemAddingStartFromCamera: true },
    });
    expect(parsed.config.ItemAddingStartFromCamera).toBe(true);
    expect(parsed.version).toBe(3);
  });

  it('tolerates a flat object without the values wrapper', () => {
    const parsed = parseRemoteConfig(base, { ItemAddingStartFromCamera: true });
    expect(parsed.config.ItemAddingStartFromCamera).toBe(true);
    expect(parsed.version).toBeNull();
  });

  it('keeps the default when a value has the wrong type', () => {
    const parsed = parseRemoteConfig(base, {
      values: { ItemAddingStartFromCamera: 'yes' },
    });
    expect(parsed.config.ItemAddingStartFromCamera).toBe(false);
  });

  it('ignores unknown fields without corrupting known config', () => {
    const parsed = parseRemoteConfig(base, {
      values: { ItemAddingStartFromCamera: true, SomeFutureFlag: 123 },
    });
    expect(parsed.config.ItemAddingStartFromCamera).toBe(true);
    expect(parsed.config as unknown as Record<string, unknown>).not.toHaveProperty('SomeFutureFlag');
  });

  it('does not mutate the base defaults', () => {
    parseRemoteConfig(base, { values: { ItemAddingStartFromCamera: true } });
    expect(REMOTE_CONFIG_DEFAULTS.ItemAddingStartFromCamera).toBe(false);
  });
});
