/**
 * The one place the native-only packages are mocked for jest. Plain Views, Texts
 * and Pressables that keep roles, labels and selection so tests can drive them.
 */
jest.mock('@expo/ui/swift-ui', () => {
  const React = jest.requireActual('react');
  const { Pressable, Switch, Text: RNText, TextInput, View } = jest.requireActual('react-native');

  const mod = (props: Record<string, any>, type: string) =>
    (props.modifiers as { $type: string; params?: unknown[] }[] | undefined)?.find((m) => m.$type === type);
  const a11yLabel = (props: Record<string, any>) => mod(props, 'accessibilityLabel')?.params?.[0] as string | undefined;
  const isDisabled = (props: Record<string, any>) => {
    const d = mod(props, 'disabled');
    return d ? d.params?.[0] !== false : false;
  };

  /**
   * A plain view that keeps what tests drive: a tap gesture makes it a button named by its
   * accessibility label; modifiers stay readable as a prop.
   */
  const view = (name: string) => {
    const Component = (props: Record<string, any>) => {
      const tap = mod(props, 'onTapGesture');
      const longPress = mod(props, 'onLongPressGesture');
      const label = a11yLabel(props);
      if (tap) {
        return React.createElement(
          Pressable,
          {
            testID: props.testID,
            accessibilityRole: 'button',
            accessibilityLabel: label,
            onPress: tap.params?.[0],
            onLongPress: longPress?.params?.[0],
            modifiers: props.modifiers,
          },
          props.children,
        );
      }
      return React.createElement(
        View,
        {
          testID: props.testID,
          accessibilityLabel: label,
          accessible: label ? true : undefined,
          accessibilityElementsHidden: mod(props, 'accessibilityHidden')?.params?.[0] === true ? true : undefined,
          modifiers: props.modifiers,
          minLength: props.minLength,
          alignment: props.alignment,
        },
        props.children,
      );
    };
    Component.displayName = name;
    return Component;
  };

  const Host = ({ style, colorScheme, testID, matchContents, children }: { style?: unknown; colorScheme?: unknown; testID?: string; matchContents?: unknown; children?: unknown }) =>
    React.createElement(View, { testID: testID ?? 'swiftui-host', style, colorScheme, matchContents }, children);

  const Text = (props: Record<string, any>) =>
    React.createElement(RNText, { modifiers: props.modifiers, accessibilityLabel: a11yLabel(props), testID: props.testID }, props.children);

  const Button = (props: Record<string, any> & { label?: string; onPress?: () => void; systemImage?: string }) =>
    React.createElement(
      Pressable,
      {
        testID: props.testID,
        accessibilityRole: 'button',
        accessibilityLabel: a11yLabel(props) ?? props.label,
        accessibilityState: { disabled: isDisabled(props) },
        disabled: isDisabled(props),
        onPress: props.onPress,
        modifiers: props.modifiers,
      },
      props.label ? React.createElement(RNText, null, props.label) : props.children,
    );

  const Image = (props: Record<string, any> & { systemName?: string; onPress?: () => void }) =>
    React.createElement(props.onPress ? Pressable : View, {
      testID: props.testID ?? `symbol-${props.systemName}`,
      accessibilityRole: props.onPress ? 'button' : undefined,
      accessibilityLabel: a11yLabel(props),
      onPress: props.onPress,
      modifiers: props.modifiers,
    });

  const gauge = (name: string) => {
    const Component = (props: Record<string, any> & { value?: number | null; min?: number; max?: number }) =>
      React.createElement(
        View,
        {
          testID: props.testID ?? name.toLowerCase(),
          accessible: true,
          accessibilityRole: 'progressbar',
          accessibilityLabel: a11yLabel(props),
          accessibilityValue: { min: props.min ?? 0, max: props.max ?? 1, now: props.value ?? undefined },
          modifiers: props.modifiers,
        },
        // As on the device: the centre shows currentValueLabel; children are the gauge's label slot.
        name === 'Gauge' ? props.currentValueLabel : props.children,
      );
    Component.displayName = name;
    return Component;
  };

  const ContentUnavailableView = (props: Record<string, any> & { title?: string; description?: string; actions?: unknown }) =>
    React.createElement(
      View,
      { testID: props.testID ?? 'content-unavailable' },
      props.title ? React.createElement(RNText, { accessibilityRole: 'header' }, props.title) : null,
      props.description ? React.createElement(RNText, null, props.description) : null,
      props.actions,
    );

  const Toolbar = Object.assign(
    (props: Record<string, any>) => React.createElement(View, { testID: 'swift-toolbar' }, props.children),
    {
      displayName: 'Toolbar',
      Content: Object.assign(
        (props: Record<string, any>) => React.createElement(View, { testID: 'swift-toolbar-content' }, props.children),
        { displayName: 'Toolbar.Content' },
      ),
    },
  );

  const Toggle = (props: Record<string, any> & { isOn?: boolean; label?: string; onIsOnChange?: (v: boolean) => void }) =>
    React.createElement(Switch, {
      testID: props.testID,
      accessibilityLabel: a11yLabel(props) ?? props.label,
      value: props.isOn,
      onValueChange: props.onIsOnChange,
    });

  const Picker = ({
    label,
    selection,
    onSelectionChange,
    modifiers,
    children,
  }: {
    label?: string;
    selection?: unknown;
    onSelectionChange?: (v: unknown) => void;
    modifiers?: unknown;
    children?: unknown;
  }) =>
    React.createElement(
      View,
      { testID: 'swiftui-picker', accessibilityRole: 'radiogroup', accessibilityLabel: label, modifiers },
      (React.Children.toArray(children) as {
        props: { modifiers?: { $type: string; value?: unknown }[]; children?: unknown };
      }[]).map((child, i) => {
        const tag = child.props.modifiers?.find((m) => m.$type === 'tag')?.value;
        return React.createElement(
          Pressable,
          {
            key: i,
            accessibilityRole: 'radio',
            accessibilityLabel: String(child.props.children),
            accessibilityState: { selected: tag === selection },
            onPress: () => onSelectionChange?.(tag),
          },
          child,
        );
      }),
    );

  // A slider that keeps its label, spoken value and change callback so tests can drive it.
  const Slider = (props: Record<string, any>) =>
    React.createElement(View, {
      testID: props.testID,
      accessible: true,
      accessibilityRole: 'adjustable',
      accessibilityLabel: a11yLabel(props),
      accessibilityValue: { text: String(mod(props, 'accessibilityValue')?.params?.[0] ?? props.value) },
      onValueChange: props.onValueChange,
    });

  // A text field that keeps its label, placeholder and change callback so tests can type into it.
  const TextField = (props: Record<string, any>) =>
    React.createElement(TextInput, {
      testID: props.testID,
      accessibilityLabel: a11yLabel(props) ?? props.placeholder,
      placeholder: props.placeholder,
      onChangeText: props.onTextChange,
    });

  const LazyVStack: Record<string, any> = view('LazyVStack');
  const ForEach = ({ data, children }: Record<string, any>) =>
    React.createElement(React.Fragment, null, ...(data as unknown[]).map((item: unknown, index: number) => children({ item, index })));
  ForEach.displayName = 'ForEach';
  LazyVStack.ForEach = ForEach;
  const LazyHStack: Record<string, any> = view('LazyHStack');
  LazyHStack.ForEach = LazyVStack.ForEach;

  return {
    Host,
    Text,
    Picker,
    Button,
    Image,
    Toggle,
    ContentUnavailableView,
    Gauge: gauge('Gauge'),
    ProgressView: gauge('ProgressView'),
    LazyVStack,
    LazyHStack,
    Slider,
    TextField,
    Switch: Toggle,
    Menu: view('Menu'),
    ContextMenu: view('ContextMenu'),
    BottomSheet: view('BottomSheet'),
    Group: view('Group'),
    VStack: view('VStack'),
    HStack: view('HStack'),
    ZStack: view('ZStack'),
    Background: Object.assign(view('Background'), { Content: view('Background.Content') }),
    ScrollView: view('ScrollView'),
    Spacer: view('Spacer'),
    Section: view('Section'),
    List: view('List'),
    Label: view('Label'),
    Divider: view('Divider'),
    NavigationStack: view('NavigationStack'),
    Toolbar,
    ToolbarItem: view('ToolbarItem'),
    GlassEffectContainer: view('GlassEffectContainer'),
    RNHostView: view('RNHostView'),
    Circle: view('Circle'),
    Capsule: view('Capsule'),
    Rectangle: view('Rectangle'),
    RoundedRectangle: view('RoundedRectangle'),
    UnevenRoundedRectangle: view('UnevenRoundedRectangle'),
  };
});

jest.mock('@expo/ui/swift-ui/modifiers', () => {
  const modifier = (name: string) => (...params: unknown[]) => ({ $type: name, params });
  return new Proxy(
    { __esModule: true },
    {
      get: (target, name) => {
        if (name === 'tag') return (value: unknown) => ({ $type: 'tag', value });
        if (name === 'shapes') return { rectangle: () => ({ $type: 'rectangle' }), roundedRectangle: (p: unknown) => ({ $type: 'roundedRectangle', p }) };
        // Animation factories return an opaque descriptor consumed by the `animation` modifier.
        if (name === 'Animation') {
          const factory = (kind: string) => (params?: unknown) => ({ $type: 'animationPreset', kind, params });
          return { spring: factory('spring'), snappy: factory('snappy'), smooth: factory('smooth'), easeInOut: factory('easeInOut'), default: { $type: 'animationPreset', kind: 'default' } };
        }
        if (typeof name !== 'string' || name in target) return Reflect.get(target, name);
        return modifier(name);
      },
    },
  );
});

jest.mock('expo-symbols', () => {
  const React = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  return {
    SymbolView: ({
      name,
      tintColor,
      size,
      weight,
    }: {
      name: string;
      tintColor?: string;
      size?: number;
      weight?: string;
    }) =>
      // The real view draws `fallback` only where SF Symbols are missing; on the
      // devices these tests stand in for, the symbol itself shows.
      React.createElement(View, { testID: `symbol-${name}`, name, tintColor, size, weight }),
  };
});

jest.mock('expo-glass-effect', () => {
  const React = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  return {
    GlassView: (props: Record<string, unknown>) =>
      React.createElement(View, { ...props, testID: 'glass-view' }),
    GlassContainer: (props: Record<string, unknown>) => React.createElement(View, props),
    isLiquidGlassAvailable: jest.fn(() => false),
  };
});

jest.mock('expo-notifications', () => ({
  SchedulableTriggerInputTypes: { DATE: 'date' },
  getAllScheduledNotificationsAsync: jest.fn().mockResolvedValue([]),
  cancelScheduledNotificationAsync: jest.fn().mockResolvedValue(undefined),
  getPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  requestPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  scheduleNotificationAsync: jest.fn().mockResolvedValue('scheduled-id'),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  getLastNotificationResponseAsync: jest.fn().mockResolvedValue(null),
}));

jest.mock('expo-speech-recognition', () => ({
  ExpoSpeechRecognitionModule: {
    abort: jest.fn(),
    requestPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
    start: jest.fn(),
    stop: jest.fn(),
  },
  useSpeechRecognitionEvent: jest.fn(),
}));

// The player looks up the reciter's basmala before a surah starts; tests do not play it unless they say so.
jest.mock('./src/audio/bismillah', () => ({
  bismillahCached: () => null,
  bismillahFor: async () => null,
}));

jest.mock('react-native-gesture-handler', () => {
  const React = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  const makeGesture = () => {
    const proxy: Record<string, any> = new Proxy(
      {},
      {
        get(_target, prop) {
          if (prop === 'then' || prop === Symbol.toPrimitive) return undefined;
          return () => proxy;
        },
      },
    );
    return proxy;
  };
  return {
    GestureHandlerRootView: ({ children, ...props }: { children?: React.ReactNode }) =>
      React.createElement(View, props, children),
    GestureDetector: ({ children }: { children?: React.ReactNode }) =>
      React.createElement(React.Fragment, null, children),
    Gesture: {
      Pinch: makeGesture,
      Pan: makeGesture,
      Tap: makeGesture,
      Simultaneous: (..._args: unknown[]) => makeGesture(),
      Race: (..._args: unknown[]) => makeGesture(),
      Exclusive: (..._args: unknown[]) => makeGesture(),
    },
  };
});

// Stores persisted with zustand (e.g. the Interface Language) load through `copy`, so every
// test needs AsyncStorage. Tests that mock it themselves still win.
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// The saved query cache would carry one test's answers into the next: tests start from an empty
// cache, as before. src/api/__tests__/persistCache.test.ts uses the real persister.
jest.mock('@tanstack/query-async-storage-persister', () => ({
  createAsyncStoragePersister: () => ({
    persistClient: async () => {},
    restoreClient: async () => undefined,
    removeClient: async () => {},
  }),
}));

/**
 * The Mushaf width tables are app assets read from disk at runtime (widthTableSource.ts). Tests read
 * the same files synchronously, so layout code sees the real widths without waiting.
 */
jest.mock('./src/features/reader/widthTableSource', () => {
  const fs = jest.requireActual('fs');
  const path = jest.requireActual('path');
  const FILES: Record<string, string> = {
    UthmanicHafs: 'mushaf-widths-uthmanichafs.widths',
    ScheherazadeNew: 'mushaf-widths-scheherazadenew.widths',
    NotoNastaliqUrdu: 'mushaf-widths-notonastaliqurdu.widths',
  };
  const read = (family: string) =>
    FILES[family] ? JSON.parse(fs.readFileSync(path.join(__dirname, 'assets/data', FILES[family]), 'utf8')) : undefined;
  return {
    hasWidthTable: (family: string) => family in FILES,
    readWidthTable: async (family: string) => read(family),
    readWidthTableSync: read,
  };
});

/** The outlines of the taught words are an asset too, read by tests at once from the same file. */
jest.mock('./src/features/grammar/outlineSource', () => {
  const read = () =>
    JSON.parse(jest.requireActual('fs').readFileSync(jest.requireActual('path').join(__dirname, 'assets/data/taught-words.outlines'), 'utf8'));
  return { readOutlines: async () => read(), readOutlinesSync: read };
});
