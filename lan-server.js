'use strict';

const http = require('node:http');
const crypto = require('node:crypto');

const PORT = Number(process.env.PORT) || 8080;
const rooms = new Map();
const clients = new Set();
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function frame(text, opcode = 1) {
  const data = Buffer.from(text);
  let head;
  if (data.length < 126) {
    head = Buffer.from([0x80 | opcode, data.length]);
  } else if (data.length < 65536) {
    head = Buffer.alloc(4); head[0] = 0x80 | opcode; head[1] = 126; head.writeUInt16BE(data.length, 2);
  } else {
    head = Buffer.alloc(10); head[0] = 0x80 | opcode; head[1] = 127; head.writeBigUInt64BE(BigInt(data.length), 2);
  }
  return Buffer.concat([head, data]);
}

function send(client, message) {
  if (!client.socket.destroyed) client.socket.write(frame(JSON.stringify(message)));
}

function leave(client) {
  if (!client.room) return;
  const room = rooms.get(client.room);
  room?.delete(client);
  for (const peer of room || []) send(peer, { type: 'leave', id: client.id });
  if (room?.size === 0) rooms.delete(client.room);
  client.room = '';
}

function broadcast(client, message) {
  const room = rooms.get(client.room);
  if (!room) return;
  for (const peer of room) if (peer !== client) send(peer, message);
}

function handleMessage(client, data) {
  let message;
  try { message = JSON.parse(data.toString('utf8')); } catch { return; }
  if (!message || typeof message !== 'object') return;
  if (message.type === 'join') {
    leave(client);
    const roomName = String(message.room || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'HUNTERS';
    client.room = roomName;
    client.id = String(message.id || crypto.randomBytes(5).toString('hex')).slice(0, 24);
    client.name = String(message.name || 'Охотник').slice(0, 24);
    if (!rooms.has(roomName)) rooms.set(roomName, new Set());
    rooms.get(roomName).add(client);
    send(client, { type: 'joined', id: client.id, room: roomName, players: rooms.get(roomName).size });
    return;
  }
  if (!client.room || message.room !== client.room) return;
  if (message.type === 'state') {
    broadcast(client, {
      type: 'state',
      id: client.id,
      name: client.name,
      x: clamp(message.x, -100, 100),
      z: clamp(message.z, -125, 100),
      yaw: clamp(message.yaw, -Math.PI * 4, Math.PI * 4),
      hp: clamp(message.hp, 0, 10000)
    });
  } else if (message.type === 'action' && ['attack', 'heavy', 'shoot'].includes(message.action)) {
    broadcast(client, {
      type: 'action',
      id: client.id,
      action: message.action,
      x: clamp(message.x, -100, 100),
      z: clamp(message.z, -125, 100),
      yaw: clamp(message.yaw, -Math.PI * 4, Math.PI * 4),
      ...(message.action === 'shoot' ? { gun: ['pistol', 'rifle', 'shotgun'].includes(message.gun) ? message.gun : 'rifle' } : {})
    });
  }
}

function clamp(value, min, max) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : 0;
}

const server = http.createServer((req, res) => {
  if (req.url === '/health') {
    const players = [...rooms.values()].reduce((sum, room) => sum + room.size, 0);
    res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
    res.end(JSON.stringify({ status: 'ok', rooms: rooms.size, players }));
  } else {
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Shadow Monarch LAN PvP relay is running.\n');
  }
});

server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (req.headers.upgrade?.toLowerCase() !== 'websocket' || typeof key !== 'string') {
    socket.destroy(); return;
  }
  const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
  socket.write([
    'HTTP/1.1 101 Switching Protocols',
    'Upgrade: websocket',
    'Connection: Upgrade',
    `Sec-WebSocket-Accept: ${accept}`,
    '\r\n'
  ].join('\r\n'));
  const client = { socket, buffer: Buffer.alloc(0), room: '', id: '', name: '' };
  clients.add(client);
  socket.on('data', chunk => {
    client.buffer = Buffer.concat([client.buffer, chunk]);
    while (client.buffer.length >= 2) {
      const first = client.buffer[0], second = client.buffer[1];
      const opcode = first & 0x0f, masked = (second & 0x80) !== 0;
      let length = second & 0x7f, offset = 2;
      if (length === 126) { if (client.buffer.length < 4) return; length = client.buffer.readUInt16BE(2); offset = 4; }
      else if (length === 127) { if (client.buffer.length < 10) return; const big = client.buffer.readBigUInt64BE(2); if (big > 65536n) { socket.destroy(); return; } length = Number(big); offset = 10; }
      if (!masked || length > 65536) { socket.destroy(); return; }
      if (client.buffer.length < offset + 4 + length) return;
      const mask = client.buffer.subarray(offset, offset + 4); offset += 4;
      const payload = Buffer.from(client.buffer.subarray(offset, offset + length));
      client.buffer = client.buffer.subarray(offset + length);
      for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
      if (opcode === 8) { socket.end(frame('', 8)); return; }
      if (opcode === 9) { socket.write(frame(payload, 10)); continue; }
      if (opcode === 1) handleMessage(client, payload);
    }
  });
  socket.on('close', () => { clients.delete(client); leave(client); });
  socket.on('error', () => { clients.delete(client); leave(client); });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Shadow Monarch LAN PvP: ws://0.0.0.0:${PORT}`);
  console.log(`Health check: http://127.0.0.1:${PORT}/health`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    for (const client of clients) { leave(client); client.socket.destroy(); }
    server.close(() => process.exit(0));
  });
}
