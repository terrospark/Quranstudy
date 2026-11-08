import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/providers.dart';

enum Appearance { system, light, dark }

typedef ThemeSettingsState = ({JariyaFamily family, Appearance appearance, bool reduceGlass});

const _kTheme = 'jariya.theme';
const _kAppearance = 'jariya.appearance';
const _kReduceGlass = 'jariya.reduceGlass';

final themeSettingsProvider = NotifierProvider<ThemeSettings, ThemeSettingsState>(
  ThemeSettings.new,
);

class ThemeSettings extends Notifier<ThemeSettingsState> {
  @override
  ThemeSettingsState build() {
    final p = ref.watch(sharedPreferencesProvider);
    return (
      family: JariyaFamily.values.asNameMap()[p.getString(_kTheme)] ?? JariyaFamily.noor,
      appearance: Appearance.values.asNameMap()[p.getString(_kAppearance)] ?? Appearance.system,
      reduceGlass: p.getBool(_kReduceGlass) ?? false,
    );
  }

  void setFamily(JariyaFamily family) {
    unawaited(ref.read(sharedPreferencesProvider).setString(_kTheme, family.name));
    state = (family: family, appearance: state.appearance, reduceGlass: state.reduceGlass);
  }

  void setAppearance(Appearance appearance) {
    unawaited(ref.read(sharedPreferencesProvider).setString(_kAppearance, appearance.name));
    state = (family: state.family, appearance: appearance, reduceGlass: state.reduceGlass);
  }

  // Mirrors SwitchListTile.onChanged, which passes the new value positionally.
  // ignore: avoid_positional_boolean_parameters
  void setReduceGlass(bool value) {
    unawaited(ref.read(sharedPreferencesProvider).setBool(_kReduceGlass, value));
    state = (family: state.family, appearance: state.appearance, reduceGlass: value);
  }
}

extension AppearanceMode on Appearance {
  ThemeMode get themeMode => switch (this) {
    Appearance.system => ThemeMode.system,
    Appearance.light => ThemeMode.light,
    Appearance.dark => ThemeMode.dark,
  };
}
