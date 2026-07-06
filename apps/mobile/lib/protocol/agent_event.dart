// Hand-mirrored protocol types from packages/protocol.
///
/// Phase 2.5 will generate these from the TS package. For now, we mirror all
/// 12 AgentEvent types and provide a `displayLabel` for each so the timeline
/// UI can render a friendly one-line summary.
///
/// Unknown event types fall back to `UnknownEvent` so the timeline does not
/// crash if a future protocol version adds a new variant.
library;

sealed class AgentEvent {
  const AgentEvent({
    required this.eventId,
    required this.sequence,
    required this.sessionId,
    required this.bridgeId,
    required this.timestamp,
    required this.protocolVersion,
  });

  final String eventId;
  final int sequence;
  final String sessionId;
  final String bridgeId;
  final String timestamp;
  final String protocolVersion;

  /// Canonical snake_case eventType tag (e.g. `session_started`).
  String get eventType;

  /// Short human-readable label for the timeline.
  String get displayLabel;

  factory AgentEvent.fromJson(Map<String, dynamic> json) {
    final eventType = json['eventType'] as String;
    final payload = (json['payload'] as Map<String, dynamic>?) ?? const {};
    switch (eventType) {
      case 'session_started':
        return SessionStartedEvent(
          eventId: json['eventId'] as String,
          sequence: json['sequence'] as int,
          sessionId: json['sessionId'] as String,
          bridgeId: json['bridgeId'] as String,
          timestamp: json['timestamp'] as String,
          protocolVersion: json['protocolVersion'] as String,
          provider: payload['provider'] as String? ?? '',
          model: payload['model'] as String? ?? '',
          projectId: payload['projectId'] as String? ?? '',
          title: payload['title'] as String? ?? '',
          initialPlan:
              (payload['initialPlan'] as List<dynamic>?)?.cast<String>() ??
                  const [],
        );
      case 'session_status_changed':
        return SessionStatusChangedEvent(
          eventId: json['eventId'] as String,
          sequence: json['sequence'] as int,
          sessionId: json['sessionId'] as String,
          bridgeId: json['bridgeId'] as String,
          timestamp: json['timestamp'] as String,
          protocolVersion: json['protocolVersion'] as String,
          from: payload['from'] as String? ?? '',
          to: payload['to'] as String? ?? '',
          reason: payload['reason'] as String?,
        );
      case 'current_action_changed':
        return CurrentActionChangedEvent(
          eventId: json['eventId'] as String,
          sequence: json['sequence'] as int,
          sessionId: json['sessionId'] as String,
          bridgeId: json['bridgeId'] as String,
          timestamp: json['timestamp'] as String,
          protocolVersion: json['protocolVersion'] as String,
          action: payload['action'] as String? ?? '',
          detail: payload['detail'] as String?,
        );
      case 'plan_updated':
        final steps = (payload['steps'] as List<dynamic>? ?? [])
            .map(
              (s) => PlanStep(
                label: (s as Map<String, dynamic>)['label'] as String? ?? '',
                status: (s)['status'] as String? ?? 'pending',
              ),
            )
            .toList();
        return PlanUpdatedEvent(
          eventId: json['eventId'] as String,
          sequence: json['sequence'] as int,
          sessionId: json['sessionId'] as String,
          bridgeId: json['bridgeId'] as String,
          timestamp: json['timestamp'] as String,
          protocolVersion: json['protocolVersion'] as String,
          steps: steps,
        );
      case 'command_started':
        return CommandStartedEvent(
          eventId: json['eventId'] as String,
          sequence: json['sequence'] as int,
          sessionId: json['sessionId'] as String,
          bridgeId: json['bridgeId'] as String,
          timestamp: json['timestamp'] as String,
          protocolVersion: json['protocolVersion'] as String,
          commandId: payload['commandId'] as String? ?? '',
          command: payload['command'] as String? ?? '',
          cwd: payload['cwd'] as String?,
        );
      case 'command_completed':
        return CommandCompletedEvent(
          eventId: json['eventId'] as String,
          sequence: json['sequence'] as int,
          sessionId: json['sessionId'] as String,
          bridgeId: json['bridgeId'] as String,
          timestamp: json['timestamp'] as String,
          protocolVersion: json['protocolVersion'] as String,
          commandId: payload['commandId'] as String? ?? '',
          exitCode: payload['exitCode'] as int?,
          signal: payload['signal'] as String?,
          durationMs: payload['durationMs'] as int? ?? 0,
        );
      case 'file_changed':
        return FileChangedEvent(
          eventId: json['eventId'] as String,
          sequence: json['sequence'] as int,
          sessionId: json['sessionId'] as String,
          bridgeId: json['bridgeId'] as String,
          timestamp: json['timestamp'] as String,
          protocolVersion: json['protocolVersion'] as String,
          filePath: payload['filePath'] as String? ?? '',
          changeKind: payload['changeKind'] as String? ?? 'modified',
          linesAdded: payload['linesAdded'] as int?,
          linesRemoved: payload['linesRemoved'] as int?,
        );
      case 'decision_required':
        final options = (payload['options'] as List<dynamic>? ?? [])
            .map(
              (o) => DecisionOption(
                id: (o as Map<String, dynamic>)['id'] as String? ?? '',
                label: (o)['label'] as String? ?? '',
                recommended: (o)['recommended'] as bool? ?? false,
              ),
            )
            .toList();
        return DecisionRequiredEvent(
          eventId: json['eventId'] as String,
          sequence: json['sequence'] as int,
          sessionId: json['sessionId'] as String,
          bridgeId: json['bridgeId'] as String,
          timestamp: json['timestamp'] as String,
          protocolVersion: json['protocolVersion'] as String,
          decisionId: payload['decisionId'] as String? ?? '',
          priority: payload['priority'] as String? ?? 'medium',
          title: payload['title'] as String? ?? '',
          options: options,
        );
      case 'agent_message':
        return AgentMessageEvent(
          eventId: json['eventId'] as String,
          sequence: json['sequence'] as int,
          sessionId: json['sessionId'] as String,
          bridgeId: json['bridgeId'] as String,
          timestamp: json['timestamp'] as String,
          protocolVersion: json['protocolVersion'] as String,
          role: payload['role'] as String? ?? 'agent',
          content: payload['content'] as String? ?? '',
        );
      case 'session_completed':
        return SessionCompletedEvent(
          eventId: json['eventId'] as String,
          sequence: json['sequence'] as int,
          sessionId: json['sessionId'] as String,
          bridgeId: json['bridgeId'] as String,
          timestamp: json['timestamp'] as String,
          protocolVersion: json['protocolVersion'] as String,
          summary: payload['summary'] as String? ?? '',
          filesModified: payload['filesModified'] as int? ?? 0,
          testsPassed: payload['testsPassed'] as int?,
          testsFailed: payload['testsFailed'] as int?,
          durationMs: payload['durationMs'] as int? ?? 0,
        );
      case 'session_failed':
        final error = (payload['error'] as Map<String, dynamic>?) ?? const {};
        return SessionFailedEvent(
          eventId: json['eventId'] as String,
          sequence: json['sequence'] as int,
          sessionId: json['sessionId'] as String,
          bridgeId: json['bridgeId'] as String,
          timestamp: json['timestamp'] as String,
          protocolVersion: json['protocolVersion'] as String,
          errorCode: error['code'] as String? ?? '',
          errorMessage: error['message'] as String? ?? '',
        );
      case 'test_progress':
        return TestProgressEvent(
          eventId: json['eventId'] as String,
          sequence: json['sequence'] as int,
          sessionId: json['sessionId'] as String,
          bridgeId: json['bridgeId'] as String,
          timestamp: json['timestamp'] as String,
          protocolVersion: json['protocolVersion'] as String,
          runner: payload['runner'] as String? ?? '',
          passed: payload['passed'] as int? ?? 0,
          failed: payload['failed'] as int? ?? 0,
          skipped: payload['skipped'] as int? ?? 0,
          total: payload['total'] as int? ?? 0,
          current: payload['current'] as String?,
        );
      default:
        return UnknownEvent(
          eventId: json['eventId'] as String,
          sequence: json['sequence'] as int,
          sessionId: json['sessionId'] as String,
          bridgeId: json['bridgeId'] as String,
          timestamp: json['timestamp'] as String,
          protocolVersion: json['protocolVersion'] as String,
          eventType: eventType,
        );
    }
  }
}

// ─── Variants ────────────────────────────────────────────────

class SessionStartedEvent extends AgentEvent {
  const SessionStartedEvent({
    required super.eventId,
    required super.sequence,
    required super.sessionId,
    required super.bridgeId,
    required super.timestamp,
    required super.protocolVersion,
    required this.provider,
    required this.model,
    required this.projectId,
    required this.title,
    required this.initialPlan,
  });

  final String provider;
  final String model;
  final String projectId;
  final String title;
  final List<String> initialPlan;

  @override
  String get eventType => 'session_started';

  @override
  String get displayLabel => 'Session started: $title ($model)';
}

class SessionStatusChangedEvent extends AgentEvent {
  const SessionStatusChangedEvent({
    required super.eventId,
    required super.sequence,
    required super.sessionId,
    required super.bridgeId,
    required super.timestamp,
    required super.protocolVersion,
    required this.from,
    required this.to,
    required this.reason,
  });

  final String from;
  final String to;
  final String? reason;

  @override
  String get eventType => 'session_status_changed';

  @override
  String get displayLabel => 'Status: $from → $to';
}

class CurrentActionChangedEvent extends AgentEvent {
  const CurrentActionChangedEvent({
    required super.eventId,
    required super.sequence,
    required super.sessionId,
    required super.bridgeId,
    required super.timestamp,
    required super.protocolVersion,
    required this.action,
    required this.detail,
  });

  final String action;
  final String? detail;

  @override
  String get eventType => 'current_action_changed';

  @override
  String get displayLabel => detail == null ? action : '$action — $detail';
}

class PlanStep {
  const PlanStep({required this.label, required this.status});
  final String label;
  final String status;
}

class PlanUpdatedEvent extends AgentEvent {
  const PlanUpdatedEvent({
    required super.eventId,
    required super.sequence,
    required super.sessionId,
    required super.bridgeId,
    required super.timestamp,
    required super.protocolVersion,
    required this.steps,
  });

  final List<PlanStep> steps;

  @override
  String get eventType => 'plan_updated';

  @override
  String get displayLabel {
    final active = steps.where((s) => s.status == 'active').toList();
    final activeLabel = active.isEmpty ? 'idle' : active.first.label;
    return 'Plan: ${steps.length} steps — active: $activeLabel';
  }
}

class CommandStartedEvent extends AgentEvent {
  const CommandStartedEvent({
    required super.eventId,
    required super.sequence,
    required super.sessionId,
    required super.bridgeId,
    required super.timestamp,
    required super.protocolVersion,
    required this.commandId,
    required this.command,
    required this.cwd,
  });

  final String commandId;
  final String command;
  final String? cwd;

  @override
  String get eventType => 'command_started';

  @override
  String get displayLabel => 'Run: $command';
}

class CommandCompletedEvent extends AgentEvent {
  const CommandCompletedEvent({
    required super.eventId,
    required super.sequence,
    required super.sessionId,
    required super.bridgeId,
    required super.timestamp,
    required super.protocolVersion,
    required this.commandId,
    required this.exitCode,
    required this.signal,
    required this.durationMs,
  });

  final String commandId;
  final int? exitCode;
  final String? signal;
  final int durationMs;

  @override
  String get eventType => 'command_completed';

  @override
  String get displayLabel {
    final exitStr =
        exitCode == null ? 'signal ${signal ?? "??"}' : 'exit $exitCode';
    final seconds = (durationMs / 1000).toStringAsFixed(1);
    return 'Command done ($exitStr, ${seconds}s)';
  }
}

class FileChangedEvent extends AgentEvent {
  const FileChangedEvent({
    required super.eventId,
    required super.sequence,
    required super.sessionId,
    required super.bridgeId,
    required super.timestamp,
    required super.protocolVersion,
    required this.filePath,
    required this.changeKind,
    required this.linesAdded,
    required this.linesRemoved,
  });

  final String filePath;
  final String changeKind;
  final int? linesAdded;
  final int? linesRemoved;

  @override
  String get eventType => 'file_changed';

  @override
  String get displayLabel {
    final delta = linesAdded != null && linesRemoved != null
        ? ' (+$linesAdded/-$linesRemoved)'
        : '';
    return '$changeKind: $filePath$delta';
  }
}

class DecisionOption {
  const DecisionOption({
    required this.id,
    required this.label,
    required this.recommended,
  });
  final String id;
  final String label;
  final bool recommended;
}

class DecisionRequiredEvent extends AgentEvent {
  const DecisionRequiredEvent({
    required super.eventId,
    required super.sequence,
    required super.sessionId,
    required super.bridgeId,
    required super.timestamp,
    required super.protocolVersion,
    required this.decisionId,
    required this.priority,
    required this.title,
    required this.options,
  });

  final String decisionId;
  final String priority;
  final String title;
  final List<DecisionOption> options;

  @override
  String get eventType => 'decision_required';

  @override
  String get displayLabel => '⚠ Decision: $title';
}

class AgentMessageEvent extends AgentEvent {
  const AgentMessageEvent({
    required super.eventId,
    required super.sequence,
    required super.sessionId,
    required super.bridgeId,
    required super.timestamp,
    required super.protocolVersion,
    required this.role,
    required this.content,
  });

  final String role;
  final String content;

  @override
  String get eventType => 'agent_message';

  @override
  String get displayLabel {
    final preview =
        content.length > 80 ? '${content.substring(0, 80)}…' : content;
    return '$role: $preview';
  }
}

class SessionCompletedEvent extends AgentEvent {
  const SessionCompletedEvent({
    required super.eventId,
    required super.sequence,
    required super.sessionId,
    required super.bridgeId,
    required super.timestamp,
    required super.protocolVersion,
    required this.summary,
    required this.filesModified,
    required this.testsPassed,
    required this.testsFailed,
    required this.durationMs,
  });

  final String summary;
  final int filesModified;
  final int? testsPassed;
  final int? testsFailed;
  final int durationMs;

  @override
  String get eventType => 'session_completed';

  @override
  String get displayLabel {
    final tests = testsPassed != null ? ' · $testsPassed tests passed' : '';
    return '✓ Completed: $summary$tests';
  }
}

class SessionFailedEvent extends AgentEvent {
  const SessionFailedEvent({
    required super.eventId,
    required super.sequence,
    required super.sessionId,
    required super.bridgeId,
    required super.timestamp,
    required super.protocolVersion,
    required this.errorCode,
    required this.errorMessage,
  });

  final String errorCode;
  final String errorMessage;

  @override
  String get eventType => 'session_failed';

  @override
  String get displayLabel => '✗ Failed: $errorMessage ($errorCode)';
}

class TestProgressEvent extends AgentEvent {
  const TestProgressEvent({
    required super.eventId,
    required super.sequence,
    required super.sessionId,
    required super.bridgeId,
    required super.timestamp,
    required super.protocolVersion,
    required this.runner,
    required this.passed,
    required this.failed,
    required this.skipped,
    required this.total,
    required this.current,
  });

  final String runner;
  final int passed;
  final int failed;
  final int skipped;
  final int total;
  final String? current;

  @override
  String get eventType => 'test_progress';

  @override
  String get displayLabel {
    final cur = current == null ? '' : ' · running: $current';
    return '$runner: $passed/$total passed, $failed failed$cur';
  }
}

class UnknownEvent extends AgentEvent {
  const UnknownEvent({
    required super.eventId,
    required super.sequence,
    required super.sessionId,
    required super.bridgeId,
    required super.timestamp,
    required super.protocolVersion,
    required this.eventType,
  });

  @override
  final String eventType;

  @override
  String get displayLabel => 'Unknown event: $eventType';
}
