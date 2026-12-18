import { api } from '../../../api/client';
import { useAdhkar } from '../../../state/adhkar';
import { AUDIO_CHECK_MS, dhikrAudioUrl, parseAdhkarAudio, refreshAdhkarAudio } from '../audioSource';

jest.mock('../../../api/client', () => ({ api: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const mockApi = api as jest.MockedFunction<typeof api>;
const INITIAL = useAdhkar.getInitialState();
const AUDIO = { baseUrl: 'https://audio.example.org/hisn', ids: [1, 75] };

beforeEach(() => {
  mockApi.mockReset();
  useAdhkar.setState(INITIAL, true);
});

describe('parseAdhkarAudio', () => {
  it('reads the server answer', () => {
    expect(parseAdhkarAudio({ base_url: 'https://audio.example.org/hisn', ids: [1, 75] })).toEqual(AUDIO);
  });

  it('is null when the server offers no audio, or answers nonsense', () => {
    expect(parseAdhkarAudio({ base_url: null, ids: [] })).toBeNull();
    expect(parseAdhkarAudio('nope')).toBeNull();
    expect(parseAdhkarAudio(null)).toBeNull();
  });
});

describe('dhikrAudioUrl', () => {
  it('is the file of a recorded dhikr, and null otherwise', () => {
    expect(dhikrAudioUrl(AUDIO, 75)).toBe('https://audio.example.org/hisn/75.mp3');
    expect(dhikrAudioUrl(AUDIO, 2)).toBeNull();
    expect(dhikrAudioUrl(null, 75)).toBeNull();
  });
});

describe('refreshAdhkarAudio', () => {
  it('asks the server and keeps the answer', async () => {
    mockApi.mockResolvedValue({ base_url: AUDIO.baseUrl, ids: AUDIO.ids });
    await refreshAdhkarAudio(5000);
    expect(mockApi).toHaveBeenCalledWith('/v1/adhkar/audio');
    expect(useAdhkar.getState()).toMatchObject({ audio: AUDIO, audioCheckedAt: 5000 });
  });

  it('asks at most once an hour, and once for calls made together', async () => {
    mockApi.mockResolvedValue({ base_url: AUDIO.baseUrl, ids: AUDIO.ids });
    await Promise.all([refreshAdhkarAudio(5000), refreshAdhkarAudio(5000)]);
    await refreshAdhkarAudio(5000 + AUDIO_CHECK_MS - 1);
    expect(mockApi).toHaveBeenCalledTimes(1);
    await refreshAdhkarAudio(5000 + AUDIO_CHECK_MS);
    expect(mockApi).toHaveBeenCalledTimes(2);
  });

  it('keeps the list it has when offline', async () => {
    useAdhkar.setState({ audio: AUDIO, audioCheckedAt: 1 });
    mockApi.mockRejectedValue(new Error('offline'));
    await refreshAdhkarAudio(1 + AUDIO_CHECK_MS);
    expect(useAdhkar.getState()).toMatchObject({ audio: AUDIO, audioCheckedAt: 1 });
  });

  it('forgets the list when the server says there is none', async () => {
    useAdhkar.setState({ audio: AUDIO, audioCheckedAt: 1 });
    mockApi.mockResolvedValue({ base_url: null, ids: [] });
    await refreshAdhkarAudio(1 + AUDIO_CHECK_MS);
    expect(useAdhkar.getState().audio).toBeNull();
  });
});
