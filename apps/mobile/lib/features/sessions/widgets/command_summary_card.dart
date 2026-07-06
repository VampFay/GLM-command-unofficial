// Command summary card — derived from `command_started` + `command_completed`.
///
/// Shows: command, started timestamp, exit code, duration, success/failure.
library;

import 'package:flutter/material.dart';

import '../../../core/theme/status_colors.dart';

class CommandSummaryCard extends StatelessWidget {
  const CommandSummaryCard({
    super.key,
    required this.command,
    this.cwd,
    this.startedAt,
    this.exitCode,
    this.signal,
    this.durationMs,
    this.failureReason,
  });

  final String? command;
  final String? cwd;
  final String? startedAt;
  final int? exitCode;
  final String? signal;
  final int? durationMs;
  final String? failureReason;

  @override
  Widget build(BuildContext context) {
    if (command == null || command!.isEmpty) return const SizedBox.shrink();

    final isComplete = exitCode != null || signal != null;
    final isFailed = (exitCode != null && exitCode != 0) || signal != null;

    return Card(
      margin: const EdgeInsets.fromLTRB(12, 8, 12, 0),
      color: isFailed
          ? Colors.red.withValues(alpha: 0.06)
          : (isComplete ? Colors.green.withValues(alpha: 0.06) : null),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(
                  Icons.terminal,
                  size: 18,
                  color: isFailed
                      ? Colors.red.shade300
                      : (isComplete
                          ? Colors.green.shade300
                          : Colors.orange.shade300),
                ),
                const SizedBox(width: 6),
                Text(
                  'COMMAND',
                  style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 0.8,
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                  ),
                ),
                const Spacer(),
                if (isComplete)
                  _ExitBadge(
                    exitCode: exitCode,
                    signal: signal,
                    isFailed: isFailed,
                  ),
              ],
            ),
            const SizedBox(height: 8),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
              decoration: BoxDecoration(
                color: const Color(0xFF1A1D22),
                borderRadius: BorderRadius.circular(6),
                border: Border.all(color: Colors.white.withValues(alpha: 0.08)),
              ),
              child: Text(
                command!,
                style: const TextStyle(
                  fontFamily: 'monospace',
                  fontSize: 13,
                ),
              ),
            ),
            const SizedBox(height: 8),
            Wrap(
              spacing: 16,
              runSpacing: 6,
              children: [
                if (cwd != null && cwd!.isNotEmpty)
                  _MetaItem(label: 'CWD', value: cwd!),
                if (startedAt != null)
                  _MetaItem(label: 'Started', value: formatTime(startedAt!)),
                if (durationMs != null && durationMs! > 0)
                  _MetaItem(
                    label: 'Duration',
                    value: formatDuration(durationMs!),
                  ),
              ],
            ),
            if (isFailed && failureReason != null) ...[
              const SizedBox(height: 10),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: Colors.red.withValues(alpha: 0.1),
                  borderRadius: BorderRadius.circular(6),
                  border: Border.all(color: Colors.red.withValues(alpha: 0.3)),
                ),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Icon(
                      Icons.error_outline,
                      size: 16,
                      color: Colors.red.shade300,
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        failureReason!,
                        style: TextStyle(
                          fontSize: 13,
                          color: Colors.red.shade100,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _ExitBadge extends StatelessWidget {
  const _ExitBadge({
    required this.exitCode,
    required this.signal,
    required this.isFailed,
  });
  final int? exitCode;
  final String? signal;
  final bool isFailed;

  @override
  Widget build(BuildContext context) {
    final label =
        exitCode != null ? 'exit $exitCode' : 'signal ${signal ?? "?"}';
    final color = isFailed ? Colors.red : Colors.green;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.18),
        borderRadius: BorderRadius.circular(6),
        border: Border.all(color: color.withValues(alpha: 0.5)),
      ),
      child: Text(
        label,
        style: TextStyle(
          color: color,
          fontSize: 11,
          fontWeight: FontWeight.w700,
          fontFamily: 'monospace',
        ),
      ),
    );
  }
}

class _MetaItem extends StatelessWidget {
  const _MetaItem({required this.label, required this.value});
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(
          '$label: ',
          style: TextStyle(
            fontSize: 11,
            color: Theme.of(context).colorScheme.onSurfaceVariant,
            fontWeight: FontWeight.w600,
          ),
        ),
        Text(
          value,
          style: const TextStyle(fontSize: 12),
        ),
      ],
    );
  }
}
