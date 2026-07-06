// Terminal output card — renders `agent_message` events as a scrollable
/// terminal-like stream.
///
/// - stdout lines: default color
/// - stderr lines (prefixed `[stderr]`): red
/// - Monospace font
/// - Last [maxLines] output events only (default 100) to avoid UI freezes
///   on large outputs. Documented in PHASE_6_AGENT_LIVE_VIEW.md.
library;

import 'package:flutter/material.dart';

import '../../../protocol/agent_event.dart';

class TerminalOutputCard extends StatelessWidget {
  const TerminalOutputCard({
    super.key,
    required this.events,
    this.maxLines = 100,
  });

  final List<AgentMessageEvent> events;
  final int maxLines;

  @override
  Widget build(BuildContext context) {
    // Take the last maxLines events, preserving order.
    final visible = events.length > maxLines
        ? events.sublist(events.length - maxLines)
        : events;
    final truncated = events.length > maxLines;

    return Card(
      margin: const EdgeInsets.fromLTRB(12, 8, 12, 0),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(Icons.dvr, size: 18, color: Colors.teal.shade300),
                const SizedBox(width: 6),
                Text(
                  'OUTPUT',
                  style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 0.8,
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                  ),
                ),
                const Spacer(),
                Text(
                  '${events.length} lines',
                  style: TextStyle(
                    fontSize: 11,
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 8),
            if (visible.isEmpty)
              Text(
                'No output yet.',
                style: TextStyle(
                  fontSize: 13,
                  fontStyle: FontStyle.italic,
                  color: Theme.of(context).colorScheme.onSurfaceVariant,
                ),
              )
            else
              Container(
                width: double.infinity,
                constraints: const BoxConstraints(maxHeight: 320),
                decoration: BoxDecoration(
                  color: const Color(0xFF0F1115),
                  borderRadius: BorderRadius.circular(6),
                  border:
                      Border.all(color: Colors.white.withValues(alpha: 0.08)),
                ),
                child: ListView.builder(
                  shrinkWrap: true,
                  padding: const EdgeInsets.symmetric(
                    horizontal: 10,
                    vertical: 8,
                  ),
                  itemCount: visible.length + (truncated ? 1 : 0),
                  itemBuilder: (context, i) {
                    if (truncated && i == 0) {
                      return Padding(
                        padding: const EdgeInsets.only(bottom: 4),
                        child: Text(
                          '⋯ ${events.length - maxLines} earlier lines hidden ⋯',
                          style: TextStyle(
                            fontFamily: 'monospace',
                            fontSize: 11,
                            color: Colors.grey.shade600,
                            fontStyle: FontStyle.italic,
                          ),
                        ),
                      );
                    }
                    final event = visible[i - (truncated ? 1 : 0)];
                    final isStderr = event.content.startsWith('[stderr]');
                    final text = isStderr
                        ? event.content.substring('[stderr]'.length).trim()
                        : event.content;
                    return Text(
                      text,
                      style: TextStyle(
                        fontFamily: 'monospace',
                        fontSize: 12,
                        height: 1.4,
                        color: isStderr
                            ? Colors.red.shade300
                            : Colors.green.shade100,
                      ),
                    );
                  },
                ),
              ),
          ],
        ),
      ),
    );
  }
}
