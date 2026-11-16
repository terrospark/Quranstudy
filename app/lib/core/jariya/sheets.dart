import 'package:flutter/material.dart';
import 'package:flutter/physics.dart';
import 'package:flutter/semantics.dart';
import 'package:jariya/core/jariya/glass.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/jariya/motion.dart';
import 'package:jariya/core/noor/tokens.dart';

const _widePanelBreakpoint = 600.0;
const _panelWidth = 420.0;

/// Opens [builder] as a glass sheet (phones) or a right-hand side panel
/// (width >= 600). Always uses the root navigator so it covers the tab bar and
/// sidebar.
Future<T?> showJariyaSheet<T>(
  BuildContext context, {
  required WidgetBuilder builder,
  bool fullHeight = false,
  String? title,
}) {
  final wide = MediaQuery.sizeOf(context).width >= _widePanelBreakpoint;
  if (wide) {
    return showGeneralDialog<T>(
      context: context,
      barrierDismissible: true,
      barrierLabel: 'Close',
      barrierColor: Colors.black54,
      transitionDuration: const Duration(milliseconds: 450),
      pageBuilder: (ctx, _, _) => _SidePanel(
        title: title,
        child: Builder(builder: builder),
      ),
      transitionBuilder: (ctx, animation, _, child) {
        if (!motionOn(ctx)) return FadeTransition(opacity: animation, child: child);
        final spring = CurvedAnimation(
          parent: animation,
          curve: _SpringCurve(JariyaSprings.smooth),
          reverseCurve: Curves.easeInCubic,
        );
        return SlideTransition(
          position: Tween(begin: const Offset(1, 0), end: Offset.zero).animate(spring),
          child: child,
        );
      },
    );
  }
  return showModalBottomSheet<T>(
    context: context,
    useRootNavigator: true,
    isScrollControlled: true,
    enableDrag: false,
    backgroundColor: Colors.transparent,
    elevation: 0,
    builder: (ctx) => _PhoneSheet(
      title: title,
      startFull: fullHeight,
      child: Builder(builder: builder),
    ),
  );
}

/// Maps 0..1 time onto a spring settling from 0 to 1.
class _SpringCurve extends Curve {
  _SpringCurve(SpringDescription spring) : _sim = SpringSimulation(spring, 0, 1, 0);

  final SpringSimulation _sim;
  static const _seconds = 0.6;

  @override
  double transformInternal(double t) => _sim.x(t * _seconds);
}

class _Title extends StatelessWidget {
  const _Title(this.title);
  final String title;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(24, 4, 24, 8),
    child: Align(
      alignment: AlignmentDirectional.centerStart,
      child: Text(
        title,
        style: TextStyle(
          fontFamily: NoorFonts.sora,
          fontWeight: FontWeight.w600,
          fontSize: 20,
          color: context.jariya.ink,
        ),
      ),
    ),
  );
}

class _PhoneSheet extends StatefulWidget {
  const _PhoneSheet({required this.child, required this.startFull, this.title});

  final Widget child;
  final bool startFull;
  final String? title;

  @override
  State<_PhoneSheet> createState() => _PhoneSheetState();
}

class _PhoneSheetState extends State<_PhoneSheet> {
  late bool _full = widget.startFull;
  double _drag = 0;

  void _toggle() => setState(() => _full = !_full);

  bool _onScroll(ScrollNotification n) {
    if (n.metrics.axis != Axis.vertical) return false;
    if (n is ScrollStartNotification) {
      _drag = 0;
    } else if (n is OverscrollNotification && n.dragDetails != null) {
      _drag += n.dragDetails!.delta.dy;
    } else if (n is ScrollUpdateNotification &&
        n.dragDetails != null &&
        n.metrics.pixels < n.metrics.minScrollExtent) {
      _drag += n.dragDetails!.delta.dy;
    } else if (n is ScrollEndNotification) {
      _end();
    }
    return false;
  }

  void _end() {
    final d = _drag;
    _drag = 0;
    if (d < -20) {
      setState(() => _full = true);
    } else if (d > 20) {
      if (_full) {
        setState(() => _full = false);
      } else {
        Navigator.of(context).maybePop();
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final mq = MediaQuery.of(context);
    final maxHeight = (_full ? mq.size.height - mq.padding.top : mq.size.height * 0.5);
    return AnimatedSize(
      duration: motionOn(context) ? const Duration(milliseconds: 250) : Duration.zero,
      curve: Curves.easeOutCubic,
      alignment: Alignment.bottomCenter,
      child: ConstrainedBox(
        key: const ValueKey('jariya-sheet'),
        constraints: BoxConstraints(maxHeight: maxHeight),
        child: GlassSurface(
          strength: GlassStrength.sheet,
          radius: const BorderRadius.vertical(top: Radius.circular(32)),
          child: Material(
            type: MaterialType.transparency,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Semantics(
                  button: true,
                  label: _full ? 'Collapse sheet' : 'Expand sheet',
                  onTap: _toggle,
                  customSemanticsActions: {
                    const CustomSemanticsAction(label: 'Dismiss sheet'): () =>
                        Navigator.of(context).maybePop(),
                  },
                  child: GestureDetector(
                    behavior: HitTestBehavior.opaque,
                    onTap: _toggle,
                    onVerticalDragUpdate: (d) => _drag += d.delta.dy,
                    onVerticalDragEnd: (_) => _end(),
                    onVerticalDragCancel: () => _drag = 0,
                    child: SizedBox(
                      height: 44,
                      child: Center(
                        child: Container(
                          key: const ValueKey('sheet-grabber'),
                          width: 36,
                          height: 5,
                          decoration: BoxDecoration(
                            color: context.jariya.muted.withValues(alpha: 0.5),
                            borderRadius: BorderRadius.circular(3),
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
                if (widget.title != null) _Title(widget.title!),
                Flexible(
                  // The glass reaches the screen edge; the content clears the home
                  // indicator. Removing the inset below means sheets that use their
                  // own SafeArea are not padded twice.
                  child: Padding(
                    padding: EdgeInsets.only(bottom: mq.padding.bottom),
                    child: MediaQuery.removePadding(
                      context: context,
                      removeBottom: true,
                      // Drags on non-scrolling content, or pulls past the top of
                      // scrolling content, move the sheet like the grabber does.
                      child: NotificationListener<ScrollNotification>(
                        onNotification: _onScroll,
                        child: GestureDetector(
                          behavior: HitTestBehavior.translucent,
                          onVerticalDragUpdate: (d) => _drag += d.delta.dy,
                          onVerticalDragEnd: (_) => _end(),
                          onVerticalDragCancel: () => _drag = 0,
                          child: widget.child,
                        ),
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _SidePanel extends StatelessWidget {
  const _SidePanel({required this.child, this.title});

  final Widget child;
  final String? title;

  @override
  Widget build(BuildContext context) {
    return Align(
      alignment: Alignment.centerRight,
      child: GestureDetector(
        onHorizontalDragEnd: (d) {
          if ((d.primaryVelocity ?? 0) > 300) Navigator.of(context).maybePop();
        },
        child: SizedBox(
          key: const ValueKey('side-panel'),
          width: _panelWidth,
          height: double.infinity,
          child: GlassSurface(
            strength: GlassStrength.sheet,
            radius: const BorderRadius.horizontal(left: Radius.circular(24)),
            child: Material(
              type: MaterialType.transparency,
              child: SafeArea(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const SizedBox(height: 16),
                    if (title != null) _Title(title!),
                    Expanded(child: child),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
