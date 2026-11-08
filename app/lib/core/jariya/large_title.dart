import 'package:flutter/material.dart';
import 'package:jariya/core/jariya/glass.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/jariya/ripple.dart';
import 'package:jariya/core/noor/tokens.dart';

/// Scroll distance after which the large title has collapsed into the glass top bar.
const kLargeTitleCollapseAt = 52.0;

const _kTopRow = 44.0;

/// Height reserved for [LargeTitleScaffold.pinned].
const kPinnedHeight = 48.0;

/// A tab root screen with an iOS-style large title.
///
/// Expanded, the title is Sora 600 32 px, left-aligned under the status bar. After
/// [kLargeTitleCollapseAt] of scrolling a glass top bar fades in with a centred 17 px
/// title. [actions] stay pinned top-right in both states. [leadingTitle] replaces the
/// plain large title (Today puts the time-of-day label and greeting there); [title] is
/// still what the collapsed bar shows.
class LargeTitleScaffold extends StatefulWidget {
  const LargeTitleScaffold({
    required this.title,
    required this.slivers,
    this.leadingTitle,
    this.actions = const [],
    this.onRefresh,
    this.background,
    this.pinned,
    this.onHorizontalSwipe,
    super.key,
  });

  final String title;
  final Widget? leadingTitle;
  final List<Widget> actions;
  final List<Widget> slivers;

  /// Pull-to-refresh hook; null disables refreshing. Drawn by [RippleRefresh], a wrapper
  /// listening to scroll notifications, so iOS keeps its bouncing overscroll.
  final Future<void> Function()? onRefresh;

  /// Painted behind the content (Today's sky gradient).
  final Widget? background;

  /// A [kPinnedHeight] control (e.g. a tab switcher) that stays pinned under the top bar.
  final Widget? pinned;

  /// Called with -1 (swipe right) or 1 (swipe left) on a horizontal fling.
  final ValueChanged<int>? onHorizontalSwipe;

  @override
  State<LargeTitleScaffold> createState() => _LargeTitleScaffoldState();
}

class _LargeTitleScaffoldState extends State<LargeTitleScaffold> {
  final _fallback = ScrollController();
  ScrollController? _attached;
  bool _collapsed = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // The route's primary controller, so the iOS status-bar tap scrolls to the top.
    final c = PrimaryScrollController.maybeOf(context) ?? _fallback;
    if (c != _attached) {
      _attached?.removeListener(_onScroll);
      _attached = c..addListener(_onScroll);
    }
  }

  void _onScroll() {
    final c = _attached!;
    if (!c.hasClients || c.positions.length != 1) return;
    final collapsed = c.offset > kLargeTitleCollapseAt;
    if (collapsed != _collapsed) setState(() => _collapsed = collapsed);
  }

  @override
  void dispose() {
    _attached?.removeListener(_onScroll);
    _fallback.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final top = MediaQuery.paddingOf(context).top;
    final j = context.jariya;
    final pinned = widget.pinned != null;
    Widget scroll = CustomScrollView(
      // Explicit: desktop platforms (macOS, Windows, Linux, desktop web) do not inherit
      // the primary controller automatically, so the title would never collapse.
      primary: _attached != _fallback,
      controller: _attached == _fallback ? _fallback : null,
      physics: widget.onRefresh == null ? null : const AlwaysScrollableScrollPhysics(),
      slivers: [
        SliverToBoxAdapter(
          child: Padding(
            padding: EdgeInsets.fromLTRB(20, pinned ? 0 : top + _kTopRow, 20, 12),
            child:
                widget.leadingTitle ??
                Semantics(
                  header: true,
                  child: Text(
                    widget.title,
                    style: TextStyle(
                      fontFamily: NoorFonts.sora,
                      fontWeight: FontWeight.w600,
                      fontSize: 32,
                      height: 1.15,
                      color: j.ink,
                    ),
                  ),
                ),
          ),
        ),
        if (pinned)
          SliverPersistentHeader(pinned: true, delegate: _PinnedDelegate(widget.pinned!, j.bg)),
        ...widget.slivers,
      ],
    );
    // The viewport starts under the top bar so the pinned control docks beneath it.
    if (pinned) {
      scroll = Padding(
        padding: EdgeInsets.only(top: top + _kTopRow),
        child: scroll,
      );
    }
    if (widget.onHorizontalSwipe != null) {
      scroll = GestureDetector(
        behavior: HitTestBehavior.translucent,
        onHorizontalDragEnd: (d) {
          final v = d.primaryVelocity ?? 0;
          if (v.abs() > 300) widget.onHorizontalSwipe!(v < 0 ? 1 : -1);
        },
        child: scroll,
      );
    }
    if (widget.onRefresh != null) {
      scroll = RippleRefresh(
        onRefresh: widget.onRefresh!,
        edgeOffset: top + _kTopRow,
        child: scroll,
      );
    }
    return Scaffold(
      body: Stack(
        children: [
          if (widget.background != null) Positioned.fill(child: widget.background!),
          Positioned.fill(child: scroll),
          Positioned(
            top: 0,
            left: 0,
            right: 0,
            child: Stack(
              children: [
                Positioned.fill(
                  child: AnimatedSwitcher(
                    duration: const Duration(milliseconds: 200),
                    child: _collapsed
                        ? const GlassSurface(
                            key: ValueKey('large-title-bar'),
                            strength: GlassStrength.bar,
                            radius: BorderRadius.zero,
                            child: SizedBox.expand(),
                          )
                        : const SizedBox.shrink(key: ValueKey('large-title-none')),
                  ),
                ),
                Padding(
                  padding: EdgeInsets.only(top: top, left: 8, right: 8),
                  child: SizedBox(
                    height: _kTopRow,
                    child: Stack(
                      alignment: Alignment.center,
                      children: [
                        if (_collapsed)
                          Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 64),
                            child: Text(
                              widget.title,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              textAlign: TextAlign.center,
                              style: TextStyle(
                                fontFamily: NoorFonts.sora,
                                fontWeight: FontWeight.w600,
                                fontSize: 17,
                                color: j.ink,
                              ),
                            ),
                          ),
                        Align(
                          alignment: Alignment.centerRight,
                          child: Row(mainAxisSize: MainAxisSize.min, children: widget.actions),
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _PinnedDelegate extends SliverPersistentHeaderDelegate {
  const _PinnedDelegate(this.child, this.color);
  final Widget child;
  final Color color;

  @override
  double get minExtent => kPinnedHeight;
  @override
  double get maxExtent => kPinnedHeight;

  @override
  Widget build(BuildContext context, double shrinkOffset, bool overlapsContent) =>
      ColoredBox(color: color, child: child);

  @override
  bool shouldRebuild(_PinnedDelegate old) => old.child != child || old.color != color;
}
