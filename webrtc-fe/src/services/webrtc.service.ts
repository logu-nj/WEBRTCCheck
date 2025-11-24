import { Injectable } from '@angular/core';
import {
  HubConnection,
  HubConnectionBuilder,
  HubConnectionState
} from '@microsoft/signalr';

@Injectable({ providedIn: 'root' })
export class WebRTCService {
  hub!: HubConnection;
  pc!: RTCPeerConnection;

  localStream: MediaStream | null = null;
  remoteStream: MediaStream | null = null;

  myId: string | null = null;
  targetId: string | null = null;

  // Callbacks set by component
  onRemoteStream: (stream: MediaStream) => void = () => {};
  onMyId: (id: string | null) => void = () => {};

  constructor() {
    this.createPeerConnection();
    this.createHubConnection();
  }

  // ---------------- SIGNALR ----------------

  private createHubConnection() {
    this.hub = new HubConnectionBuilder()
      .withUrl('https://localhost:7057/callhub', {
        withCredentials: false
      })
      .withAutomaticReconnect()
      .build();

    this.registerSignalREvents();
  }

  async startSignalR() {
    if (this.hub.state === HubConnectionState.Connected) {
      return;
    }

    await this.hub.start();
    this.myId = this.hub.connectionId;
    console.log('SignalR connected. My ID:', this.myId);
    this.onMyId(this.myId);

    this.hub.onreconnected((id) => {
      this.myId = id ?? null;
      console.log('SignalR reconnected. My ID:', this.myId);
      this.onMyId(this.myId);
    });
  }

  setTargetId(id: string) {
    this.targetId = id;
    console.log('Target ID set to:', this.targetId);
  }

  private registerSignalREvents() {
    // Incoming WebRTC Offer
    this.hub.on('ReceiveOffer', async (fromId: string, offer: string) => {
      console.log('Received Offer from', fromId);
      this.targetId = fromId;

      const desc = new RTCSessionDescription(JSON.parse(offer));
      await this.pc.setRemoteDescription(desc);

      const answer = await this.pc.createAnswer();
      await this.pc.setLocalDescription(answer);

      await this.hub.invoke(
        'SendAnswer',
        fromId,
        JSON.stringify(this.pc.localDescription)
      );
    });

    // Incoming WebRTC Answer
    this.hub.on('ReceiveAnswer', async (_fromId: string, answer: string) => {
      console.log('Received Answer');
      const desc = new RTCSessionDescription(JSON.parse(answer));
      await this.pc.setRemoteDescription(desc);
    });

    // Incoming ICE candidate
    this.hub.on(
      'ReceiveIceCandidate',
      async (_fromId: string, candidate: string) => {
        try {
          const ice = new RTCIceCandidate(JSON.parse(candidate));
          await this.pc.addIceCandidate(ice);
          console.log('ICE candidate added');
        } catch (err) {
          console.error('Error adding ICE candidate', err);
        }
      }
    );
  }

  // ---------------- WEBRTC ----------------

  private createPeerConnection() {
    this.pc = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' }
        // For production add TURN here
      ]
    });

    // Local ICE candidates → send via SignalR
    this.pc.onicecandidate = (event) => {
      if (event.candidate && this.targetId) {
        console.log('Local ICE candidate generated, sending...');
        this.hub
          .invoke(
            'SendIceCandidate',
            this.targetId,
            JSON.stringify(event.candidate)
          )
          .catch((err) => console.error('SendIceCandidate error', err));
      }
    };

    // Remote media tracks
    this.pc.ontrack = (event) => {
      console.log('Remote track received');
      if (!this.remoteStream) {
        this.remoteStream = new MediaStream();
      }
      this.remoteStream.addTrack(event.track);
      this.onRemoteStream(this.remoteStream);
    };
  }

  // --------- Media: Camera + Mic + Screen ---------

  async startCamera(): Promise<MediaStream> {
    // Camera + Mic
    this.localStream = await navigator.mediaDevices.getUserMedia({
      video: true,
      audio: true
    });

    this.localStream.getTracks().forEach((track) => {
      this.pc.addTrack(track, this.localStream!);
    });

    return this.localStream;
  }

  async startScreenShare(includeAudio = false): Promise<MediaStream> {
    this.localStream = await (navigator.mediaDevices as any).getDisplayMedia({
      video: true,
      audio: includeAudio
    });

    this.localStream?.getTracks().forEach((track) => {
      this.pc.addTrack(track, this.localStream!);
    });

    return this.localStream as MediaStream;
  }

  // --------- Toggle Mic & Camera ---------

  enableAudio(enabled: boolean) {
    if (!this.localStream) return;
    this.localStream.getAudioTracks().forEach((t) => (t.enabled = enabled));
    console.log('Audio enabled:', enabled);
  }

  enableVideo(enabled: boolean) {
    if (!this.localStream) return;
    this.localStream.getVideoTracks().forEach((t) => (t.enabled = enabled));
    console.log('Video enabled:', enabled);
  }

  // --------- Call / Offer / Answer ---------

  async makeCall(): Promise<void> {
    if (!this.targetId) {
      throw new Error('Target ID not set');
    }

    console.log('Creating offer for', this.targetId);
    const offer = await this.pc.createOffer();
    await this.pc.setLocalDescription(offer);

    await this.hub.invoke(
      'SendOffer',
      this.targetId,
      JSON.stringify(this.pc.localDescription)
    );
  }

  // --------- Cleanup ---------

  hangup() {
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
    if (this.remoteStream) {
      this.remoteStream.getTracks().forEach((t) => t.stop());
      this.remoteStream = null;
    }

    if (this.pc) {
      this.pc.close();
      this.createPeerConnection(); // ready for next call
    }
  }
}
