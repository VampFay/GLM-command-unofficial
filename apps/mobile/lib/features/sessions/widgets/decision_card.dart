/// Decision card — actionable UI for `decision_required` events.
///
/// Phase 7: the user can:
///   - tap an option to select it
///   - tap "Reject" to reject the decision
///   - write free-text and submit
///
/// After submission, the card shows the recorded response and disables
/// further input (one-response-per-decision).
///
/// Safety: the card only sends typed responses (option_selected | rejected |
/// free_text). No raw shell commands are ever sent.

import 'package:flutter/material.dart';

import '../../../core/network/api_client.dart';
import '../../../core/theme/status_colors.dart';
import '../../../protocol/agent_event.dart';

class DecisionCard extends StatefulWidget {
  const DecisionCard({
    super.key,
    required this.sessionId,
    required this.events,
    required this.apiClient,
    this.initialResponses = const [],
  });

  final String sessionId;
  final List<DecisionRequiredEvent> events;
  final ApiClient apiClient;
  final List<DecisionResponse> initialResponses;

  @override
  State<DecisionCard> createState() => _DecisionCardState();
}

class _DecisionCardState extends State<DecisionCard> {
  late final Map<String, DecisionResponse?> _responsesByDecisionId;
  final Map<String, bool> _submitting = {};
  final Map<String, String?> _errors = {};
  final Map<String, String> _freeText = {};
  final Map<String, String?> _selectedOption = {};

  @override
  void initState() {
    super.initState();
    _responsesByDecisionId = {
      for (final e in widget.events) e.decisionId: null,
    };
    for (final r in widget.initialResponses) {
      _responsesByDecisionId[r.decisionId] = r;
    }
  }

  @override
  Widget build(BuildContext context) {
    if (widget.events.isEmpty) return const SizedBox.shrink();
    return Column(
      children: widget.events.map((e) => _buildDecisionItem(e)).toList(),
    );
  }

  Widget _buildDecisionItem(DecisionRequiredEvent event) {
    final response = _responsesByDecisionId[event.decisionId];
    final isSubmitted = response != null;
    final isSubmitting = _isSubmitting(event.decisionId);
    final error = _errors[event.decisionId];

    return Card(
      margin: const EdgeInsets.fromLTRB(12, 8, 12, 0),
      color: isSubmitted
          ? Colors.green.withValues(alpha: 0.06)
          : Colors.deepOrange.withValues(alpha: 0.06),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _buildHeader(event, isSubmitted),
            const SizedBox(height: 10),
            Text(
              event.title,
              style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
            ),
            const SizedBox(height: 12),
            if (isSubmitted)
              _buildRecordedResponse(response)
            else ...[
              ...event.options.map((opt) => _buildOptionRow(event, opt)),
              const SizedBox(height: 8),
              _buildFreeTextField(event),
              const SizedBox(height: 8),
              _buildActionButtons(event),
            ],
            if (error != null) ...[
              const SizedBox(height: 8),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(8),
                decoration: BoxDecoration(
                  color: Colors.red.withValues(alpha: 0.1),
                  borderRadius: BorderRadius.circular(6),
                ),
                child: Text(
                  error,
                  style: TextStyle(color: Colors.red.shade300, fontSize: 12),
                ),
              ),
            ],
            if (isSubmitting) ...[
              const SizedBox(height: 8),
              const Center(child: SizedBox(
                width: 16,
                height: 16,
                child: CircularProgressIndicator(strokeWidth: 2),
              )),
            ],
          ],
        ),
      ),
    );
  }

  Widget _buildHeader(DecisionRequiredEvent event, bool isSubmitted) {
    final priorityColor = _priorityColor(event.priority);
    return Row(
      children: [
        Icon(
          isSubmitted ? Icons.check_circle : Icons.help_outline,
          size: 18,
          color: isSubmitted ? Colors.green : priorityColor,
        ),
        const SizedBox(width: 6),
        Text(
          isSubmitted ? 'DECISION RESOLVED' : 'DECISION REQUIRED',
          style: TextStyle(
            fontSize: 11,
            fontWeight: FontWeight.w700,
            letterSpacing: 0.8,
            color: isSubmitted ? Colors.green : priorityColor,
          ),
        ),
        const Spacer(),
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
          decoration: BoxDecoration(
            color: priorityColor.withValues(alpha: 0.2),
            borderRadius: BorderRadius.circular(4),
          ),
          child: Text(
            event.priority.toUpperCase(),
            style: TextStyle(
              fontSize: 10,
              fontWeight: FontWeight.w700,
              color: priorityColor,
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildOptionRow(DecisionRequiredEvent event, DecisionOption opt) {
    final selected = _selectedOption[event.decisionId] == opt.id;
    return Padding(
      padding: const EdgeInsets.only(bottom: 4),
      child: InkWell(
        onTap: () => setState(() {
          _selectedOption[event.decisionId] = opt.id;
          _errors[event.decisionId] = null;
        }),
        borderRadius: BorderRadius.circular(6),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
          decoration: BoxDecoration(
            color: selected
                ? Colors.green.withValues(alpha: 0.1)
                : Colors.transparent,
            borderRadius: BorderRadius.circular(6),
            border: Border.all(
              color: selected ? Colors.green : Colors.white.withValues(alpha: 0.1),
            ),
          ),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 18,
                height: 18,
                margin: const EdgeInsets.only(top: 2),
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  border: Border.all(
                    color: selected ? Colors.green : (opt.recommended ? Colors.green : Colors.grey),
                    width: 1.5,
                  ),
                ),
                child: selected
                    ? const Icon(Icons.check, size: 12, color: Colors.green)
                    : (opt.recommended
                        ? const Icon(Icons.star, size: 10, color: Colors.green)
                        : null),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      opt.label,
                      style: TextStyle(
                        fontSize: 13,
                        fontWeight: opt.recommended ? FontWeight.w600 : null,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildFreeTextField(DecisionRequiredEvent event) {
    return TextField(
      onChanged: (value) {
        _freeText[event.decisionId] = value;
        _errors[event.decisionId] = null;
      },
      maxLines: 2,
      maxLength: 4000,
      style: const TextStyle(fontSize: 13),
      decoration: InputDecoration(
        hintText: 'Or write a free-text response…',
        hintStyle: TextStyle(
          fontSize: 12,
          color: Theme.of(context).colorScheme.onSurfaceVariant,
        ),
        counterStyle: TextStyle(
          fontSize: 10,
          color: Theme.of(context).colorScheme.onSurfaceVariant,
        ),
        contentPadding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(6),
          borderSide: BorderSide(color: Colors.white.withValues(alpha: 0.1)),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(6),
          borderSide: BorderSide(color: Colors.white.withValues(alpha: 0.1)),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(6),
          borderSide: const BorderSide(color: Colors.deepOrange),
        ),
      ),
    );
  }

  Widget _buildActionButtons(DecisionRequiredEvent event) {
    final hasSelection = _selectedOption[event.decisionId] != null;
    final hasText = (_freeText[event.decisionId] ?? '').isNotEmpty;
    return Row(
      children: [
        ElevatedButton(
          onPressed: hasSelection
              ? () => _submitOption(event)
              : null,
          style: ElevatedButton.styleFrom(
            backgroundColor: Colors.green,
            foregroundColor: Colors.white,
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
          ),
          child: const Text('Submit Option', style: TextStyle(fontSize: 13)),
        ),
        const SizedBox(width: 8),
        ElevatedButton(
          onPressed: hasText ? () => _submitFreeText(event) : null,
          style: ElevatedButton.styleFrom(
            backgroundColor: Colors.blue,
            foregroundColor: Colors.white,
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
          ),
          child: const Text('Send Text', style: TextStyle(fontSize: 13)),
        ),
        const Spacer(),
        TextButton(
          onPressed: () => _submitReject(event),
          style: TextButton.styleFrom(
            foregroundColor: Colors.red.shade300,
          ),
          child: const Text('Reject', style: TextStyle(fontSize: 13)),
        ),
      ],
    );
  }

  Widget _buildRecordedResponse(DecisionResponse response) {
    final isReject = response.responseType == 'rejected';
    final isOption = response.responseType == 'option_selected';
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: Colors.green.withValues(alpha: 0.08),
        borderRadius: BorderRadius.circular(6),
        border: Border.all(color: Colors.green.withValues(alpha: 0.3)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(Icons.check_circle, size: 14, color: Colors.green.shade300),
              const SizedBox(width: 6),
              Text(
                'RESPONSE RECORDED',
                style: TextStyle(
                  fontSize: 10,
                  fontWeight: FontWeight.w700,
                  color: Colors.green.shade300,
                  letterSpacing: 0.8,
                ),
              ),
            ],
          ),
          const SizedBox(height: 6),
          Text(
            _responseSummary(response),
            style: const TextStyle(fontSize: 13),
          ),
          const SizedBox(height: 4),
          Text(
            'at ${formatTime(response.createdAt)}',
            style: TextStyle(
              fontSize: 11,
              color: Theme.of(context).colorScheme.onSurfaceVariant,
            ),
          ),
          if (isReject || (isOption && response.freeText != null)) ...[
            const SizedBox(height: 4),
            Text(
              'Type: ${response.responseType}',
              style: TextStyle(
                fontSize: 11,
                color: Theme.of(context).colorScheme.onSurfaceVariant,
              ),
            ),
          ],
        ],
      ),
    );
  }

  String _responseSummary(DecisionResponse r) {
    switch (r.responseType) {
      case 'option_selected':
        return 'Selected option: ${r.selectedOptionId ?? "?"}';
      case 'rejected':
        return r.freeText != null ? 'Rejected: ${r.freeText}' : 'Rejected';
      case 'free_text':
        return r.freeText ?? '';
      default:
        return r.responseType;
    }
  }

  // ─── Submission handlers ─────────────────────────────────────

  /// Update the card state when the list of decision events changes
  /// (e.g. new decision_required event arrives via WebSocket).
  void _refreshResponses(List<DecisionRequiredEvent> events) {
    for (final e in events) {
      _responsesByDecisionId.putIfAbsent(e.decisionId, () => null);
    }
  }

  bool _isSubmitting(String decisionId) => _submitting[decisionId] ?? false;

  Future<void> _submitOption(DecisionRequiredEvent event) async {
    final optionId = _selectedOption[event.decisionId];
    if (optionId == null) return;
    await _doSubmit(
      event,
      responseType: 'option_selected',
      selectedOptionId: optionId,
    );
  }

  Future<void> _submitFreeText(DecisionRequiredEvent event) async {
    final text = _freeText[event.decisionId];
    if (text == null || text.isEmpty) return;
    await _doSubmit(
      event,
      responseType: 'free_text',
      freeText: text,
    );
  }

  Future<void> _submitReject(DecisionRequiredEvent event) async {
    final text = _freeText[event.decisionId];
    await _doSubmit(
      event,
      responseType: 'rejected',
      freeText: text,
    );
  }

  Future<void> _doSubmit(
    DecisionRequiredEvent event, {
    required String responseType,
    String? selectedOptionId,
    String? freeText,
  }) async {
    setState(() {
      _submitting[event.decisionId] = true;
      _errors[event.decisionId] = null;
    });
    try {
      final response = await widget.apiClient.submitDecisionResponse(
        sessionId: widget.sessionId,
        decisionId: event.decisionId,
        responseType: responseType,
        selectedOptionId: selectedOptionId,
        freeText: freeText,
      );
      if (!mounted) return;
      setState(() {
        _responsesByDecisionId[event.decisionId] = response;
        _submitting[event.decisionId] = false;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _errors[event.decisionId] = e.message;
        _submitting[event.decisionId] = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _errors[event.decisionId] = e.toString();
        _submitting[event.decisionId] = false;
      });
    }
  }

  Color _priorityColor(String priority) {
    switch (priority) {
      case 'critical':
        return Colors.red;
      case 'high':
        return Colors.deepOrange;
      case 'medium':
        return Colors.amber;
      default:
        return Colors.blueGrey;
    }
  }
}
