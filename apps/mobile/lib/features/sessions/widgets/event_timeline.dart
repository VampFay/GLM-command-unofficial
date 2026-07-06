// Event timeline — renders all events newest-first with type-colored
/// dots, sequence numbers, timestamps, and friendly labels.
///
/// Handles all 12 event types safely. UnknownEvent renders without crashing.
library;

import 'package:flutter/material.dart';

import '../../../core/theme/status_colors.dart';
import '../../../protocol/agent_event.dart';

class EventTimeline extends StatelessWidget {
  const EventTimeline({super.key, required this.events});

  final List<AgentEvent> events;

  @override
  Widget build(BuildContext context) {
    if (events.isEmpty) {
      return Padding(
        padding: const EdgeInsets.all(24),
        child: Center(
          child: Text(
            'No events yet.',
            style: TextStyle(
              color: Theme.of(context).colorScheme.onSurfaceVariant,
              fontStyle: FontStyle.italic,
            ),
          ),
        ),
      );
    }
    // Newest first.
    final reversed = events.reversed.toList();
    return ListView.builder(
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(12, 8, 12, 16),
      itemCount: reversed.length,
      itemBuilder: (context, i) {
        final event = reversed[i];
        return _EventRow(event: event);
      },
    );
  }
}

class _EventRow extends StatelessWidget {
  const _EventRow({required this.event});
  final AgentEvent event;

  @override
  Widget build(BuildContext context) {
    final color = eventTypeColor(event.eventType);
    final isFailure = event.eventType == 'session_failed';
    final isCompletion = event.eventType == 'session_completed';
    final isDecision = event.eventType == 'decision_required';

    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Timeline dot + connector line
          SizedBox(
            width: 20,
            child: Column(
              children: [
                Container(
                  width: 10,
                  height: 10,
                  margin: const EdgeInsets.only(top: 4),
                  decoration: BoxDecoration(
                    color: color,
                    shape: BoxShape.circle,
                  ),
                ),
                Container(
                  width: 1,
                  height: 28,
                  color: Colors.white.withValues(alpha: 0.1),
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
              decoration: BoxDecoration(
                color: isFailure
                    ? Colors.red.withValues(alpha: 0.06)
                    : isCompletion
                        ? Colors.green.withValues(alpha: 0.06)
                        : isDecision
                            ? Colors.deepOrange.withValues(alpha: 0.06)
                            : null,
                borderRadius: BorderRadius.circular(6),
                border: Border.all(
                  color: Colors.white.withValues(alpha: 0.06),
                ),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Text(
                        event.eventType,
                        style: TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.w700,
                          color: color,
                          fontFamily: 'monospace',
                        ),
                      ),
                      const Spacer(),
                      Text(
                        '#${event.sequence}',
                        style: TextStyle(
                          fontSize: 10,
                          color: Theme.of(context).colorScheme.onSurfaceVariant,
                        ),
                      ),
                      const SizedBox(width: 8),
                      Text(
                        formatTime(event.timestamp),
                        style: TextStyle(
                          fontSize: 10,
                          color: Theme.of(context).colorScheme.onSurfaceVariant,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 3),
                  Text(
                    event.displayLabel,
                    style: const TextStyle(fontSize: 13),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
