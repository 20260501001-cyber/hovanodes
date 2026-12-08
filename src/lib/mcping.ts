import net from "node:net";

// Minecraft Server List Ping (1.7+): çevrimiçi oyuncu sayısı ve MOTD.

function varint(n: number): Buffer {
  const out: number[] = [];
  do {
    let b = n & 0x7f;
    n >>>= 7;
    if (n !== 0) b |= 0x80;
    out.push(b);
  } while (n !== 0);
  return Buffer.from(out);
}

function readVarint(buf: Buffer, offset: number): [number, number] {
  let num = 0;
  let shift = 0;
  let i = offset;
  while (true) {
    if (i >= buf.length) throw new RangeError("eksik");
    const b = buf[i++];
    num |= (b & 0x7f) << shift;
    if (!(b & 0x80)) break;
    shift += 7;
    if (shift > 35) throw new Error("varint çok uzun");
  }
  return [num, i];
}

export type PingResult = { online: number; max: number; version: string; motd: string };

export function mcPing(host: string, port: number, timeoutMs = 4000): Promise<PingResult> {
  return new Promise((resolve, reject) => {
    const sock = net.connect({ host, port });
    let data = Buffer.alloc(0);
    const done = (err: Error | null, res?: PingResult) => {
      sock.destroy();
      if (err) reject(err);
      else resolve(res!);
    };
    sock.setTimeout(timeoutMs, () => done(new Error("zaman aşımı")));
    sock.on("error", (e) => done(e));
    sock.on("connect", () => {
      const hostBuf = Buffer.from(host, "utf8");
      const portBuf = Buffer.alloc(2);
      portBuf.writeUInt16BE(port);
      const handshake = Buffer.concat([varint(0x00), varint(767), varint(hostBuf.length), hostBuf, portBuf, varint(1)]);
      sock.write(Buffer.concat([varint(handshake.length), handshake]));
      sock.write(Buffer.from([0x01, 0x00]));
    });
    sock.on("data", (chunk) => {
      data = Buffer.concat([data, chunk]);
      try {
        const [len, o1] = readVarint(data, 0);
        if (data.length < o1 + len) return;
        const [, o2] = readVarint(data, o1); // paket id
        const [strLen, o3] = readVarint(data, o2);
        const json = JSON.parse(data.subarray(o3, o3 + strLen).toString("utf8")) as {
          players?: { online: number; max: number };
          version?: { name: string };
          description?: unknown;
        };
        const d = json.description;
        const motd = typeof d === "string" ? d : (d as { text?: string })?.text ?? "";
        done(null, { online: json.players?.online ?? 0, max: json.players?.max ?? 0, version: json.version?.name ?? "", motd });
      } catch (e) {
        if (e instanceof RangeError) return; // daha fazla veri bekleniyor
        done(e as Error);
      }
    });
  });
}
