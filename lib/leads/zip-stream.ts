import { Readable } from "node:stream";
import { StringDecoder } from "node:string_decoder";
import zlib from "node:zlib";

const LOCAL_FILE_HEADER_SIGNATURE = 0x04034b50;

/**
 * Streams text lines from the first entry of a ZIP archive without loading the
 * archive into memory. Uses a strictly pull-driven reader so initial header/data
 * chunks are never dropped before iteration starts.
 */
export async function* createZipFirstEntryLineIterator(
  source: Readable,
): AsyncIterable<string> {
  const sourceIter = source[Symbol.asyncIterator]();
  let compressedSource: Readable | null = null;
  let inflater: zlib.InflateRaw | null = null;

  try {
    let headerBuffer: Buffer = Buffer.alloc(0);
    let parsedHeader: {
      flags: number;
      method: number;
      compressedSize: number;
      dataOffset: number;
    } | null = null;

    while (!parsedHeader) {
      const { value, done } = await sourceIter.next();
      if (done) {
        throw new Error(
          "ZIP stream ended before a complete local file header arrived.",
        );
      }

      const chunk = Buffer.isBuffer(value)
        ? value
        : Buffer.from(value as Uint8Array);
      headerBuffer =
        headerBuffer.length === 0
          ? chunk
          : Buffer.concat([headerBuffer, chunk]);

      if (headerBuffer.length < 30) continue;

      const signature = headerBuffer.readUInt32LE(0);
      if (signature !== LOCAL_FILE_HEADER_SIGNATURE) {
        throw new Error(
          `Invalid ZIP local file header signature: 0x${signature.toString(16)}`,
        );
      }

      const flags = headerBuffer.readUInt16LE(6);
      const method = headerBuffer.readUInt16LE(8);
      const compressedSize = headerBuffer.readUInt32LE(18);
      const fileNameLen = headerBuffer.readUInt16LE(26);
      const extraLen = headerBuffer.readUInt16LE(28);
      const dataOffset = 30 + fileNameLen + extraLen;

      if (headerBuffer.length < dataOffset) continue;

      if (method !== 8 && method !== 0) {
        throw new Error(`Unsupported ZIP compression method: ${method}`);
      }

      parsedHeader = { flags, method, compressedSize, dataOffset };
    }

    const { flags, method, compressedSize, dataOffset } = parsedHeader;
    const boundedStoredLength =
      method === 0 && (flags & 0x08) === 0 && compressedSize > 0
        ? compressedSize
        : null;

    let pendingRemainder: Buffer | null = headerBuffer.subarray(dataOffset);
    let bytesPushed = 0;
    let pumping = false;
    let eofReached = false;

    const pushSlice = (stream: Readable, buf: Buffer): boolean => {
      if (buf.length === 0) return true;
      if (boundedStoredLength !== null) {
        const remaining = boundedStoredLength - bytesPushed;
        if (remaining <= 0) {
          eofReached = true;
          stream.push(null);
          return false;
        }
        const slice = buf.length > remaining ? buf.subarray(0, remaining) : buf;
        bytesPushed += slice.length;
        const canContinue = stream.push(slice);
        if (bytesPushed >= boundedStoredLength) {
          eofReached = true;
          stream.push(null);
          return false;
        }
        return canContinue;
      }

      bytesPushed += buf.length;
      return stream.push(buf);
    };

    compressedSource = new Readable({
      read() {
        if (pumping || eofReached) return;
        pumping = true;

        void (async () => {
          try {
            if (pendingRemainder && pendingRemainder.length > 0) {
              const rem = pendingRemainder;
              pendingRemainder = null;
              if (!pushSlice(this, rem)) {
                return;
              }
            } else {
              pendingRemainder = null;
            }

            while (!eofReached) {
              if (this.destroyed) {
                eofReached = true;
                return;
              }
              const { value, done } = await sourceIter.next();
              if (this.destroyed) {
                eofReached = true;
                return;
              }
              if (done) {
                eofReached = true;
                this.push(null);
                return;
              }
              const nextChunk = Buffer.isBuffer(value)
                ? value
                : Buffer.from(value as Uint8Array);
              if (!pushSlice(this, nextChunk)) {
                return;
              }
            }
          } catch (error) {
            this.destroy(
              error instanceof Error ? error : new Error(String(error)),
            );
          } finally {
            pumping = false;
          }
        })();
      },
    });

    let outputStream: Readable = compressedSource;
    if (method === 8) {
      inflater = zlib.createInflateRaw();
      const activeInflater = inflater;
      compressedSource.on("error", (err) => {
        activeInflater.destroy(err);
      });
      compressedSource.pipe(activeInflater);
      outputStream = activeInflater;
    }

    const decoder = new StringDecoder("utf8");
    let pendingText = "";

    for await (const rawChunk of outputStream) {
      const buf = Buffer.isBuffer(rawChunk)
        ? rawChunk
        : Buffer.from(rawChunk as Uint8Array);
      pendingText += decoder.write(buf);

      let searchStart = 0;
      let newlineIdx = pendingText.indexOf("\n", searchStart);
      while (newlineIdx !== -1) {
        let line = pendingText.slice(searchStart, newlineIdx);
        if (line.endsWith("\r")) {
          line = line.slice(0, -1);
        }
        yield line;
        searchStart = newlineIdx + 1;
        newlineIdx = pendingText.indexOf("\n", searchStart);
      }
      if (searchStart > 0) {
        pendingText = pendingText.slice(searchStart);
      }
    }

    pendingText += decoder.end();
    if (pendingText.length > 0) {
      if (pendingText.endsWith("\r")) {
        pendingText = pendingText.slice(0, -1);
      }
      if (pendingText.length > 0) {
        yield pendingText;
      }
    }
  } finally {
    if (inflater && !inflater.destroyed) {
      inflater.destroy();
    }
    if (compressedSource && !compressedSource.destroyed) {
      compressedSource.destroy();
    }
    await sourceIter.return?.().catch(() => {});
  }
}

export function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      fields.push(current);
      current = "";
    } else {
      current += ch;
    }
  }

  fields.push(current);
  return fields;
}
