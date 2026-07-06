// Shared color helpers for session status and event types.
///
/// Used by session cards, the status header, and the timeline so the
/// palette is consistent across the app.
library;

import 'package:flutter/material.dart';

/// Color for a session status string.
Color statusColor(String status) {
  switch (status) {
    case 'running':
      return Colors.blue;
    case 'completed':
      return Colors.green;
    case 'failed':
      return Colors.red;
    case 'paused':
      return Colors.amber;
    case 'pending':
      return Colors.grey;
    default:
      return Colors.blueGrey;
  }
}

/// Color for an eventType tag.
Color eventTypeColor(String type) {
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

/// A short uppercase label for a status, suitable for chips.
String statusLabel(String status) {
  switch (status) {
    case 'running':
      return 'RUNNING';
    case 'completed':
      return 'COMPLETED';
    case 'failed':
      return 'FAILED';
    case 'paused':
      return 'PAUSED';
    case 'pending':
      return 'PENDING';
    default:
      return 'UNKNOWN';
  }
}

/// Format an ISO 8601 timestamp as `HH:MM:SS` (local time).
/// Returns the input unchanged if parsing fails.
String formatTime(String iso) {
  try {
    final dt = DateTime.parse(iso).toLocal();
    return '${dt.hour.toString().padLeft(2, '0')}:'
        '${dt.minute.toString().padLeft(2, '0')}:'
        '${dt.second.toString().padLeft(2, '0')}';
  } catch (_) {
    return iso;
  }
}

/// Format an ISO 8601 timestamp as a full date-time string.
String formatDateTime(String iso) {
  try {
    final dt = DateTime.parse(iso).toLocal();
    return '${dt.year}-${dt.month.toString().padLeft(2, '0')}-'
        '${dt.day.toString().padLeft(2, '0')} '
        '${dt.hour.toString().padLeft(2, '0')}:'
        '${dt.minute.toString().padLeft(2, '0')}:'
        '${dt.second.toString().padLeft(2, '0')}';
  } catch (_) {
    return iso;
  }
}

/// Format milliseconds as a human-readable duration (e.g. "1.5s", "2m 13s").
String formatDuration(int ms) {
  if (ms < 1000) return '${ms}ms';
  final seconds = ms / 1000;
  if (seconds < 60) return '${seconds.toStringAsFixed(1)}s';
  final mins = (seconds / 60).floor();
  final secs = (seconds % 60).round();
  return '${mins}m ${secs}s';
}
