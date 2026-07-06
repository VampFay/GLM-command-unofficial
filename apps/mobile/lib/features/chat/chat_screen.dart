import 'package:flutter/material.dart';
import 'dart:async';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'dart:convert';

import '../../core/config.dart';
import '../../core/network/api_client.dart';
import '../sessions/session_detail_screen.dart';

/// GLM Chat screen — entry point for starting a Z.ai-backed GLM session.
///
/// The user enters a prompt, the API calls Z.ai GLM-5.2, and the app
/// navigates to the session's Agent Live View to display the response.
///
/// This is NOT a full chat clone — it's a simple "new GLM session" launcher.
class ChatScreen extends ConsumerStatefulWidget {
  const ChatScreen({super.key});

  @override
  ConsumerState<ChatScreen> createState() => _ChatScreenState();
}

class _ChatScreenState extends ConsumerState<ChatScreen> {
  final ApiClient _api = ApiClient();
  final TextEditingController _promptController = TextEditingController();
  bool _sending = false;
  String? _error;

  @override
  void dispose() {
    _promptController.dispose();
    super.dispose();
  }

  Future<void> _sendPrompt() async {
    final prompt = _promptController.text.trim();
    if (prompt.isEmpty) return;

    setState(() {
      _sending = true;
      _error = null;
    });

    try {
      // Call the Z.ai provider chat endpoint.
      final dio = _api.dio;
      final res = await dio.post<String>(
        '/v1/providers/zai/chat',
        data: jsonEncode({
          'messages': [
            {'role': 'user', 'content': prompt},
          ],
          'stream': false,
        }),
      );
      final body = jsonDecode(res.data!) as Map<String, dynamic>;
      final sessionId = body['sessionId'] as String;

      if (!mounted) return;
      // Navigate to the session detail screen.
      unawaited(
        Navigator.of(context).push<void>(
          MaterialPageRoute<void>(
            builder: (_) => SessionDetailScreen(sessionId: sessionId),
          ),
        ),
      );
      // Clear the prompt for the next session.
      _promptController.clear();
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.toString();
      });
    } finally {
      if (mounted) {
        setState(() => _sending = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('GLM Chat'),
        centerTitle: false,
      ),
      body: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Row(
                  children: [
                    Icon(
                      Icons.smart_toy,
                      color: Colors.blue.shade300,
                      size: 32,
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'GLM-5.2 via Z.ai',
                            style: Theme.of(context).textTheme.titleMedium,
                          ),
                          const SizedBox(height: 4),
                          Text(
                            'Start a new GLM-backed agent session. Your prompt is sent to Z.ai and the response appears in the Agent Live View.',
                            style: Theme.of(context).textTheme.bodySmall,
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 24),
            TextField(
              controller: _promptController,
              maxLines: 4,
              decoration: InputDecoration(
                labelText: 'Prompt',
                hintText: 'Ask GLM-5.2 anything…',
                border: const OutlineInputBorder(),
                enabled: !_sending,
              ),
              onSubmitted: (_) => _sendPrompt(),
            ),
            const SizedBox(height: 8),
            if (_error != null)
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: Text(
                  _error!,
                  style: TextStyle(color: Colors.red.shade300, fontSize: 12),
                ),
              ),
            Row(
              children: [
                ElevatedButton.icon(
                  onPressed: _sending ? null : _sendPrompt,
                  icon: _sending
                      ? const SizedBox(
                          width: 16,
                          height: 16,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Icon(Icons.send),
                  label: Text(_sending ? 'Sending…' : 'Start GLM Session'),
                ),
                const Spacer(),
                Text(
                  'API: ${AppConfig.apiBaseUrl}',
                  style: Theme.of(context).textTheme.bodySmall,
                ),
              ],
            ),
            const Spacer(),
            // Privacy note
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: Colors.amber.withValues(alpha: 0.1),
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: Colors.amber.withValues(alpha: 0.3)),
              ),
              child: Row(
                children: [
                  Icon(
                    Icons.warning_amber,
                    size: 16,
                    color: Colors.amber.shade300,
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      'Do not paste API keys, passwords, or secrets into prompts. '
                      'Prompts and responses are stored in the event log.',
                      style: TextStyle(
                        fontSize: 11,
                        color: Colors.amber.shade100,
                      ),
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
}
