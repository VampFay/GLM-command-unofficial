/// Hand-mirrored protocol types from packages/protocol.
///
/// Phase 2.5 will generate these from the TS package. For now, we only mirror
/// the fields the mobile UI needs for the hello slice.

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
          model: payload['model'] as String? ?? '',
          title: payload['title'] as String? ?? '',
          projectId: payload['projectId'] as String? ?? '',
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

class SessionStartedEvent extends AgentEvent {
  const SessionStartedEvent({
    required super.eventId,
    required super.sequence,
    required super.sessionId,
    required super.bridgeId,
    required super.timestamp,
    required super.protocolVersion,
    required this.model,
    required this.title,
    required this.projectId,
  });

  final String model;
  final String title;
  final String projectId;

  @override
  String get eventType => 'session_started';

  @override
  String get displayLabel => 'Session started: $title ($model)';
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
  String get displayLabel => eventType;
}
