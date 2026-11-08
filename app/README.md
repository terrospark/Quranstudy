# Jariya app (Flutter)

```bash
cp .env.example .env
flutter pub get
flutter run --dart-define-from-file=.env
flutter analyze && flutter test
```

Structure: `lib/core` (config, theme, router, network, shared widgets) and
`lib/features/<feature>/{data,domain,ui}`. State is managed with Riverpod; navigation with
go_router. No analytics, ads or tracking SDKs may be added.
