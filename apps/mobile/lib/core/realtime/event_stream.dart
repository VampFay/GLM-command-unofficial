import 'dart:async';
import 'dart:convert';

import 'package:web_socket_channel/web_socket_channel.dart';

import '../core/config.dart';
import '../protocol/agent_event.dart';

/// Realtime event stream client for a single session.
///
/// Connects to `WS /v1/sessions/:sessionId/stream`. On connect, the server
/// sends `stream_open` followed by `history` (any existing events) and then
/// pushes `event` frames as new events are ingested.
///
/// The stream is a single-subscription [Stream<AgentEvent>]. Reconnect logic
/// lands in Phase 4.
class SessionEventStream {
  SessionEventStream({required String sessionId}) : _sessionId = sessionId;

  final String _sessionId;
  WebSocketChannel? _channel;
  StreamController<AgentEvent>? _controller;

  /// Live stream of events for the session. Includes history on connect.
  Stream<AgentEvent> get events {
    _controller ??= StreamController<AgentEvent>(
      onListen: _connect,
      onCancel: _disconnect,
    );
    return _controller!.stream;
  }

  void _connect() {
    final base = AppConfig.apiBaseUrl;
    final wsBase = base.replaceFirst(RegExp(r'^http'), 'ws');
    final uri = Uri.parse('$wsBase/v1/sessions/$_sessionId/stream');
    _channel = WebSocketChannel.connect(uri);

    _channel!.stream.listen(
      (data) {
        if (_controller?.isClosed ?? true) return;
        try {
          final frame = jsonDecode(data as String) as Map<String, dynamic>;
          final type = frame['type'] as String?;
          if (type == 'event') {
            final eventJson = frame['event'] as Map<String, dynamic>;
            _controller?.add(AgentEvent.fromJson(eventJson));
          } else if (type == 'history') {
            final events = frame['events'] as List<dynamic>;
            for (final e in events) {
              _controller?.add(AgentEvent.fromJson(e as Map<String, dynamic>));
            }
          }
          // stream_open is intentionally ignored — UI shows "connected" via
          // the absence of an error state.
        } catch (_) {
          // Malformed frame; ignore — server contract is trusted in dev.
        }
      },
      onError: (Object error) {
        _controller?.addError(error);
      },
      onDone: () {
        // Socket closed. Phase 4 will add reconnect with backoff.
      },
    );
  }

  void _disconnect() {
    _channel?.sink.close();
    _channel = null;
    _controller?.close();
    _controller = null;
  }

  void dispose() => _disconnect();
}
