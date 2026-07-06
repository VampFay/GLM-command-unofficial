import 'dart:async';
import 'package:flutter/material.dart';

import '../../core/network/api_client.dart';
import '../../core/realtime/event_stream.dart';
import '../../protocol/agent_event.dart';

/// Session detail screen — shows the live event timeline for one session.
///
/// Fetches existing events via REST, then opens a WebSocket stream for live
/// updates. Reconnects automatically on disconnect.
class SessionDetailScreen extends StatefulWidget {
  const SessionDetailScreen({super.key, required this.sessionId});

  final String sessionId;

  @override
  State<SessionDetailScreen> createState() => _SessionDetailScreenState();
}

class _SessionDetailScreenState extends State<SessionDetailScreen> {
  final ApiClient _api = ApiClient();
  late final SessionEventStream _stream;
  List<AgentEvent> _events = [];
  SessionSummary? _summary;
  SessionEventStreamState _state = SessionEventStreamState.connecting;
  String? _loadError;

  @override
  void initState() {
    super.initState();
    _stream = SessionEventStream(sessionId: widget.sessionId);
    _stream.events.listen(
      (events) {
        if (!mounted) return;
        setState(() {
          _events = events;
          _loadError = null;
        });
      },
      onError: (Object e) {
        if (!mounted) return;
        setState(() => _loadError = e.toString());
      },
    );
    _stream.state.listen((s) {
      if (!mounted) return;
      setState(() => _state = s);
    });
    _loadSummary();
  }

  Future<void> _loadSummary() async {
    try {
      final s = await _api.getSession(widget.sessionId);
      if (!mounted) return;
      setState(() => _summary = s);
    } catch (_) {
      // Summary is best-effort; the timeline is the primary view.
    }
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
        title: Text(
          widget.sessionId,
          style: const TextStyle(fontSize: 16),
        ),
        centerTitle: false,
        actions: [
          _ConnectionBadge(state: _state),
          const SizedBox(width: 12),
        ],
      ),
      body: Column(
        children: [
          if (_summary != null) _SummaryHeader(summary: _summary!),
          if (_loadError != null)
            Container(
              width: double.infinity,
              color: Colors.red.withValues(alpha: 0.1),
              padding: const EdgeInsets.all(8),
              child: Text(
                'Stream error: $_loadError',
                style: const TextStyle(color: Colors.red, fontSize: 12),
              ),
            ),
          Expanded(child: _buildTimeline()),
        ],
      ),
    );
  }

  Widget _buildTimeline() {
    if (_events.isEmpty && _state == SessionEventStreamState.connecting) {
      return const Center(child: CircularProgressIndicator());
    }
    if (_events.isEmpty) {
      return Center(
        child: Text(
          'No events for this session.',
          style: Theme.of(context).textTheme.bodySmall,
        ),
      );
    }
    return ListView.builder(
      padding: const EdgeInsets.all(12),
      itemCount: _events.length,
      itemBuilder: (context, i) {
        final event = _events[_events.length - 1 - i]; // newest first
        return _EventCard(event: event);
      },
    );
  }
}

class _ConnectionBadge extends StatelessWidget {
  const _ConnectionBadge({required this.state});
  final SessionEventStreamState state;

  @override
  Widget build(BuildContext context) {
    final (color, label) = switch (state) {
      SessionEventStreamState.connected => (Colors.green, 'LIVE'),
      SessionEventStreamState.connecting => (Colors.amber, 'CONNECTING'),
      SessionEventStreamState.reconnecting => (Colors.orange, 'RECONNECTING'),
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.15),
        borderRadius: BorderRadius.circular(6),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 6,
            height: 6,
            decoration: BoxDecoration(
              color: color,
              shape: BoxShape.circle,
            ),
          ),
          const SizedBox(width: 6),
          Text(
            label,
            style: TextStyle(
              color: color,
              fontSize: 11,
              fontWeight: FontWeight.w600,
            ),
          ),
        ],
      ),
    );
  }
}

class _SummaryHeader extends StatelessWidget {
  const _SummaryHeader({required this.summary});
  final SessionSummary summary;

  @override
  Widget build(BuildContext context) {
    final statusColor = _statusColor(summary.status);
    return Card(
      margin: const EdgeInsets.all(12),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Container(
                  width: 10,
                  height: 10,
                  decoration: BoxDecoration(
                    color: statusColor,
                    shape: BoxShape.circle,
                  ),
                ),
                const SizedBox(width: 8),
                Text(
                  summary.status.toUpperCase(),
                  style: TextStyle(
                    color: statusColor,
                    fontSize: 13,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 0.5,
                  ),
                ),
                const Spacer(),
                Text(
                  '${summary.eventCount} events',
                  style: Theme.of(context).textTheme.bodySmall,
                ),
              ],
            ),
            const SizedBox(height: 10),
            if (summary.command != null) _row('Command', summary.command!),
            if (summary.currentAction != null)
              _row('Current', summary.currentAction!),
            if (summary.exitCode != null)
              _row('Exit code', summary.exitCode.toString()),
            if (summary.failureReason != null)
              _row('Failure', summary.failureReason!),
            if (summary.bridgeId.isNotEmpty) _row('Bridge', summary.bridgeId),
            if (summary.model != null) _row('Model', summary.model!),
            if (summary.updatedAt != null)
              _row('Updated', _formatTime(summary.updatedAt!)),
          ],
        ),
      ),
    );
  }

  Widget _row(String label, String value) {
    return Padding(
      padding: const EdgeInsets.only(top: 4),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 80,
            child: Text(
              label,
              style: const TextStyle(
                color: Colors.grey,
                fontSize: 12,
              ),
            ),
          ),
          Expanded(
            child: Text(
              value,
              style: const TextStyle(fontSize: 13),
            ),
          ),
        ],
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

class _EventCard extends StatelessWidget {
  const _EventCard({required this.event});
  final AgentEvent event;

  @override
  Widget build(BuildContext context) {
    final isStderr = event.eventType == 'agent_message' &&
        event.displayLabel.contains('[stderr]');
    final isFailure = event.eventType == 'session_failed';
    final isCompletion = event.eventType == 'session_completed';

    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      color: isFailure
          ? Colors.red.withValues(alpha: 0.08)
          : isCompletion
              ? Colors.green.withValues(alpha: 0.08)
              : null,
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _EventDot(eventType: event.eventType),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Text(
                        event.eventType,
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w600,
                          color: _eventColor(event.eventType),
                        ),
                      ),
                      const Spacer(),
                      Text(
                        '#${event.sequence}',
                        style: const TextStyle(
                          fontSize: 11,
                          color: Colors.grey,
                        ),
                      ),
                      const SizedBox(width: 8),
                      Text(
                        _formatTime(event.timestamp),
                        style: const TextStyle(
                          fontSize: 11,
                          color: Colors.grey,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Text(
                    event.displayLabel,
                    style: TextStyle(
                      fontSize: 13,
                      color: isStderr ? Colors.red.shade300 : null,
                      fontFamily: event.eventType == 'agent_message'
                          ? 'monospace'
                          : null,
                    ),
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

class _EventDot extends StatelessWidget {
  const _EventDot({required this.eventType});
  final String eventType;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 8,
      height: 8,
      margin: const EdgeInsets.only(top: 5),
      decoration: BoxDecoration(
        color: _eventColor(eventType),
        shape: BoxShape.circle,
      ),
    );
  }
}

Color _eventColor(String type) {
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

Color _statusColor(String status) {
  switch (status) {
    case 'running':
      return Colors.blue;
    case 'completed':
      return Colors.green;
    case 'failed':
      return Colors.red;
    case 'paused':
      return Colors.amber;
    default:
      return Colors.grey;
  }
}
