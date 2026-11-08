import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/core/noor/widgets.dart';
import 'package:jariya/features/account/data/auth_service.dart';
import 'package:supabase_flutter/supabase_flutter.dart' show AuthException;

/// Email + password sign-up / sign-in. Accounts are for adults (18+) only.
class SignInForm extends ConsumerStatefulWidget {
  const SignInForm({this.forParent = false, this.startWithSignIn = false, super.key});

  final bool forParent;
  final bool startWithSignIn;

  @override
  ConsumerState<SignInForm> createState() => _SignInFormState();
}

class _SignInFormState extends ConsumerState<SignInForm> {
  final _email = TextEditingController();
  final _password = TextEditingController();
  late bool _signUp = !widget.startWithSignIn;
  bool _attested = false;
  bool _busy = false;
  String? _error;
  String? _info;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final email = _email.text.trim();
    final password = _password.text;
    if (!email.contains('@') || password.length < 8) {
      setState(() => _error = 'Enter your email and a password of at least 8 characters');
      return;
    }
    if (_signUp && !_attested) {
      setState(() => _error = 'Please confirm the statement above');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
      _info = null;
    });
    final auth = ref.read(authServiceProvider);
    try {
      if (_signUp) {
        final result = await auth.signUp(email, password);
        if (result == SignUpResult.confirmEmail) {
          setState(() {
            _signUp = false;
            _info = 'We sent a confirmation link to $email. Open it, then sign in here.';
          });
        }
      } else {
        await auth.signIn(email, password);
      }
    } on AuthException catch (e) {
      setState(() => _error = e.message);
    } on Object catch (e) {
      setState(() => _error = '$e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final attestation = widget.forParent
        ? "I am 18 or older and I am this child's parent or legal guardian"
        : 'I am 18 or older';
    return AutofillGroup(
      child: ListView(
        children: [
          Text(_signUp ? 'Create your account' : 'Sign in', style: t.headlineSmall),
          const SizedBox(height: 8),
          Text(
            widget.forParent
                ? 'Parents create one account and can add several child profiles.'
                : 'Your account keeps your progress safe on any device.',
            style: t.bodySmall,
          ),
          const SizedBox(height: 16),
          TextField(
            key: const Key('email'),
            controller: _email,
            keyboardType: TextInputType.emailAddress,
            autofillHints: const [AutofillHints.email],
            decoration: const InputDecoration(labelText: 'Email'),
          ),
          const SizedBox(height: 12),
          TextField(
            key: const Key('password'),
            controller: _password,
            obscureText: true,
            autofillHints: [if (_signUp) AutofillHints.newPassword else AutofillHints.password],
            decoration: const InputDecoration(labelText: 'Password (8+ characters)'),
          ),
          if (_signUp)
            CheckboxListTile(
              contentPadding: EdgeInsets.zero,
              value: _attested,
              onChanged: (v) => setState(() => _attested = v ?? false),
              title: Text(attestation),
              controlAffinity: ListTileControlAffinity.leading,
            ),
          if (_error != null)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
            ),
          if (_info != null)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Text(_info!, style: t.bodyMedium),
            ),
          const SizedBox(height: 16),
          NoorButton(
            onPressed: _busy ? null : _submit,
            label: _busy ? 'Please wait…' : (_signUp ? 'Create account' : 'Sign in'),
          ),
          TextButton(
            onPressed: () => setState(() {
              _signUp = !_signUp;
              _error = null;
            }),
            child: Text(_signUp ? 'I already have an account' : 'Create a new account'),
          ),
        ],
      ),
    );
  }
}
