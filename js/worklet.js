// Forwards microphone samples to the page in 1024-sample blocks,
// tagged with the audio-clock frame of the first sample.
class UkeTap extends AudioWorkletProcessor {
  constructor() {
    super();
    this.block = new Float32Array(1024);
    this.filled = 0;
    this.first = 0;
  }

  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (!channel) return true;
    let offset = 0;
    while (offset < channel.length) {
      if (this.filled === 0) this.first = currentFrame + offset;
      const n = Math.min(channel.length - offset,
        this.block.length - this.filled);
      this.block.set(channel.subarray(offset, offset + n), this.filled);
      this.filled += n;
      offset += n;
      if (this.filled === this.block.length) {
        this.port.postMessage({ frame: this.first, samples: this.block },
          [this.block.buffer]);
        this.block = new Float32Array(1024);
        this.filled = 0;
      }
    }
    return true;
  }
}

registerProcessor('uke-tap', UkeTap);
