// Files changed card — lists `file_changed` events.
///
/// Shows file path, change kind, and additions/deletions. No diff viewer —
/// the protocol does not carry diff content in the file_changed payload
/// (only a `diffId` reference). Diff display is a future phase.
library;

import 'package:flutter/material.dart';

import '../../../protocol/agent_event.dart';

class FilesChangedCard extends StatelessWidget {
  const FilesChangedCard({super.key, required this.events});
  final List<FileChangedEvent> events;

  @override
  Widget build(BuildContext context) {
    if (events.isEmpty) return const SizedBox.shrink();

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
                  Icons.folder_open,
                  size: 18,
                  color: Colors.indigo.shade300,
                ),
                const SizedBox(width: 6),
                Text(
                  'FILES CHANGED',
                  style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 0.8,
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                  ),
                ),
                const Spacer(),
                Text(
                  '${events.length} files',
                  style: TextStyle(
                    fontSize: 11,
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            ...events.map((e) => _FileRow(event: e)),
          ],
        ),
      ),
    );
  }
}

class _FileRow extends StatelessWidget {
  const _FileRow({required this.event});
  final FileChangedEvent event;

  @override
  Widget build(BuildContext context) {
    final (icon, color) = _changeVisual(event.changeKind);
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, size: 16, color: color),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              event.filePath,
              style: const TextStyle(
                fontSize: 13,
                fontFamily: 'monospace',
              ),
            ),
          ),
          if (event.linesAdded != null || event.linesRemoved != null)
            Text(
              '+${event.linesAdded ?? 0} −${event.linesRemoved ?? 0}',
              style: TextStyle(
                fontSize: 11,
                fontFamily: 'monospace',
                color: Theme.of(context).colorScheme.onSurfaceVariant,
              ),
            ),
        ],
      ),
    );
  }

  (IconData, Color) _changeVisual(String kind) {
    switch (kind) {
      case 'created':
        return (Icons.add_circle_outline, Colors.green);
      case 'modified':
        return (Icons.edit, Colors.amber);
      case 'deleted':
        return (Icons.remove_circle_outline, Colors.red);
      default:
        return (Icons.visibility_outlined, Colors.blue);
    }
  }
}
