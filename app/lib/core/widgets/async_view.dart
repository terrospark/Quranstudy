import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/jariya/shimmer.dart';
import 'package:jariya/core/network/api_client.dart';
import 'package:jariya/core/noor/tokens.dart';
import 'package:jariya/core/noor/widgets.dart';

/// Standard loading / error / data rendering for AsyncValue.
class AsyncView<T> extends StatelessWidget {
  const AsyncView({required this.value, required this.builder, this.onRetry, super.key});

  final AsyncValue<T> value;
  final Widget Function(T data) builder;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) {
    return value.when(
      data: builder,
      loading: () => const ShimmerList(),
      error: (e, _) => _ErrorBody(error: e, onRetry: onRetry),
    );
  }
}

/// [AsyncView] for sliver lists: shimmer rows while loading, a retry card on error.
class SliverAsyncView<T> extends StatelessWidget {
  const SliverAsyncView({required this.value, required this.builder, this.onRetry, super.key});

  final AsyncValue<T> value;

  /// Must return a sliver.
  final Widget Function(T data) builder;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) {
    return value.when(
      data: builder,
      loading: () => SliverPadding(
        padding: const EdgeInsets.all(16),
        sliver: SliverList.separated(
          itemCount: 4,
          separatorBuilder: (_, _) => const SizedBox(height: 12),
          itemBuilder: (_, _) =>
              const ShimmerPlaceholder(height: 64, radius: BorderRadius.all(Radius.circular(16))),
        ),
      ),
      error: (e, _) => SliverFillRemaining(
        hasScrollBody: false,
        child: _ErrorBody(error: e, onRetry: onRetry),
      ),
    );
  }
}

class _ErrorBody extends StatelessWidget {
  const _ErrorBody({required this.error, this.onRetry});
  final Object error;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) {
    final e = error;
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(Icons.cloud_off, size: 48, color: context.jariya.muted),
            const SizedBox(height: 12),
            Text(
              e is ApiException ? e.message : 'Something went wrong.',
              textAlign: TextAlign.center,
              style: TextStyle(
                fontFamily: NoorFonts.inter,
                fontSize: 14,
                color: context.jariya.muted,
              ),
            ),
            if (onRetry != null) ...[
              const SizedBox(height: 12),
              NoorButton(
                label: 'Try again',
                kind: NoorButtonKind.secondary,
                expand: false,
                onPressed: onRetry,
              ),
            ],
          ],
        ),
      ),
    );
  }
}
