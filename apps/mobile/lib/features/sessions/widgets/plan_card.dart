// Plan card — shows the latest `plan_updated` event's steps.
///
/// Steps are shown grouped: completed, active, pending. Failed/skipped steps
/// are visually distinct.
library;

import 'package:flutter/material.dart';

import '../../../protocol/agent_event.dart';

class PlanCard extends StatelessWidget {
  const PlanCard({super.key, required this.event});
  final PlanUpdatedEvent? event;

  @override
  Widget build(BuildContext context) {
    if (event == null || event!.steps.isEmpty) return const SizedBox.shrink();

    return Card(
      margin: const EdgeInsets.fromLTRB(12, 8, 12, 0),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(Icons.list_alt, size: 18, color: Colors.cyan.shade300),
                const SizedBox(width: 6),
                Text(
                  'PLAN',
                  style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 0.8,
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                  ),
                ),
                const Spacer(),
                Text(
                  '${event!.steps.where((s) => s.status == 'completed').length}'
                  '/${event!.steps.length} done',
                  style: TextStyle(
                    fontSize: 11,
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            ...event!.steps.map((step) => _PlanStepRow(step: step)),
          ],
        ),
      ),
    );
  }
}

class _PlanStepRow extends StatelessWidget {
  const _PlanStepRow({required this.step});
  final PlanStep step;

  @override
  Widget build(BuildContext context) {
    final (icon, color) = _stepVisual(step.status);
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, size: 16, color: color),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              step.label,
              style: TextStyle(
                fontSize: 13,
                color: step.status == 'pending'
                    ? Theme.of(context).colorScheme.onSurfaceVariant
                    : null,
                fontWeight: step.status == 'active' ? FontWeight.w600 : null,
                decoration: step.status == 'skipped'
                    ? TextDecoration.lineThrough
                    : null,
              ),
            ),
          ),
        ],
      ),
    );
  }

  (IconData, Color) _stepVisual(String status) {
    switch (status) {
      case 'completed':
        return (Icons.check_circle, Colors.green);
      case 'active':
        return (Icons.play_circle, Colors.amber);
      case 'failed':
        return (Icons.cancel, Colors.red);
      case 'skipped':
        return (Icons.skip_next, Colors.grey);
      default:
        return (Icons.radio_button_unchecked, Colors.grey);
    }
  }
}
