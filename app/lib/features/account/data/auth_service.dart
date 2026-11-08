import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart' as sb;

class AuthUser {
  const AuthUser({required this.id, this.email});
  final String id;
  final String? email;
}

enum SignUpResult { signedIn, confirmEmail }

/// Sign-in with email and password via Supabase Auth. No social logins or
/// third-party identity SDKs (privacy).
abstract class AuthService {
  AuthUser? get currentUser;
  Stream<AuthUser?> get changes;
  Future<String?> accessToken();
  Future<SignUpResult> signUp(String email, String password);
  Future<void> signIn(String email, String password);
  Future<void> signOut();
  Future<void> resetPassword(String email);
}

class SupabaseAuthService implements AuthService {
  SupabaseAuthService(this._client);
  final sb.SupabaseClient _client;

  AuthUser? _map(sb.User? u) => u == null ? null : AuthUser(id: u.id, email: u.email);

  @override
  AuthUser? get currentUser => _map(_client.auth.currentUser);

  @override
  Stream<AuthUser?> get changes => _client.auth.onAuthStateChange.map((s) => _map(s.session?.user));

  @override
  Future<String?> accessToken() async {
    final session = _client.auth.currentSession;
    if (session == null) return null;
    if (session.isExpired) {
      final refreshed = await _client.auth.refreshSession();
      return refreshed.session?.accessToken;
    }
    return session.accessToken;
  }

  @override
  Future<SignUpResult> signUp(String email, String password) async {
    final res = await _client.auth.signUp(email: email, password: password);
    return res.session == null ? SignUpResult.confirmEmail : SignUpResult.signedIn;
  }

  @override
  Future<void> signIn(String email, String password) =>
      _client.auth.signInWithPassword(email: email, password: password);

  @override
  Future<void> signOut() => _client.auth.signOut();

  @override
  Future<void> resetPassword(String email) => _client.auth.resetPasswordForEmail(email);
}

/// Used when Supabase is not configured (e.g. local reading-only builds).
class DisabledAuthService implements AuthService {
  @override
  AuthUser? get currentUser => null;
  @override
  Stream<AuthUser?> get changes => const Stream.empty();
  @override
  Future<String?> accessToken() async => null;
  Never _fail() => throw StateError('Accounts are not configured in this build');
  @override
  Future<SignUpResult> signUp(String email, String password) async => _fail();
  @override
  Future<void> signIn(String email, String password) async => _fail();
  @override
  Future<void> signOut() async {}
  @override
  Future<void> resetPassword(String email) async => _fail();
}

/// Overridden in main() when Supabase is configured.
final authServiceProvider = Provider<AuthService>((_) => DisabledAuthService());

final authUserProvider = StreamProvider<AuthUser?>((ref) async* {
  final auth = ref.watch(authServiceProvider);
  yield auth.currentUser;
  yield* auth.changes;
});
