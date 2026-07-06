import 'dart:async';
import 'dart:convert';

import 'package:web_socket_channel/web_socket_channel.dart';

import '../config.dart';
import '../network/api_client.dart';
import '../../protocol/agent_event.dart';

/// Realtime event stream client for a single session.
///
/// On connect:
///   1. Fetches existing events via REST (so the timeline isn't empty while
///      the WS handshake completes).
///   2. Opens a WebSocket to `/v1/sessions/:sessionId/stream`.
///   3. Parses `stream_open`, `history`, and `event` frames.
///   4. Deduplicates events by `eventId` (REST history + WS history may
///      overlap).
///   5. Emits a single sorted stream of events to subscribers.
///
/// Reconnect:
///   - On socket close, attempts to reconnect every [reconnectDelay].
///   - On reconnect, re-fetches REST events to fill any gaps, then re-
///     opens the WebSocket.
///   - Emits [SessionEventStreamState] changes so the UI can show
///     "reconnecting" vs "connected".
class SessionEventStream {
  SessionEventStream({
    required String sessionId,
    Duration? reconnectDelay,
    ApiClient? apiClient,
  })  : _sessionId = sessionId,
        _reconnectDelay = reconnectDelay ?? const Duration(seconds: 3),
        _apiClient = apiClient ?? ApiClient();

  final String _sessionId;
  final Duration _reconnectDelay;
  final ApiClient _apiClient;

  WebSocketChannel? _channel;
  StreamController<List<AgentEvent>>? _eventsController;
  StreamController<SessionEventStreamState>? _stateController;
  Timer? _reconnectTimer;
  bool _disposed = false;
  final Map<String, AgentEvent> _eventsById = {};
  bool _initialRestFetchDone = false;

  /// Live stream of the full event list (sorted by sequence). Emits a new
  /// list every time an event is added.
  Stream<List<AgentEvent>> get events {
    _eventsController ??= StreamController<List<AgentEvent>>(onListen: _start);
    return _eventsController!.stream;
  }

  /// Stream of connection state changes.
  Stream<SessionEventStreamState> get state {
    _stateController ??= StreamController<SessionEventStreamState>.broadcast();
    return _stateController!.stream;
  }

  void _start() {
    _initialRestFetchDone = false;
    _connect();
  }

  Future<void> _connect() async {
    if (_disposed) return;
    _emitState(SessionEventStreamState.connecting);

    // 1. REST backfill (only once — subsequent reconnects rely on the WS
    //    history frame + dedup).
    if (!_initialRestFetchDone) {
      try {
        final events = await _apiClient.getSessionEvents(_sessionId);
        _mergeEvents(events);
        _initialRestFetchDone = true;
      } catch (_) {
        // REST failed — that's OK, the WS may still connect.
      }
    }

    if (_disposed) return;

    // 2. Open WebSocket.
    try {
      const base = AppConfig.apiBaseUrl;
      final wsBase = base.replaceFirst(RegExp(r'^http'), 'ws');
      final uri = Uri.parse('$wsBase/v1/sessions/$_sessionId/stream');
      _channel = WebSocketChannel.connect(uri);
      _emitState(SessionEventStreamState.connected);

      _channel!.stream.listen(
        (data) {
          if (_disposed) return;
          try {
            final frame = jsonDecode(data as String) as Map<String, dynamic>;
            final type = frame['type'] as String?;
            if (type == 'event') {
              final eventJson = frame['event'] as Map<String, dynamic>;
              _mergeEvent(AgentEvent.fromJson(eventJson));
            } else if (type == 'history') {
              final events = frame['events'] as List<dynamic>;
              _mergeEvents(
                events
                    .map((e) => AgentEvent.fromJson(e as Map<String, dynamic>))
                    .toList(),
              );
            }
            // stream_open is intentionally ignored — state is tracked separately.
          } catch (_) {
            // Malformed frame; ignore.
          }
        },
        onError: (Object error) {
          _emitState(SessionEventStreamState.reconnecting);
          _scheduleReconnect();
        },
        onDone: () {
          if (_disposed) return;
          _emitState(SessionEventStreamState.reconnecting);
          _scheduleReconnect();
        },
      );
    } catch (_) {
      _emitState(SessionEventStreamState.reconnecting);
      _scheduleReconnect();
    }
  }

  void _scheduleReconnect() {
    _reconnectTimer?.cancel();
    if (_disposed) return;
    _reconnectTimer = Timer(_reconnectDelay, () {
      _connect();
    });
  }

  void _mergeEvents(List<AgentEvent> events) {
    bool changed = false;
    for (final e in events) {
      if (!_eventsById.containsKey(e.eventId)) {
        _eventsById[e.eventId] = e;
        changed = true;
      }
    }
    if (changed) _emitEvents();
  }

  void _mergeEvent(AgentEvent event) {
    if (_eventsById.containsKey(event.eventId)) return;
    _eventsById[event.eventId] = event;
    _emitEvents();
  }

  void _emitEvents() {
    final list = _eventsById.values.toList()
      ..sort((a, b) => a.sequence.compareTo(b.sequence));
    _eventsController?.add(list);
  }

  void _emitState(SessionEventStreamState s) {
    _stateController?.add(s);
  }

  void dispose() {
    _disposed = true;
    _reconnectTimer?.cancel();
    _channel?.sink.close();
    _channel = null;
    _eventsController?.close();
    _stateController?.close();
  }
}

enum SessionEventStreamState {
  connecting,
  connected,
  reconnecting,
}
