import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/network/api_client.dart';
import '../../core/theme/status_colors.dart';
import '../sessions/session_detail_screen.dart';

/// Command screen — the operational overview.
///
/// Lists all known sessions from the API, sorted by updatedAt descending.
/// Tapping a card opens [SessionDetailScreen].
class CommandScreen extends ConsumerStatefulWidget {
  const CommandScreen({super.key});

  @override
  ConsumerState<CommandScreen> createState() => _CommandScreenState();
}

class _CommandScreenState extends ConsumerState<CommandScreen> {
  final ApiClient _api = ApiClient();
  List<SessionSummary>? _sessions;
  String? _error;
  bool _loading = true;
  Timer? _refreshTimer;

  @override
  void initState() {
    super.initState();
    _refresh();
    _refreshTimer =
        Timer.periodic(const Duration(seconds: 3), (_) => _refresh());
  }

  @override
  void dispose() {
    _refreshTimer?.cancel();
    super.dispose();
  }

  Future<void> _refresh() async {
    try {
      final sessions = await _api.listSessions();
      if (!mounted) return;
      setState(() {
        _sessions = sessions;
        _loading = false;
        _error = null;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = e.message;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = e.toString();
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('GLM COMMAND'),
        centerTitle: false,
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh),
            onPressed: () {
              setState(() => _loading = true);
              _refresh();
            },
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _refresh,
        child: _buildBody(),
      ),
    );
  }

  Widget _buildBody() {
    if (_loading && _sessions == null) {
      return const Center(child: CircularProgressIndicator());
    }
    if (_error != null && _sessions == null) {
      return _ErrorState(error: _error!, onRetry: _refresh);
    }
    final sessions = _sessions ?? [];
    if (sessions.isEmpty) {
      return _EmptyState(onRetry: _refresh);
    }
    return ListView.builder(
      padding: const EdgeInsets.all(12),
      itemCount: sessions.length,
      itemBuilder: (context, i) => _SessionCard(
        summary: sessions[i],
        onTap: () => _openSession(sessions[i].sessionId),
      ),
    );
  }

  void _openSession(String sessionId) {
    Navigator.of(context).push<void>(
      MaterialPageRoute<void>(
        builder: (_) => SessionDetailScreen(sessionId: sessionId),
      ),
    );
  }
}

// ─── Session Card ────────────────────────────────────────────

class _SessionCard extends StatelessWidget {
  const _SessionCard({required this.summary, required this.onTap});
  final SessionSummary summary;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final color = statusColor(summary.status);
    final isFailed = summary.status == 'failed';
    final isCompleted = summary.status == 'completed';
    final isRunning = summary.status == 'running';

    return Card(
      margin: const EdgeInsets.only(bottom: 10),
      color: isFailed
          ? Colors.red.withValues(alpha: 0.04)
          : isCompleted
              ? Colors.green.withValues(alpha: 0.03)
              : null,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(12),
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Top row: status dot + session ID + status chip
              Row(
                children: [
                  _StatusDot(color: color, pulsing: isRunning),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      summary.sessionId,
                      style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                  _StatusChip(color: color, label: statusLabel(summary.status)),
                ],
              ),
              const SizedBox(height: 8),
              // Subtitle: bridge + last update
              Row(
                children: [
                  Icon(
                    Icons.router,
                    size: 13,
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                  ),
                  const SizedBox(width: 4),
                  Text(
                    summary.bridgeId,
                    style: TextStyle(
                      fontSize: 12,
                      color: Theme.of(context).colorScheme.onSurfaceVariant,
                      fontFamily: 'monospace',
                    ),
                  ),
                  const Spacer(),
                  if (summary.updatedAt != null)
                    Text(
                      formatTime(summary.updatedAt!),
                      style: TextStyle(
                        fontSize: 12,
                        color: Theme.of(context).colorScheme.onSurfaceVariant,
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 8),
              // Body: current action or command
              if (summary.failureReason != null)
                _InfoLine(
                  icon: Icons.error_outline,
                  color: Colors.red.shade300,
                  text: summary.failureReason!,
                )
              else if (summary.currentAction != null)
                _InfoLine(
                  icon: Icons.play_circle_outline,
                  color: Colors.amber.shade300,
                  text: summary.currentAction!,
                )
              else if (summary.command != null)
                _InfoLine(
                  icon: Icons.terminal,
                  color: Colors.orange.shade300,
                  text: summary.command!,
                  monospace: true,
                )
              else
                const _InfoLine(
                  icon: Icons.hourglass_empty,
                  color: Colors.grey,
                  text: 'No action yet',
                  italic: true,
                ),
              const SizedBox(height: 10),
              // Chips: event count, command, exit code
              Wrap(
                spacing: 6,
                runSpacing: 4,
                children: [
                  _MiniChip(
                    label: '${summary.eventCount} events',
                    icon: Icons.history,
                  ),
                  if (summary.latestEventType != null)
                    _MiniChip(
                      label: summary.latestEventType!,
                      color: eventTypeColor(summary.latestEventType!),
                    ),
                  if (summary.exitCode != null)
                    _MiniChip(
                      label: 'exit ${summary.exitCode}',
                      color: summary.exitCode == 0 ? Colors.green : Colors.red,
                      monospace: true,
                    ),
                  if (summary.model != null && summary.model!.isNotEmpty)
                    _MiniChip(
                      label: summary.model!,
                      icon: Icons.memory,
                    ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _StatusDot extends StatelessWidget {
  const _StatusDot({required this.color, required this.pulsing});
  final Color color;
  final bool pulsing;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 12,
      height: 12,
      decoration: BoxDecoration(
        color: color,
        shape: BoxShape.circle,
        boxShadow: pulsing
            ? [
                BoxShadow(
                  color: color.withValues(alpha: 0.5),
                  blurRadius: 10,
                  spreadRadius: 2,
                ),
              ]
            : null,
      ),
    );
  }
}

class _StatusChip extends StatelessWidget {
  const _StatusChip({required this.color, required this.label});
  final Color color;
  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.18),
        borderRadius: BorderRadius.circular(6),
        border: Border.all(color: color.withValues(alpha: 0.4)),
      ),
      child: Text(
        label,
        style: TextStyle(
          color: color,
          fontSize: 10,
          fontWeight: FontWeight.w700,
          letterSpacing: 0.5,
        ),
      ),
    );
  }
}

class _InfoLine extends StatelessWidget {
  const _InfoLine({
    required this.icon,
    required this.color,
    required this.text,
    this.monospace = false,
    this.italic = false,
  });
  final IconData icon;
  final Color color;
  final String text;
  final bool monospace;
  final bool italic;

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(icon, size: 14, color: color),
        const SizedBox(width: 6),
        Expanded(
          child: Text(
            text,
            style: TextStyle(
              fontSize: 13,
              fontFamily: monospace ? 'monospace' : null,
              fontStyle: italic ? FontStyle.italic : null,
            ),
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
          ),
        ),
      ],
    );
  }
}

class _MiniChip extends StatelessWidget {
  const _MiniChip({
    required this.label,
    this.color,
    this.icon,
    this.monospace = false,
  });
  final String label;
  final Color? color;
  final IconData? icon;
  final bool monospace;

  @override
  Widget build(BuildContext context) {
    final c = color ?? Theme.of(context).colorScheme.onSurfaceVariant;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
      decoration: BoxDecoration(
        color: c.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(5),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[
            Icon(icon, size: 11, color: c),
            const SizedBox(width: 3),
          ],
          Text(
            label,
            style: TextStyle(
              color: c,
              fontSize: 11,
              fontWeight: FontWeight.w600,
              fontFamily: monospace ? 'monospace' : null,
            ),
          ),
        ],
      ),
    );
  }
}

// ─── Empty / Error states ────────────────────────────────────

class _EmptyState extends StatelessWidget {
  const _EmptyState({required this.onRetry});
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return ListView(
      children: [
        const SizedBox(height: 120),
        Center(
          child: Column(
            children: [
              Icon(
                Icons.sensors_off,
                size: 48,
                color: Theme.of(context)
                    .colorScheme
                    .onSurfaceVariant
                    .withValues(alpha: 0.4),
              ),
              const SizedBox(height: 16),
              const Text(
                'No sessions yet',
                style: TextStyle(fontWeight: FontWeight.w500),
              ),
              const SizedBox(height: 8),
              Text(
                'Run a command with the Bridge:\n'
                'glm-bridge run --session-id <id> -- <cmd>',
                style: Theme.of(context).textTheme.bodySmall,
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 16),
              OutlinedButton.icon(
                onPressed: onRetry,
                icon: const Icon(Icons.refresh, size: 18),
                label: const Text('Refresh'),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _ErrorState extends StatelessWidget {
  const _ErrorState({required this.error, required this.onRetry});
  final String error;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return ListView(
      children: [
        const SizedBox(height: 120),
        Center(
          child: Column(
            children: [
              Icon(
                Icons.cloud_off,
                size: 48,
                color:
                    Theme.of(context).colorScheme.error.withValues(alpha: 0.6),
              ),
              const SizedBox(height: 16),
              const Text(
                'Connection error',
                style: TextStyle(fontWeight: FontWeight.w500),
              ),
              const SizedBox(height: 8),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 32),
                child: Text(
                  error,
                  style: Theme.of(context).textTheme.bodySmall,
                  textAlign: TextAlign.center,
                ),
              ),
              const SizedBox(height: 16),
              OutlinedButton.icon(
                onPressed: onRetry,
                icon: const Icon(Icons.refresh, size: 18),
                label: const Text('Retry'),
              ),
            ],
          ),
        ),
      ],
    );
  }
}
