
 import {
  Component,
  ElementRef,
  OnInit,
  ViewChild,
  OnDestroy
} from '@angular/core';
import { WebRTCService } from '../services/webrtc.service';

@Component({
  selector: 'app-root',
  templateUrl: './app.html',
  standalone: false,
  styleUrl: './app.scss'
})
export class App implements OnInit, OnDestroy   {

  @ViewChild('localVideo') localVideo!: ElementRef<HTMLVideoElement>;
  @ViewChild('remoteVideo') remoteVideo!: ElementRef<HTMLVideoElement>;

  myId: string | null = null;
  targetId: string = '';

  isMicOn = true;
  isCameraOn = true;
  isSignalRConnected = false;
  isCameraStarted = false;
  isScreenSharing = false;

  constructor(public rtc: WebRTCService) {}

  async ngOnInit() {
    // Get my own connection ID when ready
    this.rtc.onMyId = (id) => {
      this.myId = id;
    };

    // Set remote video when remote stream arrives
    this.rtc.onRemoteStream = (stream) => {
      if (this.remoteVideo?.nativeElement) {
        this.remoteVideo.nativeElement.srcObject = stream;
      }
    };

    await this.rtc.startSignalR();
    this.isSignalRConnected = true;
  }

  setTarget() {
    this.rtc.setTargetId(this.targetId.trim());
  }

  async startCamera() {
    const stream = await this.rtc.startCamera();
    this.localVideo.nativeElement.srcObject = stream;
    this.isCameraStarted = true;
    this.isScreenSharing = false;
    this.isMicOn = true;
    this.isCameraOn = true;
  }

  async startScreenShare() {
    const stream = await this.rtc.startScreenShare(false);
    this.localVideo.nativeElement.srcObject = stream;
    this.isScreenSharing = true;
    this.isCameraStarted = false;
    // screen might not have audio
  }

  async call() {
    await this.rtc.makeCall();
  }

  toggleMic() {
    this.isMicOn = !this.isMicOn;
    this.rtc.enableAudio(this.isMicOn);
  }

  toggleCamera() {
    this.isCameraOn = !this.isCameraOn;
    this.rtc.enableVideo(this.isCameraOn);
  }

  hangup() {
    this.rtc.hangup();
    this.isCameraStarted = false;
    this.isScreenSharing = false;
    this.isMicOn = true;
    this.isCameraOn = true;

    if (this.localVideo?.nativeElement?.srcObject) {
      (this.localVideo.nativeElement.srcObject as MediaStream)
        .getTracks()
        .forEach((t) => t.stop());
      this.localVideo.nativeElement.srcObject = null;
    }

    if (this.remoteVideo?.nativeElement?.srcObject) {
      (this.remoteVideo.nativeElement.srcObject as MediaStream)
        .getTracks()
        .forEach((t) => t.stop());
      this.remoteVideo.nativeElement.srcObject = null;
    }
  }

  ngOnDestroy() {
    this.hangup();
  }
}
