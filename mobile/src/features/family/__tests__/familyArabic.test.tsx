import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ComponentType } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import ChildJoin from '../../../../app/child-join';
import ChildMenu from '../../../../app/child-menu';
import ChildPage from '../../../../app/family/[id]';
import FamilyAdd from '../../../../app/family/add';
import ChildDevices from '../../../../app/family/devices';
import GoalSheet from '../../../../app/family/goal';
import Family from '../../../../app/family/index';
import NameSheet from '../../../../app/family/name';
import ParentQuranLockScreen from '../../../../app/family/quran-lock';
import RemoveSheet from '../../../../app/family/remove';
import TargetSheet from '../../../../app/family/target';
import { useInterfaceLanguage } from '../../../i18n/store';
import { useWelcome } from '../../../state/welcome';
import { latinWordsOn } from '../../../test-utils/spokenText';
import { waitFor } from '../../../test-utils/waitFor';
import { CreateProfileForm } from '../CreateProfileForm';

/** What someone who reads only Arabic sees on the Family screens: names and brand words may stay Latin. */

const mockApi = jest.fn();
const mockPermission = { granted: false, canAskAgain: true };
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true, canDismiss: () => false, dismiss: jest.fn() },
  useLocalSearchParams: () => ({ id: 'l2' }),
}));
jest.mock('expo-camera', () => ({ CameraView: () => null, useCameraPermissions: () => [mockPermission, jest.fn()] }));
jest.mock('../../../api/client', () => ({
  ...jest.requireActual('../../../api/client'),
  api: (...a: unknown[]) => mockApi(...a),
}));
jest.mock('../../../api/supabase', () => ({}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const DATA = ['Aisha', 'Yusuf', 'Pixel', 'aisha@example.org', 'Al-Mulk', 'An-Nas', 'yusuf1', 'Wi-Fi', 'QR', 'PIN'];
/** The first letter of a name stands in for a picture. */
const INITIALS = ['A', 'Y'];

const learner = (id: string, name: string, kind: string) => ({
  id, kind, display_name: name, displayName: name, nickname: name, age_band: kind === 'self' ? '18_plus' : 'under_13', ageBand: kind === 'self' ? '18_plus' : 'under_13',
  level: 'reads_slowly', goal: 'memorize', child_mode: false, avatar_key: null,
});
const answers: Record<string, unknown> = {
  '/v1/me': {
    account: { id: 'a1', role: 'learner', display_name: 'Aisha', displayName: 'Aisha' },
    email: 'aisha@example.org', consent: 'confirmed',
    learners: [learner('l1', 'Aisha', 'self'), learner('l2', 'Yusuf', 'child')],
  },
  '/v1/consent': { status: 'none' },
  '/v1/me/parent-pin': { set: false },
  '/v1/learners/l2/hifz/target': { target: null, progress: null },
  '/v1/learners/l2/login': { username: null },
  '/v1/learners/l2/devices': { devices: [{ id: 'd1', label: 'Pixel', lastSeenAt: '2026-11-18T10:00:00Z' }, { id: 'd2', label: 'Pixel', lastSeenAt: null }] },
  '/v1/learners/l2/pairings': { token: 'tok', expiresAt: new Date(Date.now() + 600_000).toISOString() },
};

let client: QueryClient;
const show = (Screen: ComponentType) =>
  render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, bottom: 0, left: 0, right: 0 } }}>
        <Screen />
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
const latin = () => latinWordsOn(screen.toJSON(), DATA).filter((s) => !INITIALS.includes(s));

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } } });
  useWelcome.setState({ done: true });
  useInterfaceLanguage.setState({ account: 'ar', byLearner: {} });
  mockApi.mockReset().mockImplementation(async (path: string) => {
    const known = answers[path.split('?')[0]!];
    if (known === undefined) throw new Error('حدث خطأ');
    return known;
  });
});
afterEach(() => {
  client.clear();
  useInterfaceLanguage.setState({ account: null, byLearner: {} });
});

describe('Family in Arabic', () => {
  it.each<[string, ComponentType, string]>([
    ['the family list', Family, 'إضافة ملف لفرد من العائلة'],
    ["a child's page", ChildPage, 'آخر 14 يومًا'],
    ['the goal sheet', GoalSheet, 'الهدف الرئيسي'],
    ['the name sheet', NameSheet, 'الاسم'],
    ['the remove sheet', RemoveSheet, 'إزالة الملف الشخصي'],
    ['the target sheet', TargetSheet, 'هدف الحفظ'],
    ['the add a child form', FamilyAdd, 'إضافة طفل'],
    ['a child phone joining', ChildJoin, 'امسح رمز والدك'],
    ["a child's menu", ChildMenu, 'تسجيل الخروج (للوالدين فقط)'],
    ['creating a profile', CreateProfileForm, 'بماذا نناديك؟'],
  ])('%s holds no English', async (_name, Screen, landmark) => {
    await show(Screen);
    await waitFor(() => expect(screen.getAllByText(landmark).length).toBeGreaterThan(0));
    expect(latin()).toEqual([]);
  });

  it('the family list holds no English when a child has a memorization target', async () => {
    const path = '/v1/learners/l2/hifz/target';
    const none = answers[path];
    answers[path] = {
      target: { scope: 'juz', juz: 30, from_chapter: null, to_chapter: null, weekly_pace: 5 },
      progress: { total: 564, memorized: 9, this_week: 2, pace_status: 'behind' },
    };
    try {
      await show(Family);
      await waitFor(() => expect(screen.getByText(/564/)).toBeTruthy());
      expect(latin()).toEqual([]);
    } finally {
      answers[path] = none;
    }
  });

  it('signing a child in and their devices hold no English, code and dates included', async () => {
    await show(ChildDevices);
    await waitFor(() => expect(screen.getByText('آخر استخدام 18 نوفمبر 2026')).toBeTruthy());
    expect(screen.getByText('لم يُستخدم بعد')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'عرض الرمز' }));
    await waitFor(() => expect(screen.getByText(/^ينتهي خلال \d+:\d\d$/)).toBeTruthy());
    expect(latin()).toEqual([]);
  });

  it("the parent's Quran Lock page holds no English", async () => {
    await show(ParentQuranLockScreen);
    await waitFor(() => expect(mockApi).toHaveBeenCalledWith(expect.stringContaining('quran-lock')));
    expect(latin()).toEqual([]);
  });

  it('typing a name and PIN on the child phone holds no English', async () => {
    await show(ChildJoin);
    await fireEvent.press(screen.getByText('استخدم اسمًا ورمزًا بدلًا من ذلك'));
    expect(screen.getByText('سجّل الدخول برمزك')).toBeTruthy();
    expect(latin()).toEqual([]);
  });

  it('asks for consent in Arabic when a child is added', async () => {
    await show(FamilyAdd);
    await fireEvent.changeText(screen.getByLabelText('اللقب'), 'Yusuf');
    await fireEvent.press(screen.getByText('أقل من 13 سنة'));
    await fireEvent.press(screen.getByRole('button', { name: 'أضف الطفل' }));
    await waitFor(() => expect(screen.getByText('إذن الوالدين')).toBeTruthy());
    expect(latin()).toEqual([]);
  });
});
