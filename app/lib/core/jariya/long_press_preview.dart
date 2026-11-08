import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart';
import 'package:jariya/core/jariya/glass.dart';
import 'package:jariya/core/jariya/haptics.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/noor/tokens.dart';

/// One row under a long-press preview.
class PreviewAction {
  const PreviewAction({
    required this.icon,
    required this.label,
    required this.onTap,
    this.destructive = false,
  });

  final IconData icon;
  final String label;
  final VoidCallback onTap;
  final bool destructive;
}

/// Long-press lifts [child] and opens [preview] in a glass card with [actions]
/// beneath it, over a dimmed (and, with glass on, blurred) background.
class LongPressPreview extends StatefulWidget {
  const LongPressPreview({
    required this.child,
    required this.preview,
    required this.actions,
    super.key,
  });

  final Widget child;
  final Widget preview;
  final List<PreviewAction> actions;

  @override
  State<LongPressPreview> createState() => _LongPressPreviewState();
}

class _LongPressPreviewState extends State<LongPressPreview> {
  bool _lifted = false;

  void _lift(bool v) {
    if (_lifted != v && mounted) setState(() => _lifted = v);
  }

  Future<void> _open() async {
    Haptics.tick();
    await showGeneralDialog<void>(
      context: context,
      barrierDismissible: true,
      barrierLabel: 'Close preview',
      barrierColor: Colors.transparent,
      pageBuilder: (ctx, _, _) => _PreviewOverlay(preview: widget.preview, actions: widget.actions),
      transitionBuilder: (ctx, animation, _, child) {
        final fade = FadeTransition(opacity: animation, child: child);
        if (!motionOn(ctx)) return fade;
        return ScaleTransition(
          scale: Tween<double>(
            begin: 0.94,
            end: 1,
          ).animate(CurvedAnimation(parent: animation, curve: Curves.easeOutCubic)),
          child: fade,
        );
      },
    );
    _lift(false);
  }

  @override
  Widget build(BuildContext context) {
    final scale = _lifted && motionOn(context) ? 1.03 : 1.0;
    // Screen readers reach the actions directly, without the long-press gesture.
    return Semantics(
      customSemanticsActions: {
        for (final a in widget.actions) CustomSemanticsAction(label: a.label): a.onTap,
      },
      child: GestureDetector(
        onLongPressDown: (_) => _lift(true),
        onLongPressCancel: () => _lift(false),
        onLongPress: _open,
        child: AnimatedScale(
          scale: scale,
          duration: const Duration(milliseconds: 200),
          curve: Curves.easeOutCubic,
          child: widget.child,
        ),
      ),
    );
  }
}

class _PreviewOverlay extends StatelessWidget {
  const _PreviewOverlay({required this.preview, required this.actions});

  final Widget preview;
  final List<PreviewAction> actions;

  @override
  Widget build(BuildContext context) {
    final t = context.jariya;
    final glass = glassOn(context);
    final dim = ColoredBox(color: Colors.black.withValues(alpha: glass ? 0.4 : 0.7));
    return Stack(
      children: [
        Positioned.fill(
          child: GestureDetector(
            behavior: HitTestBehavior.opaque,
            onTap: () => Navigator.of(context).pop(),
            child: glass && liveBlurSupported
                ? BackdropFilter(filter: ui.ImageFilter.blur(sigmaX: 14, sigmaY: 14), child: dim)
                : dim,
          ),
        ),
        SafeArea(
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 360),
              child: Padding(
                padding: const EdgeInsets.all(20),
                child: Material(
                  type: MaterialType.transparency,
                  child: SingleChildScrollView(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        GlassSurface(
                          radius: BorderRadius.circular(24),
                          padding: const EdgeInsets.all(16),
                          child: preview,
                        ),
                        const SizedBox(height: 12),
                        GlassSurface(
                          radius: BorderRadius.circular(20),
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              for (final a in actions)
                                InkWell(
                                  onTap: () {
                                    Navigator.of(context).pop();
                                    a.onTap();
                                  },
                                  child: ConstrainedBox(
                                    constraints: const BoxConstraints(minHeight: 48),
                                    child: Padding(
                                      padding: const EdgeInsets.symmetric(horizontal: 16),
                                      child: Row(
                                        children: [
                                          Expanded(
                                            child: Text(
                                              a.label,
                                              style: TextStyle(
                                                fontFamily: NoorFonts.inter,
                                                fontWeight: FontWeight.w500,
                                                fontSize: 16,
                                                color: a.destructive
                                                    ? Theme.of(context).colorScheme.error
                                                    : t.ink,
                                              ),
                                            ),
                                          ),
                                          Icon(
                                            a.icon,
                                            color: a.destructive
                                                ? Theme.of(context).colorScheme.error
                                                : t.soft,
                                          ),
                                        ],
                                      ),
                                    ),
                                  ),
                                ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ],
    );
  }
}
