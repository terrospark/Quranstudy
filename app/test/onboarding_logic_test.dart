import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/features/account/data/auth_service.dart';
import 'package:jariya/features/account/domain/account_models.dart';
import 'package:jariya/features/onboarding/domain/onboarding.dart';

const user = AuthUser(id: 'u1', email: 'p@example.org');

MeState me({
  bool account = true,
  ConsentStatus consent = ConsentStatus.none,
  List<Learner> learners = const [],
}) => MeState(
  account: account ? const Account(id: 'u1', role: 'parent') : null,
  learners: learners,
  consent: consent,
);

Learner learner(String kind) => Learner(
  id: kind,
  kind: kind,
  nickname: 'n',
  ageBand: kind == 'child' ? AgeBand.under13 : AgeBand.adult,
  level: ReadingLevel.cannotRead,
  goal: LearningGoal.learnToRead,
  childMode: kind == 'child',
);

OnboardingStep step(OnboardingDraft d, {AuthUser? u, MeState? m}) =>
    resolveStep(draft: d, user: u, me: m);

void main() {
  const asked = OnboardingDraft(
    started: true,
    ageBand: AgeBand.adult,
    level: ReadingLevel.readsSlowly,
    goal: LearningGoal.dailyReading,
  );
  const childAsked = OnboardingDraft(
    started: true,
    ageBand: AgeBand.under13,
    parentAcknowledged: true,
    level: ReadingLevel.cannotRead,
    goal: LearningGoal.learnToRead,
  );

  test('asks age, level and goal in order', () {
    expect(step(const OnboardingDraft()), OnboardingStep.welcome);
    expect(step(const OnboardingDraft(started: true)), OnboardingStep.age);
    expect(
      step(const OnboardingDraft(started: true, ageBand: AgeBand.adult)),
      OnboardingStep.level,
    );
    expect(
      step(
        const OnboardingDraft(
          started: true,
          ageBand: AgeBand.adult,
          level: ReadingLevel.memorizing,
        ),
      ),
      OnboardingStep.goal,
    );
  });

  test('under-18 learners require a parent to take over', () {
    for (final band in [AgeBand.under13, AgeBand.teen]) {
      expect(step(OnboardingDraft(started: true, ageBand: band)), OnboardingStep.parentHandoff);
    }
  });

  test('adult path: account, then own profile, then done', () {
    expect(step(asked), OnboardingStep.account);
    expect(step(asked, u: user, m: me(account: false)), OnboardingStep.createAccount);
    expect(step(asked, u: user, m: me()), OnboardingStep.selfProfile);
    expect(
      step(
        asked,
        u: user,
        m: me(learners: [learner('self')]),
      ),
      OnboardingStep.done,
    );
  });

  test('child path: consent must be confirmed before the child profile', () {
    expect(step(childAsked), OnboardingStep.account);
    expect(step(childAsked, u: user, m: me()), OnboardingStep.consent);
    expect(
      step(
        childAsked,
        u: user,
        m: me(consent: ConsentStatus.pending),
      ),
      OnboardingStep.consent,
    );
    expect(
      step(
        childAsked,
        u: user,
        m: me(consent: ConsentStatus.confirmed),
      ),
      OnboardingStep.childProfile,
    );
    expect(
      step(
        childAsked,
        u: user,
        m: me(consent: ConsentStatus.confirmed, learners: [learner('child')]),
      ),
      OnboardingStep.done,
    );
  });

  test('a parent with only their own profile still needs consent for a child', () {
    expect(
      step(
        childAsked,
        u: user,
        m: me(learners: [learner('self')]),
      ),
      OnboardingStep.consent,
    );
  });

  test('sign-in only: done when profiles exist, otherwise ask questions', () {
    const d = OnboardingDraft(started: true, signInOnly: true);
    expect(step(d), OnboardingStep.account);
    expect(
      step(
        d,
        u: user,
        m: me(learners: [learner('self')]),
      ),
      OnboardingStep.done,
    );
    expect(step(d, u: user, m: me()), OnboardingStep.age);
  });
}
