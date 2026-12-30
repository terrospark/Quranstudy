describe('config', () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it('uses the LAN defaults when no env is set', () => {
    delete process.env.EXPO_PUBLIC_API_BASE_URL;
    delete process.env.EXPO_PUBLIC_SUPABASE_URL;
    delete process.env.EXPO_PUBLIC_WEB_URL;
    jest.isolateModules(() => {
      const { config } = jest.requireActual<typeof import('../config')>('../config');
      expect(config.apiBaseUrl).toBe('http://192.168.68.120:3000');
      expect(config.supabaseUrl).toBe('http://192.168.68.120:54321');
      expect(config.webUrl).toBe('http://192.168.68.120:8081');
    });
  });

  it('keeps the roadmap off unless EXPO_PUBLIC_ROADMAP=1', () => {
    delete process.env.EXPO_PUBLIC_ROADMAP;
    jest.isolateModules(() => {
      expect(jest.requireActual<typeof import('../config')>('../config').config.roadmapEnabled).toBe(false);
    });
    process.env.EXPO_PUBLIC_ROADMAP = '1';
    jest.isolateModules(() => {
      expect(jest.requireActual<typeof import('../config')>('../config').config.roadmapEnabled).toBe(true);
    });
  });

  it('keeps Quran Lock off unless EXPO_PUBLIC_QURAN_LOCK=1', () => {
    delete process.env.EXPO_PUBLIC_QURAN_LOCK;
    jest.isolateModules(() => {
      expect(jest.requireActual<typeof import('../config')>('../config').config.quranLockEnabled).toBe(false);
    });
    process.env.EXPO_PUBLIC_QURAN_LOCK = '1';
    jest.isolateModules(() => {
      expect(jest.requireActual<typeof import('../config')>('../config').config.quranLockEnabled).toBe(true);
    });
  });

  it('uses EXPO_PUBLIC_API_BASE_URL when set', () => {
    process.env.EXPO_PUBLIC_API_BASE_URL = 'http://example.test:9999';
    jest.isolateModules(() => {
      const { config } = jest.requireActual<typeof import('../config')>('../config');
      expect(config.apiBaseUrl).toBe('http://example.test:9999');
    });
  });

  it('uses EXPO_PUBLIC_WEB_URL when set', () => {
    process.env.EXPO_PUBLIC_WEB_URL = 'https://jariya.example';
    jest.isolateModules(() => {
      const { config } = jest.requireActual<typeof import('../config')>('../config');
      expect(config.webUrl).toBe('https://jariya.example');
    });
  });
});
