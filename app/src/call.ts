import { isLang, type Heard, type Lang } from 'live-captions';

export interface Person {
  id: string;
  name: string;
  lang: Lang;
}

/** What browsers in a call say to each other. Captions use the direct connection when there is one. */
type Signal =
  | { type: 'description'; description: RTCSessionDescriptionInit }
  | { type: 'candidate'; candidate: RTCIceCandidateInit | null }
  | { type: 'heard'; heard: Heard }
  | { type: 'dropped'; id: string }
  | { type: 'lang'; lang: Lang }
  | { type: 'media'; mic: boolean; camera: boolean };

type FromRoom =
  | { type: 'welcome' | 'joined'; peer?: Person; polite: boolean }
  | { type: 'left' }
  | Signal;

export type Link = 'connecting' | 'waiting' | 'joining' | 'connected' | 'captions-only' | 'reconnecting' | 'full';

export interface CallEvents {
  link(link: Link): void;
  peer(peer: Person | undefined): void;
  stream(stream: MediaStream | undefined): void;
  heard(heard: Heard): void;
  dropped(id: string): void;
  media(state: { mic: boolean; camera: boolean }): void;
}

const ICE: RTCConfiguration = { iceServers: [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }] };
const GIVE_UP_ON_VIDEO_MS = 15_000;

/** One call: the link to the room, the direct link to the other browser, and recovery for both. */
export class Call {
  private ws: WebSocket | undefined;
  private pc: RTCPeerConnection | undefined;
  private channel: RTCDataChannel | undefined;
  private peer: Person | undefined;
  private polite = false;
  private makingOffer = false;
  private ignoreOffer = false;
  private attempts = 0;
  private closed = false;
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private videoTimer: ReturnType<typeof setTimeout> | undefined;
  private media = { mic: true, camera: true };

  constructor(
    private readonly room: string,
    private readonly me: Person,
    private readonly local: MediaStream,
    private readonly events: CallEvents,
  ) {}

  join(): void {
    if (this.closed) return;
    this.events.link(this.attempts ? 'reconnecting' : 'connecting');
    const url = new URL(`/api/room/${this.room}`, location.href);
    url.protocol = url.protocol.replace('http', 'ws');
    url.search = new URLSearchParams({ id: this.me.id, name: this.me.name, lang: this.me.lang }).toString();
    const ws = (this.ws = new WebSocket(url));
    let alive = Date.now();
    const beat = setInterval(() => {
      if (Date.now() - alive > 45_000) ws.close();
      else if (ws.readyState === WebSocket.OPEN) ws.send('ping');
    }, 20_000);
    ws.onmessage = ({ data }) => {
      alive = Date.now();
      if (data !== 'pong') void this.receive(JSON.parse(data) as FromRoom);
    };
    ws.onclose = ({ code }) => {
      clearInterval(beat);
      if (this.closed || ws !== this.ws) return;
      if (code === 4003) return this.events.link('full');
      if (code === 4001) return; // This person opened the call in another tab.
      // A live call keeps going without the room. Reconnect quietly so it can recover later.
      this.after(Math.min(8000, 500 * 2 ** this.attempts++) + Math.random() * 300, () => this.join());
      if (this.pc?.connectionState !== 'connected') this.events.link('reconnecting');
    };
  }

  heard(heard: Heard): void {
    this.tell({ type: 'heard', heard });
  }

  dropped(id: string): void {
    this.tell({ type: 'dropped', id });
  }

  setLanguage(lang: Lang): void {
    this.me.lang = lang;
    this.tell({ type: 'lang', lang });
  }

  setMedia(media: { mic: boolean; camera: boolean }): void {
    this.media = media;
    for (const t of this.local.getAudioTracks()) t.enabled = media.mic;
    for (const t of this.local.getVideoTracks()) t.enabled = media.camera;
    this.tell({ type: 'media', ...media });
  }

  leave(): void {
    this.closed = true;
    for (const t of this.timers) clearTimeout(t);
    clearTimeout(this.videoTimer);
    this.dropPeer();
    this.ws?.close(1000, 'left');
  }

  private after(ms: number, run: () => void): void {
    const t = setTimeout(() => {
      this.timers.delete(t);
      run();
    }, ms);
    this.timers.add(t);
  }

  private viaRoom(message: Signal): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(message));
  }

  private tell(message: Signal): void {
    if (this.channel?.readyState === 'open') this.channel.send(JSON.stringify(message));
    else this.viaRoom(message);
  }

  private async receive(message: FromRoom): Promise<void> {
    try {
      switch (message.type) {
        case 'welcome':
        case 'joined': {
          this.attempts = 0;
          const peer = message.peer;
          if (!peer) return this.events.link('waiting');
          if (!isLang(peer.lang)) peer.lang = 'en';
          // Same person, connection still up: only the link to the room was lost.
          if (peer.id === this.peer?.id && this.pc?.connectionState === 'connected') return this.events.link('connected');
          this.polite = message.polite;
          this.connect(peer);
          return;
        }
        case 'left':
          this.dropPeer();
          return this.events.link('waiting');
        case 'description': {
          const pc = this.pc;
          if (!pc) return;
          const collision = message.description.type === 'offer' && (this.makingOffer || pc.signalingState !== 'stable');
          this.ignoreOffer = !this.polite && collision;
          if (this.ignoreOffer) return;
          await pc.setRemoteDescription(message.description);
          if (message.description.type === 'offer') {
            await pc.setLocalDescription();
            this.viaRoom({ type: 'description', description: pc.localDescription! });
          }
          return;
        }
        case 'candidate':
          try {
            await this.pc?.addIceCandidate(message.candidate ?? undefined);
          } catch (e) {
            if (!this.ignoreOffer) throw e;
          }
          return;
        case 'heard':
          if (typeof message.heard?.text === 'string' && isLang(message.heard.lang)) this.events.heard(message.heard);
          return;
        case 'dropped':
          return this.events.dropped(message.id);
        case 'lang':
          if (this.peer && isLang(message.lang)) this.events.peer((this.peer = { ...this.peer, lang: message.lang }));
          return;
        case 'media':
          return this.events.media({ mic: message.mic, camera: message.camera });
      }
    } catch (e) {
      console.warn('Ignored a bad message', e);
    }
  }

  private connect(peer: Person): void {
    this.dropPeer();
    this.peer = peer;
    this.events.peer(peer);
    this.events.link('joining');
    const pc = (this.pc = new RTCPeerConnection(ICE));
    const remote = new MediaStream();

    // Both sides open the same pre-agreed channel, so neither has to wait for the other to create it.
    const channel = (this.channel = pc.createDataChannel('captions', { negotiated: true, id: 0 }));
    channel.onmessage = ({ data }) => void this.receive(JSON.parse(data) as Signal);
    channel.onopen = () => this.tell({ type: 'media', ...this.media });

    for (const track of this.local.getTracks()) pc.addTrack(track, this.local);
    pc.ontrack = ({ track }) => {
      remote.addTrack(track);
      this.events.stream(remote);
    };
    pc.onicecandidate = ({ candidate }) => this.viaRoom({ type: 'candidate', candidate: candidate?.toJSON() ?? null });
    pc.onnegotiationneeded = async () => {
      try {
        this.makingOffer = true;
        await pc.setLocalDescription();
        this.viaRoom({ type: 'description', description: pc.localDescription! });
      } catch (e) {
        console.warn('Could not make an offer', e);
      } finally {
        this.makingOffer = false;
      }
    };
    pc.onconnectionstatechange = () => {
      if (pc !== this.pc) return;
      if (pc.connectionState === 'connected') {
        clearTimeout(this.videoTimer);
        this.events.link('connected');
      } else if (pc.connectionState === 'failed') {
        pc.restartIce();
        this.watchForFailure();
      } else if (pc.connectionState === 'disconnected') this.events.link('reconnecting');
    };
    this.watchForFailure();
  }

  /** Some office and phone networks block direct video. Captions still get through, so say so and carry on. */
  private watchForFailure(): void {
    clearTimeout(this.videoTimer);
    this.videoTimer = setTimeout(() => {
      if (this.pc && this.pc.connectionState !== 'connected') this.events.link('captions-only');
    }, GIVE_UP_ON_VIDEO_MS);
  }

  private dropPeer(): void {
    clearTimeout(this.videoTimer);
    this.channel?.close();
    this.pc?.close();
    this.pc = this.channel = undefined;
    if (this.peer) {
      this.peer = undefined;
      this.events.peer(undefined);
      this.events.stream(undefined);
    }
  }
}
