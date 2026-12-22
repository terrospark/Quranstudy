import { t } from '../../i18n/store';

/** Wording for the Qibla compass. The words live in shared/strings (qibla.*); read at render time. */
export const qiblaText = {
  get qiblaTitle() { return t('qiblaLink'); },
  get qiblaBack() { return t('readerBack'); },
  get qiblaNeedsLocation() { return t('qibla.needsLocation'); },
  get qiblaAllowLocation() { return t('qibla.allowLocation'); },
  get qiblaFindingNorth() { return t('qibla.findingNorth'); },
  get qiblaFacing() { return t('qibla.facing'); },
  get qiblaCalibrate() { return t('qibla.calibrate'); },
};

export function qiblaTurn(degrees: number, right: boolean): string {
  return t(right ? 'qibla.turnRight' : 'qibla.turnLeft', { degrees });
}

export function qiblaDistance(place: string, km: string): string {
  return t('qibla.distance', { place, km });
}

export function qiblaBearingLine(degrees: number): string {
  return t('qibla.bearing', { degrees });
}
