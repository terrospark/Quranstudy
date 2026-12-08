import { speechOnDevice } from '../../../native/jariyaUI';
import { voiceCommandsOnDevice } from '../voiceOnDevice';

jest.mock('../../../native/jariyaUI', () => ({ speechOnDevice: jest.fn() }));

const speechOnDeviceMock = speechOnDevice as jest.Mock;
const speech = (supported: boolean) => ({ supportsOnDeviceRecognition: jest.fn(() => supported) });

describe('voiceCommandsOnDevice', () => {
  beforeEach(() => jest.clearAllMocks());

  it('iOS asks Apple about English on the phone', () => {
    speechOnDeviceMock.mockReturnValue(true);
    expect(voiceCommandsOnDevice(speech(false), { OS: 'ios', Version: '18.0' })).toBe(true);
    expect(speechOnDeviceMock).toHaveBeenCalledWith('en-US');
  });

  it('iOS is off when Apple cannot do it on the phone, or the build lacks the check', () => {
    speechOnDeviceMock.mockReturnValue(false);
    expect(voiceCommandsOnDevice(speech(true), { OS: 'ios', Version: '18.0' })).toBe(false);
  });

  it('Android 13 and up needs the library to report on-device recognition', () => {
    expect(voiceCommandsOnDevice(speech(true), { OS: 'android', Version: 33 })).toBe(true);
    expect(voiceCommandsOnDevice(speech(true), { OS: 'android', Version: 35 })).toBe(true);
    expect(voiceCommandsOnDevice(speech(false), { OS: 'android', Version: 34 })).toBe(false);
  });

  it('Android 12 and below uses the network recogniser, so it is off', () => {
    const s = speech(true);
    expect(voiceCommandsOnDevice(s, { OS: 'android', Version: 32 })).toBe(false);
    expect(s.supportsOnDeviceRecognition).not.toHaveBeenCalled();
  });

  it('is off when the speech module is missing (Expo Go) on Android', () => {
    expect(voiceCommandsOnDevice(null, { OS: 'android', Version: 34 })).toBe(false);
  });

  it('is off if the library check throws', () => {
    const throwing = { supportsOnDeviceRecognition: () => { throw new Error('x'); } };
    expect(voiceCommandsOnDevice(throwing, { OS: 'android', Version: 34 })).toBe(false);
  });

  it('is off on any other platform', () => {
    expect(voiceCommandsOnDevice(speech(true), { OS: 'web', Version: 0 })).toBe(false);
  });
});
