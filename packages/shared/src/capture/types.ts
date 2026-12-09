export type CaptureSource = 'MIC' | 'SYSTEM';
export type SpeakerOrigin = 'LOCAL' | 'REMOTE' | 'UNKNOWN';
export type SegmentState = 'PARTIAL' | 'FINAL' | 'SUPERSEDED' | 'FAILED';
export type CaptureSessionStatus = 'RECORDING' | 'PAUSED' | 'STOPPED' | 'FAILED';

export interface IngestSegmentItem {
  segmentKey: string;
  revision: number;
  sequence: number;
  source: CaptureSource;
  state: SegmentState;
  startMs: number;
  endMs: number;
  text: string;
  languageCode?: string;
  confidence?: number;
}

export interface IngestBatchRequest {
  protocolVersion: 1;
  batchId: string;
  sessionId: string;
  segments: IngestSegmentItem[];
}

export interface IngestBatchResponse {
  accepted: number;
  batchId: string;
  sessionId: string;
  cursor: number;
}

export interface CreateCaptureSessionDto {
  meetingId: string;
  deviceId: string;
}

export interface RegisterAudioStemDto {
  source: CaptureSource;
  deviceName?: string;
  sampleRate?: number;
  channels?: number;
  localRecordingPath?: string;
}
