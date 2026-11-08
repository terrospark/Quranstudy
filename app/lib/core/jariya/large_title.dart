import 'package:flutter/material.dart';
import 'package:jariya/core/jariya/glass.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/noor/tokens.dart';

/// Scroll distance after which the large title has collapsed into the glass top bar.
const kLargeTitleCollapseAt = 52.0;

const _kTopRow = 44.0;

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
    super.key,
  });

  final String title;
  final Widget? leadingTitle;
  final List<Widget> actions;
  final List<Widget> slivers;

  /// Pull-to-refresh hook; null disables refreshing.
  final Future<void> Function()? onRefresh;

  /// Painted behind the content (Today's sky gradient).
  final Widget? background;

  @override
  State<LargeTitleScaffold> createState() => _LargeTitleScaffoldState();
}

class _LargeTitleScaffoldState extends State<LargeTitleScaffold> {
  final _controller = ScrollController();
  bool _collapsed = false;

  @override
  void initState() {
    super.initState();
    _controller.addListener(_onScroll);
  }

  void _onScroll() {
    final collapsed = _controller.offset > kLargeTitleCollapseAt;
    if (collapsed != _collapsed) setState(() => _collapsed = collapsed);
  }

  @override
  void dispose() {
    _controller
      ..removeListener(_onScroll)
      ..dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final top = MediaQuery.paddingOf(context).top;
    final j = context.jariya;
    Widget scroll = CustomScrollView(
      controller: _controller,
      physics: widget.onRefresh == null ? null : const AlwaysScrollableScrollPhysics(),
      slivers: [
        SliverToBoxAdapter(
          child: Padding(
            padding: EdgeInsets.fromLTRB(20, top + _kTopRow, 20, 12),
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
        ...widget.slivers,
      ],
    );
    if (widget.onRefresh != null) {
      scroll = RefreshIndicator(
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
