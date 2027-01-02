import net from 'net';

const V1_PREFIX = Buffer.from('PROXY ');
const V2_SIG = Buffer.from([0x0D, 0x0A, 0x0D, 0x0A, 0x00, 0x0D, 0x0A, 0x51, 0x55, 0x49, 0x54, 0x0A]);
const V1_MAX = 107;

// return null (need more data) | { consumed: 0 } (no header) | { consumed, info }
export const parseProxyHeader = buf => {
  const n = Math.min(buf.length, V1_PREFIX.length);
  if (buf.subarray(0, n).equals(V1_PREFIX.subarray(0, n)) && n > 0) {
    if (buf.length < V1_PREFIX.length) return null;
    const end = buf.indexOf('\r\n');
    if (end < 0) return buf.length >= V1_MAX ? { consumed: 0 } : null;
    const [, proto, src, , sport] = buf.subarray(0, end).toString('latin1').split(' ');
    const info = proto === 'TCP4' || proto === 'TCP6'
      ? { address: src, port: Number.parseInt(sport, 10), family: proto === 'TCP4' ? 'IPv4' : 'IPv6' }
      : undefined;
    return { consumed: end + 2, info };
  }
  const m = Math.min(buf.length, V2_SIG.length);
  if (m > 0 && buf.subarray(0, m).equals(V2_SIG.subarray(0, m))) {
    if (buf.length < 16) return null;
    const len = buf.readUInt16BE(14);
    if (buf.length < 16 + len) return null;
    const consumed = 16 + len;
    const command = buf[12] & 0x0F;
    const fam = buf[13] >> 4;
    let info;
    if (command === 1 && fam === 1 && len >= 12) {
      info = { address: [...buf.subarray(16, 20)].join('.'), port: buf.readUInt16BE(24), family: 'IPv4' };
    } else if (command === 1 && fam === 2 && len >= 36) {
      const a = buf.subarray(16, 32);
      const groups = [];
      for (let i = 0; i < 16; i += 2) groups.push(a.readUInt16BE(i).toString(16));
      info = { address: groups.join(':'), port: buf.readUInt16BE(48), family: 'IPv6' };
    }
    return { consumed, info };
  }
  return { consumed: 0 };
};

const applyInfo = (socket, info) => {
  if (!info) return;
  const { address, port, family } = info;
  socket._peername = { address, port, family };
  Object.defineProperties(socket, {
    remoteAddress: { value: address, configurable: true },
    remotePort: { value: port, configurable: true },
    remoteFamily: { value: family, configurable: true },
  });
  // TLSSocket delegates peer lookup to the parent socket
  socket._getpeername = () => socket._peername;
};

// Strip the PROXY protocol header (v1/v2) from a raw connection, then hand it to the real server.
// Connections without a header pass through unchanged.
export const withProxyProtocol = (server, onError = () => {}) => {
  const front = net.createServer(socket => {
    socket.on('error', onError);
    let buf = Buffer.alloc(0);
    const timer = setTimeout(() => socket.destroy(), 10_000);
    const onData = chunk => {
      buf = Buffer.concat([buf, chunk]);
      const res = parseProxyHeader(buf);
      if (!res) return;
      clearTimeout(timer);
      socket.off('data', onData);
      socket.pause();
      applyInfo(socket, res.info);
      const rest = buf.subarray(res.consumed);
      if (rest.length) socket.unshift(rest);
      server.emit('connection', socket);
      process.nextTick(() => socket.resume());
    };
    socket.on('data', onData);
    socket.once('close', () => clearTimeout(timer));
  });
  return front;
};
