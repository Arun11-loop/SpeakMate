import { describe, expect, it } from "vitest";
import {
  AudioChunkBuffer,
  decodePcm16LeBase64,
  encodePcm16LeBase64,
  LIVE_INPUT_SAMPLE_RATE,
  parsePcmSampleRate,
  PlaybackTimeline,
  StreamingLinearResampler,
} from "./live-audio";

describe("Gemini Live audio helpers", () => {
  it("encodes clipped samples as little-endian PCM16 and decodes them", () => {
    const encoded = encodePcm16LeBase64(new Float32Array([-1, -0.5, 0, 0.5, 1, 2]));
    const decoded = decodePcm16LeBase64(encoded);

    expect(encodePcm16LeBase64(new Float32Array([-1]))).toBe("AIA=");
    expect(decodePcm16LeBase64("AIA=")[0]).toBe(-1);
    expect(decoded[0]).toBe(-1);
    expect(decoded[1]).toBeCloseTo(-0.5, 3);
    expect(decoded[2]).toBe(0);
    expect(decoded[3]).toBeCloseTo(0.5, 3);
    expect(decoded[4]).toBe(1);
    expect(decoded[5]).toBe(1);
    expect(() => decodePcm16LeBase64("AQ==")).toThrow("complete samples");
  });

  it("resamples streaming blocks from 48 kHz to 16 kHz without losing the boundary sample", () => {
    const resampler = new StreamingLinearResampler(48_000, LIVE_INPUT_SAMPLE_RATE);
    const first = resampler.push(new Float32Array(48).fill(0.25));
    const second = resampler.push(new Float32Array(48).fill(0.25));

    expect(first.length + second.length).toBe(32);
    expect([...first, ...second].every((sample) => sample === 0.25)).toBe(true);
  });

  it("buffers fixed-size input chunks and drains the final partial chunk", () => {
    const buffer = new AudioChunkBuffer(4);
    expect(buffer.push(new Float32Array([1, 2, 3]))).toEqual([]);
    expect(buffer.push(new Float32Array([4, 5, 6, 7]))).toEqual([
      new Float32Array([1, 2, 3, 4]),
    ]);
    expect(buffer.drain()).toEqual(new Float32Array([5, 6, 7]));
    expect(buffer.drain()).toBeNull();
  });

  it("schedules contiguous playback and invalidates queued work on interruption", () => {
    const timeline = new PlaybackTimeline();
    const first = timeline.schedule(2, 0.5);
    const second = timeline.schedule(2.1, 0.25);

    expect(first!.startAt).toBeCloseTo(2.02);
    expect(second!.startAt).toBeCloseTo(2.52);
    const nextGeneration = timeline.interrupt(2.2);
    expect(timeline.isCurrent(first!.generation)).toBe(false);
    expect(timeline.schedule(2.2, 0.1)).toEqual({ startAt: 2.22, generation: nextGeneration });
  });

  it("bounds queued coach audio rather than allowing an unbounded playback backlog", () => {
    const timeline = new PlaybackTimeline(1);
    expect(timeline.schedule(0, 0.7)).not.toBeNull();
    expect(timeline.schedule(0, 0.4)).toBeNull();
    timeline.interrupt(0.1);
    expect(timeline.schedule(0.1, 0.4)).not.toBeNull();
  });

  it("uses the server sample-rate metadata and a safe default", () => {
    expect(parsePcmSampleRate("audio/pcm;rate=22050")).toBe(22_050);
    expect(parsePcmSampleRate("audio/pcm")).toBe(24_000);
    expect(parsePcmSampleRate("audio/pcm;rate=999999")).toBe(24_000);
  });
});
