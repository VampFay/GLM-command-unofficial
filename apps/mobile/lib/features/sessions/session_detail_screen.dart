/// Session detail screen — the Agent Live View.
///
/// Composes:
///   - SessionStatusHeader
///   - CurrentActionCard
///   - CommandSummaryCard
///   - TerminalOutputCard (agent_message events)
///   - PlanCard (if plan_updated events exist)
///   - TestProgressCard (if test_progress events exist)
///   - FilesChangedCard (if file_changed events exist)
///   - DecisionCard (if decision_required events exist)
///   - SessionMetadataCard
///   - EventTimeline
///
/// Fetches existing events via REST, then streams live via WebSocket.
/// Deduplicates by eventId, sorts by sequence, auto-reconnects.

import 'dart:async';
import 'package:flutter/material.dart';

import '../../core/network/api_client.dart';
import '../../core/realtime/event_stream.dart';
import '../../core/theme/status_colors.dart';
import '../../protocol/agent_event.dart';
import 'widgets/command_summary_card.dart';
import 'widgets/current_action_card.dart';
import 'widgets/decision_card.dart';
import 'widgets/event_timeline.dart';
import 'widgets/files_changed_card.dart';
import 'widgets/plan_card.dart';
import 'widgets/session_metadata_card.dart';
import 'widgets/session_status_header.dart';
import 'widgets/terminal_output_card.dart';
import 'widgets/test_progress_card.dart';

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
  List<DecisionResponse> _decisionResponses = [];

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
        _loadSummary();
        _loadDecisionResponses();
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
    _loadDecisionResponses();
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

  Future<void> _loadDecisionResponses() async {
    try {
      final responses = await _api.getDecisionResponses(widget.sessionId);
      if (!mounted) return;
      setState(() => _decisionResponses = responses);
    } catch (_) {
      // Best-effort; the DecisionCard still renders without prior responses.
    }
  }

  @override
  void dispose() {
    _stream.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    // Derive view-model data from events.
    final currentAction = _latestCurrentAction();
    final commandStarted = _latestCommandStarted();
    final commandCompleted = _latestCommandCompleted();
    final agentMessages = _events.whereType<AgentMessageEvent>().toList();
    final planEvent = _latestPlan();
    final testProgress = _latestTestProgress();
    final fileChanges = _events.whereType<FileChangedEvent>().toList();
    final decisions = _events.whereType<DecisionRequiredEvent>().toList();

    // Use summary values where they're more reliable than derived-from-events.
    final status = _summary?.status ?? _derivedStatus();
    final failureReason = _summary?.failureReason ??
        (commandCompleted?.exitCode != null && commandCompleted!.exitCode != 0
            ? 'Command exited with code ${commandCompleted.exitCode}'
            : null);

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
      body: _events.isEmpty && _state == SessionEventStreamState.connecting
          ? const Center(child: CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: _loadSummary,
              child: ListView(
                padding: const EdgeInsets.only(bottom: 32),
                children: [
                  SessionStatusHeader(
                    sessionId: widget.sessionId,
                    status: status,
                    bridgeId: _summary?.bridgeId ??
                        (_events.isNotEmpty ? _events.first.bridgeId : ''),
                    provider: _summary?.provider,
                    model: _summary?.model,
                    startedAt: _summary?.startedAt,
                    updatedAt: _summary?.updatedAt ??
                        (_events.isNotEmpty ? _events.last.timestamp : null),
                    completedAt: _summary?.completedAt,
                    eventCount: _events.length,
                  ),
                  if (_loadError != null)
                    Container(
                      margin: const EdgeInsets.fromLTRB(12, 8, 12, 0),
                      padding: const EdgeInsets.all(8),
                      decoration: BoxDecoration(
                        color: Colors.red.withValues(alpha: 0.1),
                        borderRadius: BorderRadius.circular(6),
                      ),
                      child: Text(
                        'Stream error: $_loadError',
                        style: const TextStyle(color: Colors.red, fontSize: 12),
                      ),
                    ),
                  CurrentActionCard(
                    action: currentAction?.action ?? _summary?.currentAction,
                    detail: currentAction?.detail,
                  ),
                  CommandSummaryCard(
                    command: commandStarted?.command ?? _summary?.command,
                    cwd: commandStarted?.cwd,
                    startedAt: commandStarted?.timestamp,
                    exitCode: commandCompleted?.exitCode ?? _summary?.exitCode,
                    signal: commandCompleted?.signal,
                    durationMs: commandCompleted?.durationMs,
                    failureReason: failureReason,
                  ),
                  TerminalOutputCard(events: agentMessages),
                  PlanCard(event: planEvent),
                  TestProgressCard(event: testProgress),
                  FilesChangedCard(events: fileChanges),
                  DecisionCard(
                    sessionId: widget.sessionId,
                    events: decisions,
                    apiClient: _api,
                    initialResponses: _decisionResponses,
                  ),
                  SessionMetadataCard(
                    latestEventType:
                        _summary?.latestEventType ?? (_events.isNotEmpty ? _events.last.eventType : null),
                    latestEventTimestamp: _summary?.latestEventTimestamp ??
                        (_events.isNotEmpty ? _events.last.timestamp : null),
                    eventCount: _events.length,
                    failureReason: failureReason,
                  ),
                  // Section header for timeline
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 16, 16, 4),
                    child: Text(
                      'EVENT TIMELINE',
                      style: TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                        letterSpacing: 1.0,
                        color: Theme.of(context).colorScheme.onSurfaceVariant,
                      ),
                    ),
                  ),
                  EventTimeline(events: _events),
                ],
              ),
            ),
    );
  }

  // ─── Event extraction helpers ───────────────────────────────

  CurrentActionChangedEvent? _latestCurrentAction() {
    for (final e in _events.reversed) {
      if (e is CurrentActionChangedEvent) return e;
    }
    return null;
  }

  CommandStartedEvent? _latestCommandStarted() {
    for (final e in _events.reversed) {
      if (e is CommandStartedEvent) return e;
    }
    return null;
  }

  CommandCompletedEvent? _latestCommandCompleted() {
    for (final e in _events.reversed) {
      if (e is CommandCompletedEvent) return e;
    }
    return null;
  }

  PlanUpdatedEvent? _latestPlan() {
    for (final e in _events.reversed) {
      if (e is PlanUpdatedEvent) return e;
    }
    return null;
  }

  TestProgressEvent? _latestTestProgress() {
    for (final e in _events.reversed) {
      if (e is TestProgressEvent) return e;
    }
    return null;
  }

  /// Derive a status from events when the summary isn't available yet.
  String _derivedStatus() {
    if (_events.isEmpty) return 'pending';
    for (final e in _events.reversed) {
      if (e is SessionCompletedEvent) return 'completed';
      if (e is SessionFailedEvent) return 'failed';
    }
    // If session_started is present but no completion, it's running.
    if (_events.any((e) => e is SessionStartedEvent)) return 'running';
    return 'pending';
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
