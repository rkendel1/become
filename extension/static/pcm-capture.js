// The microphone's samples, as they arrive, for the extension's WAV recorder (extension/runtime/audio.ts).
class PcmCapture extends AudioWorkletProcessor {
  constructor() { super(); this.buffer = new Float32Array(4096); this.filled = 0; }
  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (channel) {
      this.buffer.set(channel, this.filled);
      this.filled += channel.length;
      if (this.filled + 128 > this.buffer.length) { this.port.postMessage(this.buffer.slice(0, this.filled)); this.filled = 0; }
    }
    return true;
  }
}
registerProcessor("pcm-capture", PcmCapture);
