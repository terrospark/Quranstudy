import type { MessageKey } from '../../i18n/generated/catalog';
import { t } from '../../i18n/store';

type Params = Record<string, string | number>;
type FamilyKey = Extract<MessageKey, `family.${string}`> extends `family.${infer K}` ? K : never;
type ChildDeviceKey = Extract<MessageKey, `childDevice.${string}`> extends `childDevice.${infer K}` ? K : never;

/** Wording of the Family screens, from the `family.*` strings in the interface language. */
export const familyText = (key: FamilyKey, params?: Params): string => t(`family.${key}` as MessageKey, params);

/** Wording a child sees on their own phone, from the `childDevice.*` strings. */
export const childDeviceText = (key: ChildDeviceKey, params?: Params): string => t(`childDevice.${key}` as MessageKey, params);
