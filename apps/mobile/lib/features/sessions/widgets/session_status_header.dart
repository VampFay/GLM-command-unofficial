// Session status header — the top of the Agent Live View.
///
/// Shows: sessionId, status, bridgeId, provider, model, startedAt, updatedAt,
/// completedAt. Status is color-coded with a Material 3 chip.
library;

import 'package:flutter/material.dart';

import '../../../core/theme/status_colors.dart';

class SessionStatusHeader extends StatelessWidget {
  const SessionStatusHeader({
    super.key,
    required this.sessionId,
    required this.status,
    required this.bridgeId,
    required this.provider,
    required this.model,
    required this.startedAt,
    required this.updatedAt,
    required this.completedAt,
    required this.eventCount,
  });

  final String sessionId;
  final String status;
  final String bridgeId;
  final String? provider;
  final String? model;
  final String? startedAt;
  final String? updatedAt;
  final String? completedAt;
  final int eventCount;

  @override
  Widget build(BuildContext context) {
    final color = statusColor(status);
    return Card(
      margin: const EdgeInsets.fromLTRB(12, 12, 12, 0),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                _StatusPulse(color: color, active: status == 'running'),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    sessionId,
                    style: const TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
                _StatusChip(color: color, label: statusLabel(status)),
              ],
            ),
            const SizedBox(height: 14),
            Wrap(
              spacing: 16,
              runSpacing: 8,
              children: [
                if (provider != null && provider!.isNotEmpty)
                  _MetaItem(label: 'Provider', value: provider!),
                if (model != null && model!.isNotEmpty)
                  _MetaItem(label: 'Model', value: model!),
                _MetaItem(label: 'Bridge', value: bridgeId),
                _MetaItem(label: 'Events', value: '$eventCount'),
                if (startedAt != null)
                  _MetaItem(
                    label: 'Started',
                    value: formatDateTime(startedAt!),
                  ),
                if (updatedAt != null)
                  _MetaItem(
                    label: 'Updated',
                    value: formatDateTime(updatedAt!),
                  ),
                if (completedAt != null)
                  _MetaItem(
                    label: 'Completed',
                    value: formatDateTime(completedAt!),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _StatusPulse extends StatelessWidget {
  const _StatusPulse({required this.color, required this.active});
  final Color color;
  final bool active;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 14,
      height: 14,
      decoration: BoxDecoration(
        color: color,
        shape: BoxShape.circle,
        boxShadow: active
            ? [
                BoxShadow(
                  color: color.withValues(alpha: 0.5),
                  blurRadius: 10,
                  spreadRadius: 2,
                ),
              ]
            : null,
      ),
    );
  }
}

class _StatusChip extends StatelessWidget {
  const _StatusChip({required this.color, required this.label});
  final Color color;
  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.18),
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: color.withValues(alpha: 0.5)),
      ),
      child: Text(
        label,
        style: TextStyle(
          color: color,
          fontSize: 12,
          fontWeight: FontWeight.w700,
          letterSpacing: 0.8,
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
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label.toUpperCase(),
          style: TextStyle(
            fontSize: 10,
            color: Theme.of(context).colorScheme.onSurfaceVariant,
            letterSpacing: 0.8,
            fontWeight: FontWeight.w600,
          ),
        ),
        const SizedBox(height: 2),
        Text(
          value,
          style: const TextStyle(fontSize: 13),
        ),
      ],
    );
  }
}
