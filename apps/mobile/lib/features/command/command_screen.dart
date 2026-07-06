import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Command screen — the operational overview.
///
/// "A user should understand the state of every AI agent within five seconds
/// of opening the application."
class CommandScreen extends ConsumerWidget {
  const CommandScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('GLM COMMAND'),
        centerTitle: false,
      ),
      body: const _CommandBody(),
      floatingActionButton: FloatingActionButton(
        onPressed: () {},
        child: const Icon(Icons.add),
      ),
    );
  }
}

class _CommandBody extends StatelessWidget {
  const _CommandBody();

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: const [
        _StatusSummary(activeAgents: 0, needsAttention: 0),
        SizedBox(height: 16),
        _EmptyState(),
      ],
    );
  }
}

class _StatusSummary extends StatelessWidget {
  final int activeAgents;
  final int needsAttention;
  const _StatusSummary({required this.activeAgents, required this.needsAttention});

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    '$activeAgents',
                    style: Theme.of(context).textTheme.headlineMedium,
                  ),
                  const Text('ACTIVE AGENTS'),
                ],
              ),
            ),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    '$needsAttention',
                    style: Theme.of(context).textTheme.headlineMedium?.copyWith(
                          color: needsAttention > 0 ? Colors.amber : null,
                        ),
                  ),
                  const Text('NEEDS ATTENTION'),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _EmptyState extends StatelessWidget {
  const _EmptyState();

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 48),
        child: Column(
          children: [
            Icon(
              Icons.sensors_off,
              size: 48,
              color: Theme.of(context)
                  .colorScheme
                  .onSurfaceVariant
                  .withValues(alpha: 0.4),
            ),
            const SizedBox(height: 16),
            const Text(
              'No agents running',
              style: TextStyle(fontWeight: FontWeight.w500),
            ),
            const SizedBox(height: 8),
            Text(
              'Start a GLM agent on your machine with the Bridge to see it here.',
              style: Theme.of(context).textTheme.bodySmall,
              textAlign: TextAlign.center,
            ),
          ],
        ),
      ),
    );
  }
}
