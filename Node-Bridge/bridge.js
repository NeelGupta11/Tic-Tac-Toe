// bridge.js
const WebSocket = require('ws');
const net = require('net');

// WebSocket server port (browser connects here)
const WS_PORT = process.env.WS_PORT || 3000;

// C++ TCP server host & port (same container)
const TCP_HOST = '127.0.0.1';
const TCP_PORT = parseInt(process.env.PORT || '10000', 10); // Render injects PORT

// Start WebSocket server
const wss = new WebSocket.Server({ port: WS_PORT }, () => {
  console.log(`WebSocket server listening on ws://localhost:${WS_PORT}`);
});

wss.on('connection', (ws) => {
  console.log('New WS client connected. Creating TCP connection to C++ server...');

  // Connect to deployed C++ server
  const tcp = net.connect({ host: TCP_HOST, port: TCP_PORT }, () => {
    console.log(`TCP connected to C++ server at ${TCP_HOST}:${TCP_PORT}`);
  });

  // Forward TCP -> WebSocket
  tcp.on('data', (data) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(data); // forward binary data
    }
  });

  tcp.on('end', () => {
    console.log('TCP connection closed by C++ server');
    if (ws.readyState === WebSocket.OPEN) ws.close();
  });

  tcp.on('error', (err) => {
    console.error('TCP error:', err.message);
    if (ws.readyState === WebSocket.OPEN) ws.close();
  });

  // Forward WebSocket -> TCP
  ws.on('message', (message) => {
    try {
      if (typeof message === 'string') {
        const obj = JSON.parse(message);
        let buf;

        if (obj.mode !== undefined) {
          buf = Buffer.alloc(4);
          buf.writeInt32LE(obj.mode, 0);
        } else if (obj.roomID !== undefined) {
          buf = Buffer.alloc(4);
          buf.writeInt32LE(obj.roomID, 0);
        } else if (typeof obj.move === 'number') {
          buf = Buffer.alloc(4);
          buf.writeInt32LE(obj.move, 0);
        }

        if (buf) tcp.write(buf);

      } else if (Buffer.isBuffer(message)) {
        tcp.write(message); // forward raw binary
      }
    } catch (e) {
      console.warn('Invalid message from WS client:', message);
    }
  });

  ws.on('close', () => {
    console.log('WS client disconnected. Closing TCP socket.');
    tcp.end();
  });

  ws.on('error', (err) => {
    console.error('WS error:', err.message);
    tcp.end();
  });
});
