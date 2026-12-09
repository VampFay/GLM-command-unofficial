// Quick WS smoke test — verifies the realtime stream works end-to-end.
// Usage: node scripts/ws-smoke.mjs
import WebSocket from 'ws';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const URL = 'ws://localhost:3000/v1/sessions/demo-session/stream';
const BRIDGE_BIN =
  process.env.BRIDGE_BIN || path.resolve(process.cwd(), 'target/release/glm-bridge');

const ws = new WebSocket(URL);
const frames = [];

ws.on('open', () => console.log('[ws] connected'));
ws.on('message', (data) => {
  const f = JSON.parse(data.toString());
  frames.push(f);
  console.log('[ws] frame:', f.type);

  if (f.type === 'stream_open') {
    console.log('[ws] emitting event from bridge…');
    const r = spawnSync(
      BRIDGE_BIN,
      ['emit-test-event', '--api-url', 'http://localhost:3000', '--sequence', '1'],
      { stdio: 'inherit' },
    );
    if (r.status !== 0) {
      console.error('[ws] bridge exited with', r.status);
      process.exit(1);
    }
  }

  if (f.type === 'event') {
    console.log('[ws] event:', f.event.eventType, 'seq=', f.event.sequence);
    console.log('[ws] ✅ end-to-end verified (stream_open + event frame)');
    ws.close();
    process.exit(0);
  }
});

ws.on('error', (e) => {
  console.error('[ws] error:', e.message);
  process.exit(1);
});

setTimeout(() => {
  console.error('[ws] timeout');
  console.error(
    '[ws] frames received:',
    frames.map((f) => f.type),
  );
  process.exit(1);
}, 8000);
