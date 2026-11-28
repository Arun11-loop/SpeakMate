export const LIVE_INPUT_SAMPLE_RATE = 16_000;
export const LIVE_OUTPUT_SAMPLE_RATE = 24_000;
export const LIVE_INPUT_CHUNK_MS = 100;

export class StreamingLinearResampler {
  private pending = new Float32Array(0);
  private position = 0;

  constructor(
    private readonly sourceRate: number,
    private readonly targetRate = LIVE_INPUT_SAMPLE_RATE,
  ) {
    if (!Number.isFinite(sourceRate) || sourceRate <= 0 || !Number.isFinite(targetRate) || targetRate <= 0) {
      throw new RangeError("Sample rates must be positive finite numbers.");
    }
  }

  push(block: Float32Array): Float32Array {
    if (this.sourceRate === this.targetRate) return new Float32Array(block);
    const input = new Float32Array(this.pending.length + block.length);
    input.set(this.pending);
    input.set(block, this.pending.length);

    const step = this.sourceRate / this.targetRate;
    const output: number[] = [];
    while (this.position + 1 < input.length) {
      const left = Math.floor(this.position);
      const fraction = this.position - left;
      output.push(input[left] + (input[left + 1] - input[left]) * fraction);
      this.position += step;
    }

    const consumed = Math.min(Math.floor(this.position), Math.max(0, input.length - 1));
    this.pending = input.slice(consumed);
    this.position -= consumed;
    return Float32Array.from(output);
  }
}

export class AudioChunkBuffer {
  private pending = new Float32Array(0);

  constructor(readonly chunkSize: number) {
    if (!Number.isInteger(chunkSize) || chunkSize <= 0) throw new RangeError("Chunk size must be a positive integer.");
  }

  push(block: Float32Array): Float32Array[] {
    if (!block.length) return [];
    const input = new Float32Array(this.pending.length + block.length);
    input.set(this.pending);
    input.set(block, this.pending.length);
    const chunks: Float32Array[] = [];
    let offset = 0;
    while (input.length - offset >= this.chunkSize) {
      chunks.push(input.slice(offset, offset + this.chunkSize));
      offset += this.chunkSize;
    }
    this.pending = input.slice(offset);
    return chunks;
  }

  drain(): Float32Array | null {
    if (!this.pending.length) return null;
    const remaining = this.pending;
    this.pending = new Float32Array(0);
    return remaining;
  }
}

export function encodePcm16LeBase64(samples: Float32Array): string {
  const bytes = new Uint8Array(samples.length * 2);
  const view = new DataView(bytes.buffer);
  samples.forEach((sample, index) => {
    const clipped = Math.max(-1, Math.min(1, sample));
    view.setInt16(index * 2, clipped < 0 ? Math.round(clipped * 0x8000) : Math.round(clipped * 0x7fff), true);
  });
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export function decodePcm16LeBase64(data: string): Float32Array<ArrayBuffer> {
  const binary = atob(data);
  if (binary.length % 2 !== 0) throw new TypeError("PCM16 audio must contain complete samples.");
  const samples = new Float32Array(binary.length / 2);
  for (let index = 0; index < samples.length; index += 1) {
    const value = (binary.charCodeAt(index * 2) & 0xff) | ((binary.charCodeAt(index * 2 + 1) & 0xff) << 8);
    const signed = value >= 0x8000 ? value - 0x10000 : value;
    samples[index] = signed < 0 ? signed / 0x8000 : signed / 0x7fff;
  }
  return samples;
}

export function parsePcmSampleRate(mimeType: string | undefined): number {
  const rate = mimeType?.match(/(?:^|;)\s*rate=(\d{4,6})(?:;|$)/i)?.[1];
  const parsed = rate ? Number(rate) : LIVE_OUTPUT_SAMPLE_RATE;
  return Number.isInteger(parsed) && parsed >= 8_000 && parsed <= 96_000 ? parsed : LIVE_OUTPUT_SAMPLE_RATE;
}

/** Tracks the playback cursor independently of AudioBufferSourceNode lifecycle. */
export class PlaybackTimeline {
  private scheduledUntil = 0;
  private generation = 0;

  constructor(private readonly maxQueuedSeconds = 20) {}

  schedule(currentTime: number, durationSeconds: number): { startAt: number; generation: number } | null {
    const startAt = Math.max(currentTime + 0.02, this.scheduledUntil);
    if (startAt + durationSeconds - currentTime > this.maxQueuedSeconds) return null;
    this.scheduledUntil = startAt + Math.max(0, durationSeconds);
    return { startAt, generation: this.generation };
  }

  interrupt(currentTime: number): number {
    this.scheduledUntil = currentTime;
    this.generation += 1;
    return this.generation;
  }

  isCurrent(generation: number): boolean {
    return generation === this.generation;
  }
}
