/// Decision card — displays `decision_required` events.
///
/// Phase 6: display only. Approve/reject/free-text actions land in Phase 7.
/// The card shows the decision title, priority, options, and a note that
/// interactive response is coming soon. No fake disabled buttons.

import 'package:flutter/material.dart';

import '../../../protocol/agent_event.dart';

class DecisionCard extends StatelessWidget {
  const DecisionCard({super.key, required this.events});
  final List<DecisionRequiredEvent> events;

  @override
  Widget build(BuildContext context) {
    if (events.isEmpty) return const SizedBox.shrink();

    return Column(
      children: events.map((e) => _DecisionItem(event: e)).toList(),
    );
  }
}

class _DecisionItem extends StatelessWidget {
  const _DecisionItem({required this.event});
  final DecisionRequiredEvent event;

  @override
  Widget build(BuildContext context) {
    final priorityColor = _priorityColor(event.priority);
    return Card(
      margin: const EdgeInsets.fromLTRB(12, 8, 12, 0),
      color: Colors.deepOrange.withValues(alpha: 0.06),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(Icons.help_outline, size: 18, color: priorityColor),
                const SizedBox(width: 6),
                Text(
                  'DECISION REQUIRED',
                  style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 0.8,
                    color: priorityColor,
                  ),
                ),
                const Spacer(),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                  decoration: BoxDecoration(
                    color: priorityColor.withValues(alpha: 0.2),
                    borderRadius: BorderRadius.circular(4),
                  ),
                  child: Text(
                    event.priority.toUpperCase(),
                    style: TextStyle(
                      fontSize: 10,
                      fontWeight: FontWeight.w700,
                      color: priorityColor,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            Text(
              event.title,
              style: const TextStyle(
                fontSize: 15,
                fontWeight: FontWeight.w600,
              ),
            ),
            const SizedBox(height: 8),
            ...event.options.map((opt) => Padding(
                  padding: const EdgeInsets.only(bottom: 4),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Container(
                        width: 18,
                        height: 18,
                        margin: const EdgeInsets.only(top: 2),
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          border: Border.all(
                            color: opt.recommended
                                ? Colors.green
                                : Colors.grey,
                            width: 1.5,
                          ),
                        ),
                        child: opt.recommended
                            ? const Icon(Icons.check, size: 12, color: Colors.green)
                            : null,
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              opt.label,
                              style: TextStyle(
                                fontSize: 13,
                                fontWeight: opt.recommended
                                    ? FontWeight.w600
                                    : null,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                )),
          ],
        ),
      ),
    );
  }

  Color _priorityColor(String priority) {
    switch (priority) {
      case 'critical':
        return Colors.red;
      case 'high':
        return Colors.deepOrange;
      case 'medium':
        return Colors.amber;
      default:
        return Colors.blueGrey;
    }
  }
}
