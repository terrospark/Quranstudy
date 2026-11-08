describe('config', () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it('uses the LAN defaults when no env is set', () => {
    delete process.env.EXPO_PUBLIC_API_BASE_URL;
    delete process.env.EXPO_PUBLIC_SUPABASE_URL;
    jest.isolateModules(() => {
      const { config } = jest.requireActual<typeof import('../config')>('../config');
      expect(config.apiBaseUrl).toBe('http://192.168.68.164:3001');
      expect(config.supabaseUrl).toBe('http://192.168.68.164:54321');
    });
  });

  it('uses EXPO_PUBLIC_API_BASE_URL when set', () => {
    process.env.EXPO_PUBLIC_API_BASE_URL = 'http://example.test:9999';
    jest.isolateModules(() => {
      const { config } = jest.requireActual<typeof import('../config')>('../config');
      expect(config.apiBaseUrl).toBe('http://example.test:9999');
    });
  });
});
