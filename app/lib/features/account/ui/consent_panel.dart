import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/core/network/api_client.dart';
import 'package:jariya/features/account/data/account_repository.dart';
import 'package:jariya/features/account/domain/account_models.dart';
import 'package:jariya/features/account/domain/account_state.dart';

/// Explains what we store about children and asks the parent to confirm by email.
class ConsentPanel extends ConsumerStatefulWidget {
  const ConsentPanel({super.key});

  @override
  ConsumerState<ConsentPanel> createState() => _ConsentPanelState();
}

class _ConsentPanelState extends ConsumerState<ConsentPanel> {
  bool _busy = false;
  String? _message;

  Future<void> _run(Future<void> Function() action) async {
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      await action();
    } on ApiException catch (e) {
      _message = e.message;
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _send() => _run(() async {
    await ref.read(accountRepositoryProvider).requestConsent();
    await ref.read(meProvider.notifier).refresh();
  });

  Future<void> _check() => _run(() async {
    await ref.read(meProvider.notifier).refresh();
    final status = ref.read(meProvider).value?.consent;
    if (status != ConsentStatus.confirmed) {
      _message = 'Not confirmed yet. Please open the link in the email we sent.';
    }
  });

  @override
  Widget build(BuildContext context) {
    final me = ref.watch(meProvider).value;
    final pending = me?.consent == ConsentStatus.pending;
    final t = Theme.of(context).textTheme;
    return ListView(
      children: [
        Text('Parental consent', style: t.headlineSmall),
        const SizedBox(height: 12),
        const Text(
          'Before adding a child or teen profile, we need your consent as their '
          'parent or guardian (Nigeria Data Protection Act 2023).\n\n'
          'For each child we keep only:\n'
          '• a nickname\n'
          '• an age band (under 13 or 13–17)\n'
          '• their learning progress\n\n'
          'No real names, photos, location or contacts. No ads, no tracking, no chat, '
          'and nothing is ever sold. You can delete a profile or withdraw consent at any time.',
        ),
        const SizedBox(height: 16),
        if (pending) ...[
          Text(
            'We sent an email to ${me?.email ?? 'your address'}. '
            'Open the link in it to give consent, then come back here.',
            style: t.bodyLarge,
          ),
          const SizedBox(height: 12),
          FilledButton(
            onPressed: _busy ? null : _check,
            child: const Text("I've confirmed, continue"),
          ),
          TextButton(onPressed: _busy ? null : _send, child: const Text('Send the email again')),
        ] else
          FilledButton(
            onPressed: _busy ? null : _send,
            child: const Text('Email me the consent link'),
          ),
        if (_message != null)
          Padding(padding: const EdgeInsets.only(top: 12), child: Text(_message!)),
      ],
    );
  }
}
