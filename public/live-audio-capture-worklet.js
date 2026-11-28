class SpeakMateLiveCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.frameBuffer = new Float32Array(2048);
    this.frameOffset = 0;
  }

  process(inputs, outputs) {
    const channels = inputs[0] || [];
    const frames = channels[0]?.length || 0;
    for (let index = 0; index < frames; index += 1) {
      let monoSample = 0;
      for (const channel of channels) monoSample += channel[index] || 0;
      if (channels.length) monoSample /= channels.length;
      this.frameBuffer[this.frameOffset] = monoSample;
      this.frameOffset += 1;
      if (this.frameOffset === this.frameBuffer.length) {
        const block = this.frameBuffer;
        this.frameBuffer = new Float32Array(2048);
        this.frameOffset = 0;
        this.port.postMessage(block, [block.buffer]);
      }
    }
    for (const output of outputs) for (const channel of output) channel.fill(0);
    return true;
  }
}

registerProcessor("speakmate-live-capture", SpeakMateLiveCaptureProcessor);
