import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/config.dart';
import '../../core/realtime/event_stream.dart';
import '../../protocol/agent_event.dart';

/// Command screen — operational overview.
///
/// Phase 0.5: connects to the demo session's event stream and renders a
/// live timeline. Phase 5 will replace this with the multi-agent overview.
class CommandScreen extends ConsumerStatefulWidget {
  const CommandScreen({super.key});

  @override
  ConsumerState<CommandScreen> createState() => _CommandScreenState();
}

class _CommandScreenState extends ConsumerState<CommandScreen> {
  late final SessionEventStream _stream;
  final List<AgentEvent> _events = [];
  String? _status;

  @override
  void initState() {
    super.initState();
    _stream = SessionEventStream(sessionId: AppConfig.demoSessionId);
    _status = 'Connecting to session "${AppConfig.demoSessionId}"…';
    _stream.events.listen(
      (event) {
        if (!mounted) return;
        setState(() {
          _events.add(event);
          _status = null;
        });
      },
      onError: (Object error) {
        if (!mounted) return;
        setState(() {
          _status = 'Stream error: $error';
        });
      },
    );
  }

  @override
  void dispose() {
    _stream.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('GLM COMMAND'),
        centerTitle: false,
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          _SessionHeader(
            sessionId: AppConfig.demoSessionId,
            status: _status ?? _deriveStatus(),
            eventCount: _events.length,
          ),
          const SizedBox(height: 16),
          if (_events.isEmpty)
            _EmptyState(hint: _status ?? 'Waiting for events from the Bridge…')
          else
            ...[
              for (final event in _events.reversed) _EventCard(event: event),
            ],
        ],
      ),
    );
  }

  String _deriveStatus() {
    if (_events.isEmpty) return 'No events yet';
    final last = _events.last;
    return 'Last: ${last.displayLabel}';
  }
}

class _SessionHeader extends StatelessWidget {
  const _SessionHeader({
    required this.sessionId,
    required this.status,
    required this.eventCount,
  });

  final String sessionId;
  final String status;
  final int eventCount;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'SESSION',
              style: Theme.of(context).textTheme.labelSmall?.copyWith(
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                    letterSpacing: 1.5,
                  ),
            ),
            const SizedBox(height: 4),
            Text(
              sessionId,
              style: Theme.of(context).textTheme.titleLarge,
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        '$eventCount',
                        style: Theme.of(context).textTheme.headlineMedium,
                      ),
                      const Text('EVENTS'),
                    ],
                  ),
                ),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'LIVE',
                        style: Theme.of(context).textTheme.headlineMedium?.copyWith(
                              color: Colors.green,
                            ),
                      ),
                      const Text('STREAM'),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            Text(
              status,
              style: Theme.of(context).textTheme.bodySmall,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
            ),
          ],
        ),
      ),
    );
  }
}

class _EventCard extends StatelessWidget {
  const _EventCard({required this.event});
  final AgentEvent event;

  @override
  Widget build(BuildContext context) {
    final time = _formatTime(event.timestamp);
    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _EventBadge(eventType: event.eventType),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    event.displayLabel,
                    style: const TextStyle(fontWeight: FontWeight.w500),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    'seq ${event.sequence} · $time · ${event.eventId.substring(0, 12)}…',
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  String _formatTime(String iso) {
    try {
      final dt = DateTime.parse(iso).toLocal();
      return '${dt.hour.toString().padLeft(2, '0')}:'
          '${dt.minute.toString().padLeft(2, '0')}:'
          '${dt.second.toString().padLeft(2, '0')}';
    } catch (_) {
      return iso;
    }
  }
}

class _EventBadge extends StatelessWidget {
  const _EventBadge({required this.eventType});
  final String eventType;

  @override
  Widget build(BuildContext context) {
    final color = _colorFor(eventType);
    return Container(
      width: 8,
      height: 8,
      margin: const EdgeInsets.only(top: 6),
      decoration: BoxDecoration(
        color: color,
        shape: BoxShape.circle,
      ),
    );
  }

  Color _colorFor(String type) {
    switch (type) {
      case 'session_started':
        return Colors.blue;
      case 'session_status_changed':
        return Colors.lightBlue;
      case 'current_action_changed':
        return Colors.amber;
      case 'plan_updated':
        return Colors.cyan;
      case 'command_started':
        return Colors.orange;
      case 'command_completed':
        return Colors.teal;
      case 'file_changed':
        return Colors.indigo;
      case 'decision_required':
        return Colors.deepOrange;
      case 'agent_message':
        return Colors.grey;
      case 'session_completed':
        return Colors.green;
      case 'session_failed':
        return Colors.red;
      case 'test_progress':
        return Colors.purple;
      default:
        return Colors.blueGrey;
    }
  }
}

class _EmptyState extends StatelessWidget {
  const _EmptyState({required this.hint});
  final String hint;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 36),
        child: Column(
          children: [
            Icon(
              Icons.sensors,
              size: 36,
              color: Theme.of(context)
                  .colorScheme
                  .onSurfaceVariant
                  .withValues(alpha: 0.5),
            ),
            const SizedBox(height: 12),
            Text(
              hint,
              style: Theme.of(context).textTheme.bodySmall,
              textAlign: TextAlign.center,
            ),
          ],
        ),
      ),
    );
  }
}
