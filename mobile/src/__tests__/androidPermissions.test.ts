import app from '../../app.json';

describe('Android permissions in app.json', () => {
  it('leaves out exact location, which expo-location adds by itself and Jariya does not need', () => {
    expect(app.expo.android.blockedPermissions).toContain('android.permission.ACCESS_FINE_LOCATION');
  });

  it('keeps approximate location, used for prayer times, the Qibla and mosques nearby', () => {
    expect(app.expo.android.blockedPermissions).not.toContain('android.permission.ACCESS_COARSE_LOCATION');
  });
});
