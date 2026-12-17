import { once } from "node:events";
import readline from "node:readline";
import { PassThrough, type Readable } from "node:stream";
import zlib from "node:zlib";

const LOCAL_FILE_HEADER_SIGNATURE = 0x04034b50;

export async function* createZipFirstEntryLineIterator(
  source: Readable,
): AsyncIterable<string> {
  const compressedStream = new PassThrough();
  let headerParsed = false;
  let headerBuffer: Buffer = Buffer.alloc(0);
  let decompressor: PassThrough | zlib.InflateRaw | null = null;
  const readerRef: { current: readline.Interface | null } = { current: null };
  let pumpError: Error | null = null;
  let decompressorEnded = false;

  const parseHeaderAndStart = () => {
    if (headerBuffer.length < 30) return false;
    const signature = headerBuffer.readUInt32LE(0);
    if (signature !== LOCAL_FILE_HEADER_SIGNATURE) {
      throw new Error(
        `Invalid ZIP local file header signature: 0x${signature.toString(16)}`,
      );
    }
    const method = headerBuffer.readUInt16LE(8);
    const fileNameLen = headerBuffer.readUInt16LE(26);
    const extraLen = headerBuffer.readUInt16LE(28);
    const dataOffset = 30 + fileNameLen + extraLen;
    if (headerBuffer.length < dataOffset) return false;

    if (method === 8) {
      decompressor = zlib.createInflateRaw();
    } else if (method === 0) {
      decompressor = new PassThrough();
    } else {
      throw new Error(`Unsupported ZIP compression method: ${method}`);
    }

    decompressor.on("end", () => {
      decompressorEnded = true;
    });
    decompressor.on("error", (err) => {
      if (!decompressorEnded) {
        pumpError = err;
      }
    });

    compressedStream.pipe(decompressor);
    readerRef.current = readline.createInterface({
      input: decompressor,
      crlfDelay: Infinity,
    });

    const remainder = headerBuffer.subarray(dataOffset);
    headerBuffer = Buffer.alloc(0);
    headerParsed = true;
    if (remainder.length > 0) {
      compressedStream.write(remainder);
    }
    return true;
  };

  const pumpPromise = (async () => {
    try {
      for await (const rawChunk of source) {
        if (decompressorEnded) break;
        const chunk = Buffer.isBuffer(rawChunk)
          ? rawChunk
          : Buffer.from(rawChunk as Uint8Array);

        if (!headerParsed) {
          headerBuffer =
            headerBuffer.length === 0
              ? chunk
              : Buffer.concat([headerBuffer, chunk]);
          if (!parseHeaderAndStart()) {
            continue;
          }
        } else if (!compressedStream.write(chunk)) {
          await once(compressedStream, "drain");
        }
      }
      if (!headerParsed) {
        throw new Error("ZIP stream ended before a complete file header arrived.");
      }
      compressedStream.end();
    } catch (error) {
      pumpError = error instanceof Error ? error : new Error(String(error));
      compressedStream.destroy(pumpError);
    }
  })();

  // Wait until the header is parsed (or pump errors out) before reading lines.
  while (!headerParsed && !pumpError) {
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  if (pumpError) {
    throw pumpError;
  }
  if (!readerRef.current) {
    throw new Error("ZIP line reader failed to initialize.");
  }

  for await (const line of readerRef.current) {
    yield line;
  }

  await pumpPromise;
  if (pumpError) {
    throw pumpError;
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
