import 'dart:convert';
import 'package:dio/dio.dart';
import '../config.dart';
import '../../protocol/agent_event.dart';

/// REST API client for the GLM Command backend.
///
/// Wraps Dio with typed methods for the session endpoints. All URLs are
/// derived from [AppConfig.apiBaseUrl]. Errors are surfaced as [ApiException]
/// with the status code and a human-readable message.
class ApiClient {
  ApiClient()
      : dio = Dio(
          BaseOptions(
            baseUrl: AppConfig.apiBaseUrl,
            connectTimeout: const Duration(seconds: 5),
            receiveTimeout: const Duration(seconds: 30),
            headers: {
              'Content-Type': 'application/json',
              if (AppConfig.apiToken.isNotEmpty)
                'Authorization': 'Bearer ${AppConfig.apiToken}',
            },
          ),
        );

  final Dio dio;

  /// Fetch all session summaries, sorted by updatedAt descending.
  Future<List<SessionSummary>> listSessions() async {
    try {
      final res = await dio.get<String>('/v1/sessions');
      final body = jsonDecode(res.data!) as Map<String, dynamic>;
      final list = body['sessions'] as List<dynamic>? ?? [];
      return list
          .map((s) => SessionSummary.fromJson(s as Map<String, dynamic>))
          .toList();
    } on DioException catch (e) {
      throw ApiException(_message(e), e.response?.statusCode);
    }
  }

  /// Fetch one session summary by ID.
  Future<SessionSummary> getSession(String sessionId) async {
    try {
      final res = await dio.get<String>('/v1/sessions/$sessionId');
      final body = jsonDecode(res.data!) as Map<String, dynamic>;
      return SessionSummary.fromJson(body);
    } on DioException catch (e) {
      throw ApiException(_message(e), e.response?.statusCode);
    }
  }

  /// Fetch all events for a session, ordered by sequence ascending.
  Future<List<AgentEvent>> getSessionEvents(String sessionId) async {
    try {
      final res = await dio.get<String>('/v1/sessions/$sessionId/events');
      final body = jsonDecode(res.data!) as Map<String, dynamic>;
      final list = body['events'] as List<dynamic>? ?? [];
      return list
          .map((e) => AgentEvent.fromJson(e as Map<String, dynamic>))
          .toList();
    } on DioException catch (e) {
      throw ApiException(_message(e), e.response?.statusCode);
    }
  }

  /// Fetch all decision responses for a session (used to pre-populate the
  /// DecisionCard state when the detail screen loads).
  Future<List<DecisionResponse>> getDecisionResponses(
    String sessionId,
  ) async {
    try {
      final res = await dio.get<String>(
        '/v1/bridge/sessions/$sessionId/decision-responses',
      );
      final body = jsonDecode(res.data!) as Map<String, dynamic>;
      final list = body['responses'] as List<dynamic>? ?? [];
      return list
          .map((r) => DecisionResponse.fromJson(r as Map<String, dynamic>))
          .toList();
    } on DioException catch (e) {
      throw ApiException(_message(e), e.response?.statusCode);
    }
  }

  /// Submit a decision response. Returns the recorded response on success.
  Future<DecisionResponse> submitDecisionResponse({
    required String sessionId,
    required String decisionId,
    required String responseType,
    String? selectedOptionId,
    String? freeText,
  }) async {
    try {
      final payload = <String, dynamic>{'responseType': responseType};
      if (selectedOptionId != null) {
        payload['selectedOptionId'] = selectedOptionId;
      }
      if (freeText != null) payload['freeText'] = freeText;
      final res = await dio.post<String>(
        '/v1/sessions/$sessionId/decisions/$decisionId/responses',
        data: jsonEncode(payload),
      );
      final body = jsonDecode(res.data!) as Map<String, dynamic>;
      return DecisionResponse.fromJson(body);
    } on DioException catch (e) {
      throw ApiException(_message(e), e.response?.statusCode);
    }
  }

  String _message(DioException e) {
    if (e.type == DioExceptionType.connectionTimeout ||
        e.type == DioExceptionType.receiveTimeout ||
        e.type == DioExceptionType.connectionError) {
      return 'Could not connect to ${AppConfig.apiBaseUrl}. Is the API running?';
    }
    return e.message ?? 'Unknown API error';
  }
}

class ApiException implements Exception {
  const ApiException(this.message, this.statusCode);
  final String message;
  final int? statusCode;

  @override
  String toString() => 'ApiException($statusCode): $message';
}

/// Derived session summary — mirrors the API's `SessionSummary` shape.
class SessionSummary {
  const SessionSummary({
    required this.sessionId,
    required this.bridgeId,
    required this.status,
    required this.provider,
    required this.model,
    required this.startedAt,
    required this.updatedAt,
    required this.completedAt,
    required this.latestEventType,
    required this.latestEventTimestamp,
    required this.eventCount,
    required this.currentAction,
    required this.command,
    required this.exitCode,
    required this.failureReason,
  });

  final String sessionId;
  final String bridgeId;
  final String
      status; // 'pending' | 'running' | 'completed' | 'failed' | 'unknown'
  final String? provider;
  final String? model;
  final String? startedAt;
  final String? updatedAt;
  final String? completedAt;
  final String? latestEventType;
  final String? latestEventTimestamp;
  final int eventCount;
  final String? currentAction;
  final String? command;
  final int? exitCode;
  final String? failureReason;

  factory SessionSummary.fromJson(Map<String, dynamic> json) {
    return SessionSummary(
      sessionId: json['sessionId'] as String? ?? '',
      bridgeId: json['bridgeId'] as String? ?? '',
      status: json['status'] as String? ?? 'unknown',
      provider: json['provider'] as String?,
      model: json['model'] as String?,
      startedAt: json['startedAt'] as String?,
      updatedAt: json['updatedAt'] as String?,
      completedAt: json['completedAt'] as String?,
      latestEventType: json['latestEventType'] as String?,
      latestEventTimestamp: json['latestEventTimestamp'] as String?,
      eventCount: json['eventCount'] as int? ?? 0,
      currentAction: json['currentAction'] as String?,
      command: json['command'] as String?,
      exitCode: json['exitCode'] as int?,
      failureReason: json['failureReason'] as String?,
    );
  }
}

/// Decision response — mirrors the API's `DecisionResponse` shape.
///
/// Safety: this model never carries raw shell commands. Only
/// `selectedOptionId` (must match an option from the original decision)
/// or `freeText` (bounded-length text instruction).
class DecisionResponse {
  const DecisionResponse({
    required this.responseId,
    required this.sessionId,
    required this.decisionId,
    required this.bridgeId,
    required this.responseType,
    required this.selectedOptionId,
    required this.freeText,
    required this.createdByDevice,
    required this.status,
    required this.createdAt,
  });

  final String responseId;
  final String sessionId;
  final String decisionId;
  final String bridgeId;
  final String responseType; // 'option_selected' | 'rejected' | 'free_text'
  final String? selectedOptionId;
  final String? freeText;
  final String? createdByDevice;
  final String status; // 'recorded'
  final String createdAt;

  factory DecisionResponse.fromJson(Map<String, dynamic> json) {
    return DecisionResponse(
      responseId: json['responseId'] as String? ?? '',
      sessionId: json['sessionId'] as String? ?? '',
      decisionId: json['decisionId'] as String? ?? '',
      bridgeId: json['bridgeId'] as String? ?? '',
      responseType: json['responseType'] as String? ?? '',
      selectedOptionId: json['selectedOptionId'] as String?,
      freeText: json['freeText'] as String?,
      createdByDevice: json['createdByDevice'] as String?,
      status: json['status'] as String? ?? 'recorded',
      createdAt: json['createdAt'] as String? ?? '',
    );
  }
}
