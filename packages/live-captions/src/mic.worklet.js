/** Brings microphone audio down to 16 kHz mono and posts it in 512-sample frames. */
class Mic extends AudioWorkletProcessor {
  constructor() {
    super();
    this.step = sampleRate / 16000;
    this.frame = new Float32Array(512);
    this.filled = 0;
    this.sum = 0;
    this.weight = 0;
    this.out = null;
    this.port.onmessage = (e) => { this.out = e.data; };
  }

  process([input]) {
    const channel = input[0];
    if (!channel || !this.out) return true;
    for (let i = 0; i < channel.length; i++) {
      // Average the source samples that fall inside each output sample.
      let left = 1;
      while (left > 0) {
        const take = Math.min(left, this.step - this.weight);
        this.sum += channel[i] * take;
        this.weight += take;
        left -= take;
        if (this.weight >= this.step - 1e-9) {
          this.frame[this.filled++] = this.sum / this.step;
          this.sum = 0;
          this.weight = 0;
          if (this.filled === 512) {
            this.out.postMessage(this.frame, [this.frame.buffer]);
            this.frame = new Float32Array(512);
            this.filled = 0;
          }
        }
        if (left < 1e-9) left = 0;
      }
    }
    return true;
  }
}
registerProcessor('interline-mic', Mic);
