// Browser stand-in for @expo/ui/swift-ui and its modifiers (wired in metro.config.js, web only).
// The real modules create native SwiftUI views when they load, which throws in a browser. Every
// screen that uses them already has a React Native path for platforms without SwiftUI, so here each
// export is a component that renders nothing, or a modifier that adds nothing.
const noop = () => null;
const stub = new Proxy(
  {},
  {
    get(_target, prop) {
      if (prop === '__esModule') return true;
      if (prop === 'default') return stub;
      if (prop === 'then' || typeof prop === 'symbol') return undefined;
      return noop;
    },
  },
);
module.exports = stub;
