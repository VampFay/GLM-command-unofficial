import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'features/command/command_screen.dart';

/// Root widget. Theme + router.
class GlmCommandApp extends ConsumerWidget {
  const GlmCommandApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return MaterialApp(
      title: 'GLM Command',
      debugShowCheckedModeBanner: false,
      theme: _buildTheme(Brightness.dark),
      home: const CommandScreen(),
    );
  }
}

/// Calm, operational, dark-first. See product brief → "UI AND UX".
ThemeData _buildTheme(Brightness brightness) {
  final scheme = ColorScheme.fromSeed(
    seedColor: const Color(0xFF4F86F7),
    brightness: brightness,
  );
  return ThemeData(
    useMaterial3: true,
    colorScheme: scheme,
    scaffoldBackgroundColor: const Color(0xFF0B0D10),
    appBarTheme: const AppBarTheme(
      backgroundColor: Color(0xFF0B0D10),
      foregroundColor: Colors.white,
      elevation: 0,
    ),
    cardTheme: CardThemeData(
      color: const Color(0xFF15181D),
      elevation: 0,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
    ),
    textTheme: const TextTheme(
      titleLarge: TextStyle(
        fontSize: 22,
        fontWeight: FontWeight.w600,
        letterSpacing: -0.3,
      ),
      bodyMedium: TextStyle(fontSize: 14, height: 1.4),
    ),
  );
}
