/**
 * The one place the native-only packages are mocked for jest. Plain Views, Texts
 * and Pressables that keep roles, labels and selection so tests can drive them.
 */
jest.mock('@expo/ui/swift-ui', () => {
  const React = jest.requireActual('react');
  const { Pressable, Text: RNText, View } = jest.requireActual('react-native');

  const passthrough = (name: string) => {
    const Component = (props: Record<string, unknown>) => React.createElement(View, props);
    Component.displayName = name;
    return Component;
  };

  const Host = ({ style, colorScheme, children }: { style?: unknown; colorScheme?: unknown; children?: unknown }) =>
    React.createElement(View, { testID: 'swiftui-host', style, colorScheme }, children);

  const Text = ({ modifiers, children }: { modifiers?: unknown; children?: unknown }) =>
    React.createElement(RNText, { modifiers }, children);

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

  return {
    Host,
    Text,
    Picker,
    Button: passthrough('Button'),
    Slider: passthrough('Slider'),
    Switch: passthrough('Switch'),
    Gauge: passthrough('Gauge'),
    Menu: passthrough('Menu'),
    ContextMenu: passthrough('ContextMenu'),
    BottomSheet: passthrough('BottomSheet'),
    Group: passthrough('Group'),
    VStack: passthrough('VStack'),
    HStack: passthrough('HStack'),
  };
});

jest.mock('@expo/ui/swift-ui/modifiers', () => {
  const modifier = (name: string) => (...params: unknown[]) => ({ $type: name, params });
  return new Proxy(
    { __esModule: true },
    {
      get: (target, name) => {
        if (name === 'tag') return (value: unknown) => ({ $type: 'tag', value });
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
