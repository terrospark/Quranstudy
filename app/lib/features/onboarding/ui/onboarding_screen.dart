import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/jariya/shimmer.dart';
import 'package:jariya/core/network/api_client.dart';
import 'package:jariya/core/noor/tokens.dart';
import 'package:jariya/core/noor/widgets.dart';
import 'package:jariya/features/account/data/account_repository.dart';
import 'package:jariya/features/account/data/auth_service.dart';
import 'package:jariya/features/account/domain/account_models.dart';
import 'package:jariya/features/account/domain/account_state.dart';
import 'package:jariya/features/account/ui/consent_panel.dart';
import 'package:jariya/features/account/ui/sign_in_form.dart';
import 'package:jariya/features/onboarding/domain/onboarding.dart';

class OnboardingScreen extends ConsumerWidget {
  const OnboardingScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final draft = ref.watch(onboardingDraftProvider);
    final user = ref.watch(authUserProvider).value;
    final meAsync = ref.watch(meProvider);
    final me = meAsync.value;
    final step = resolveStep(draft: draft, user: user, me: me);
    final notifier = ref.read(onboardingDraftProvider.notifier);

    if (step == OnboardingStep.done) {
      WidgetsBinding.instance.addPostFrameCallback((_) => _finish(context, ref));
    }

    final waitingForMe = user != null && meAsync.isLoading && me == null;
    final showBack =
        step.index > OnboardingStep.welcome.index && step.index <= OnboardingStep.account.index;

    return Scaffold(
      appBar: AppBar(
        leading: showBack
            ? IconButton(icon: const Icon(Icons.arrow_back), onPressed: notifier.back)
            : null,
        title: const Text('Jariya'),
        actions: [
          if (step == OnboardingStep.welcome)
            TextButton(
              onPressed: () {
                ref.read(onboardingStatusProvider.notifier).set(OnboardingStatus.skipped);
                context.go('/read');
              },
              child: const Text('Just read for now'),
            ),
        ],
      ),
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: waitingForMe
              ? const Center(child: ShimmerPlaceholder(width: 200, height: 24))
              : meAsync.hasError && user != null
              ? _ErrorRetry(error: meAsync.error)
              : _StepBody(step: step, draft: draft),
        ),
      ),
    );
  }

  static void _finish(BuildContext context, WidgetRef ref) {
    final me = ref.read(meProvider).value;
    final draft = ref.read(onboardingDraftProvider);
    if (me != null && me.learners.isNotEmpty) {
      final preferChild = draft.forChild;
      final chosen = me.learners.lastWhere(
        (l) => l.isChild == preferChild,
        orElse: () => me.learners.first,
      );
      ref.read(activeLearnerIdProvider.notifier).select(chosen.id);
    }
    ref.read(onboardingStatusProvider.notifier).set(OnboardingStatus.done);
    ref.read(onboardingDraftProvider.notifier).reset();
    if (context.mounted) context.go('/'); // the landing redirect picks Today, Read or child mode
  }
}

class _ErrorRetry extends ConsumerWidget {
  const _ErrorRetry({required this.error});
  final Object? error;

  @override
  Widget build(BuildContext context, WidgetRef ref) => Center(
    child: Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(
          error is ApiException ? (error! as ApiException).message : 'Could not load your account.',
        ),
        const SizedBox(height: 12),
        NoorButton(
          onPressed: () => ref.read(meProvider.notifier).refresh(),
          label: 'Try again',
          expand: false,
        ),
      ],
    ),
  );
}

class _StepBody extends ConsumerWidget {
  const _StepBody({required this.step, required this.draft});
  final OnboardingStep step;
  final OnboardingDraft draft;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final n = ref.read(onboardingDraftProvider.notifier);
    final who = draft.forChild ? 'your child' : 'you';
    switch (step) {
      case OnboardingStep.welcome:
        return _Welcome(onStart: n.start, onSignIn: () => n.start(signInOnly: true));
      case OnboardingStep.age:
        return _Choice<AgeBand>(
          title: 'Who will be learning?',
          subtitle: 'Choose the age of the learner.',
          options: const {
            AgeBand.under13: 'A child under 13',
            AgeBand.teen: 'A teenager (13–17)',
            AgeBand.adult: 'Me (18 or older)',
          },
          onSelected: n.setAgeBand,
        );
      case OnboardingStep.parentHandoff:
        return _ParentHandoff(onContinue: n.acknowledgeParent);
      case OnboardingStep.level:
        return _Choice<ReadingLevel>(
          title: 'Where is $who now?',
          options: {for (final l in ReadingLevel.values) l: l.label},
          onSelected: n.setLevel,
        );
      case OnboardingStep.goal:
        return _Choice<LearningGoal>(
          title: 'What is the main goal?',
          options: {for (final g in LearningGoal.values) g: g.label},
          onSelected: n.setGoal,
        );
      case OnboardingStep.account:
        return SignInForm(forParent: draft.forChild, startWithSignIn: draft.signInOnly);
      case OnboardingStep.createAccount:
        return _CreateAccount(role: draft.forChild ? 'parent' : 'learner');
      case OnboardingStep.consent:
        return const ConsentPanel();
      case OnboardingStep.childProfile:
        return _ProfileForm(draft: draft, kind: 'child');
      case OnboardingStep.selfProfile:
        return _ProfileForm(draft: draft, kind: 'self');
      case OnboardingStep.done:
        return const Center(child: ShimmerPlaceholder(width: 200, height: 24));
    }
  }
}

class _Welcome extends StatelessWidget {
  const _Welcome({required this.onStart, required this.onSignIn});
  final VoidCallback onStart;
  final VoidCallback onSignIn;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const Spacer(),
        Text('Assalamu alaikum', style: t.headlineMedium, textAlign: TextAlign.center),
        const SizedBox(height: 16),
        Text(
          'Jariya helps you read, understand and memorize the Quran.\n\n'
          'It is a waqf by Alameen Foundation: free forever, with no ads, '
          'no paywalls, and your data is never sold.',
          style: t.bodyLarge,
          textAlign: TextAlign.center,
        ),
        const Spacer(),
        NoorButton(onPressed: onStart, label: 'Get started'),
        const SizedBox(height: 8),
        NoorButton(
          onPressed: onSignIn,
          label: 'I already have an account',
          kind: NoorButtonKind.secondary,
        ),
      ],
    );
  }
}

class _Choice<T> extends StatelessWidget {
  const _Choice({
    required this.title,
    required this.options,
    required this.onSelected,
    this.subtitle,
  });
  final String title;
  final String? subtitle;
  final Map<T, String> options;
  final ValueChanged<T> onSelected;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return ListView(
      children: [
        Text(title, style: t.headlineSmall),
        if (subtitle != null) ...[const SizedBox(height: 4), Text(subtitle!, style: t.bodySmall)],
        const SizedBox(height: 16),
        for (final e in options.entries)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: NoorCard(
              radius: NoorRadii.r20,
              padding: const EdgeInsets.all(18),
              onTap: () => onSelected(e.key),
              child: Row(
                children: [
                  Expanded(child: Text(e.value, style: t.titleSmall?.copyWith(fontSize: 16))),
                  Icon(Icons.chevron_right, color: context.jariya.muted),
                ],
              ),
            ),
          ),
      ],
    );
  }
}

class _ParentHandoff extends StatelessWidget {
  const _ParentHandoff({required this.onContinue});
  final VoidCallback onContinue;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Icon(Icons.family_restroom, size: 64, color: context.jariya.accent),
        const SizedBox(height: 16),
        Text('A parent needs to set this up', style: t.headlineSmall, textAlign: TextAlign.center),
        const SizedBox(height: 12),
        const Text(
          'For learners under 18, a parent or guardian creates the account and gives '
          'consent by email (Nigeria Data Protection Act 2023).\n\n'
          'We only keep a nickname, an age band and learning progress for each child. '
          'Nothing is shared or sold.\n\n'
          'Please hand the phone to a parent or guardian.',
          textAlign: TextAlign.center,
        ),
        const Spacer(),
        NoorButton(onPressed: onContinue, label: "I'm the parent or guardian, continue"),
      ],
    );
  }
}

class _CreateAccount extends ConsumerStatefulWidget {
  const _CreateAccount({required this.role});
  final String role;

  @override
  ConsumerState<_CreateAccount> createState() => _CreateAccountState();
}

class _CreateAccountState extends ConsumerState<_CreateAccount> {
  Object? _error;

  @override
  void initState() {
    super.initState();
    unawaited(_create());
  }

  Future<void> _create() async {
    setState(() => _error = null);
    try {
      await ref.read(accountRepositoryProvider).createAccount(role: widget.role);
      await ref.read(meProvider.notifier).refresh();
    } on Object catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_error == null) return const Center(child: ShimmerPlaceholder(width: 200, height: 24));
    return Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            _error is ApiException
                ? (_error! as ApiException).message
                : 'Could not create your account.',
          ),
          const SizedBox(height: 12),
          NoorButton(onPressed: _create, label: 'Try again', expand: false),
        ],
      ),
    );
  }
}

class _ProfileForm extends ConsumerStatefulWidget {
  const _ProfileForm({required this.draft, required this.kind});
  final OnboardingDraft draft;
  final String kind;

  @override
  ConsumerState<_ProfileForm> createState() => _ProfileFormState();
}

class _ProfileFormState extends ConsumerState<_ProfileForm> {
  final _nickname = TextEditingController();
  bool _saving = false;
  String? _error;

  @override
  void dispose() {
    _nickname.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final name = _nickname.text.trim();
    if (name.isEmpty || name.length > 30) {
      setState(() => _error = 'Please enter a nickname (up to 30 letters)');
      return;
    }
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      final d = widget.draft;
      await ref
          .read(accountRepositoryProvider)
          .createLearner(
            NewLearner(
              kind: widget.kind,
              nickname: name,
              ageBand: widget.kind == 'self' ? AgeBand.adult : d.ageBand!,
              level: d.level!,
              goal: d.goal!,
            ),
          );
      await ref.read(meProvider.notifier).refresh();
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final child = widget.kind == 'child';
    return ListView(
      children: [
        Text(
          child ? "Your child's profile" : 'Your profile',
          style: Theme.of(context).textTheme.headlineSmall,
        ),
        const SizedBox(height: 8),
        Text(
          child
              ? 'Choose a nickname for your child. Please do not use their full name.'
              : 'What should we call you?',
        ),
        const SizedBox(height: 16),
        TextField(
          key: const Key('nickname'),
          controller: _nickname,
          maxLength: 30,
          textCapitalization: TextCapitalization.words,
          decoration: InputDecoration(labelText: 'Nickname', errorText: _error),
        ),
        const SizedBox(height: 16),
        NoorButton(onPressed: _saving ? null : _save, label: _saving ? 'Saving…' : 'Continue'),
      ],
    );
  }
}
