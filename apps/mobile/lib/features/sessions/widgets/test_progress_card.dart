// Test progress card — shows the latest `test_progress` event.

import 'package:flutter/material.dart';

import '../../../protocol/agent_event.dart';

class TestProgressCard extends StatelessWidget {
  const TestProgressCard({super.key, required this.event});
  final TestProgressEvent? event;

  @override
  Widget build(BuildContext context) {
    if (event == null) return const SizedBox.shrink();
    final e = event!;
    final pct = e.total > 0 ? (e.passed / e.total).clamp(0.0, 1.0) : 0.0;

    return Card(
      margin: const EdgeInsets.fromLTRB(12, 8, 12, 0),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(
                  Icons.science_outlined,
                  size: 18,
                  color: Colors.purple.shade300,
                ),
                const SizedBox(width: 6),
                Text(
                  'TEST PROGRESS',
                  style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 0.8,
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                  ),
                ),
                const Spacer(),
                Text(
                  e.runner,
                  style: TextStyle(
                    fontSize: 11,
                    fontFamily: 'monospace',
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                _Stat(
                  label: 'Passed',
                  value: '${e.passed}',
                  color: Colors.green,
                ),
                const SizedBox(width: 16),
                _Stat(label: 'Failed', value: '${e.failed}', color: Colors.red),
                const SizedBox(width: 16),
                _Stat(
                  label: 'Skipped',
                  value: '${e.skipped}',
                  color: Colors.grey,
                ),
                const SizedBox(width: 16),
                _Stat(label: 'Total', value: '${e.total}', color: Colors.blue),
              ],
            ),
            const SizedBox(height: 10),
            ClipRRect(
              borderRadius: BorderRadius.circular(4),
              child: LinearProgressIndicator(
                value: pct,
                backgroundColor: Colors.white.withValues(alpha: 0.08),
                valueColor: AlwaysStoppedAnimation(
                  e.failed > 0 ? Colors.red : Colors.green,
                ),
                minHeight: 6,
              ),
            ),
            if (e.current != null && e.current!.isNotEmpty) ...[
              const SizedBox(height: 8),
              Text(
                'Running: ${e.current}',
                style: TextStyle(
                  fontSize: 12,
                  fontStyle: FontStyle.italic,
                  color: Theme.of(context).colorScheme.onSurfaceVariant,
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _Stat extends StatelessWidget {
  const _Stat({
    required this.label,
    required this.value,
    required this.color,
  });
  final String label;
  final String value;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          value,
          style: TextStyle(
            fontSize: 18,
            fontWeight: FontWeight.w700,
            color: color,
            fontFamily: 'monospace',
          ),
        ),
        Text(
          label,
          style: TextStyle(
            fontSize: 10,
            color: Theme.of(context).colorScheme.onSurfaceVariant,
            letterSpacing: 0.5,
          ),
        ),
      ],
    );
  }
}
