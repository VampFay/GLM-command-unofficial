/// App-wide configuration.
///
/// Centralises API base URL so it can be changed in one place. For the Android
/// emulator, use `http://10.0.2.2:3000` (the emulator's alias for the host's
/// localhost). For iOS simulator and desktop, use `http://localhost:3000`.
class AppConfig {
  const AppConfig._();

  /// Base URL of the GLM Command API, no trailing slash.
  static const String apiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'http://localhost:3000',
  );

  /// Demo session ID the Command screen subscribes to in Phase 0.5.
  static const String demoSessionId = 'demo-session';

  /// Optional API token for BETA_API_TOKEN authentication.
  /// Set via `--dart-define=API_TOKEN=...`. If empty, no Authorization
  /// header is sent. Only needed when the backend has BETA_API_TOKEN configured.
  static const String apiToken = String.fromEnvironment('API_TOKEN', defaultValue: '');
}
