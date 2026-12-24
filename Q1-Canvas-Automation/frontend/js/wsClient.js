/**
 * Resilient WebSocket client wrapper with ping/pong clock synchronization
 * and safe JSON parsing that forwards malformed raw payloads to the state manager.
 */

export class WsClient {
  constructor({ url, onOpen, onClose, onMessage, onParseError }) {
    this.url = url;
    this.onOpen = onOpen ?? (() => {});
    this.onClose = onClose ?? (() => {});
    this.onMessage = onMessage ?? (() => {});
    this.onParseError = onParseError ?? (() => {});
    this.socket = null;
    this.pingTimer = null;
    this.reconnectTimer = null;
    this.closedByUser = false;
  }

  connect() {
    this.closedByUser = false;
    if (this.socket) {
      this.socket.close();
    }

    const ws = new WebSocket(this.url);
    this.socket = ws;

    ws.addEventListener('open', () => {
      this.onOpen();
      this.sendPing();
      this.startPingLoop();
    });

    ws.addEventListener('message', (event) => {
      let parsed;
      try {
        parsed = JSON.parse(event.data);
      } catch (err) {
        this.onParseError(err, event.data);
        return;
      }
      this.onMessage(parsed);
    });

    ws.addEventListener('close', () => {
      this.stopPingLoop();
      this.onClose();
      if (!this.closedByUser) {
        this.reconnectTimer = setTimeout(() => this.connect(), 1000);
      }
    });

    ws.addEventListener('error', () => {
      // Errors are followed by close events; keep console clean without crashing.
    });
  }

  startPingLoop() {
    this.stopPingLoop();
    this.pingTimer = setInterval(() => this.sendPing(), 2500);
  }

  stopPingLoop() {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  sendPing() {
    this.send({ type: 'ping', clientSentAt: Date.now() });
  }

  send(payload) {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }

  disconnect() {
    this.closedByUser = true;
    this.stopPingLoop();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.socket) {
      this.socket.close();
      this.socket = null;
    }
  }
}
