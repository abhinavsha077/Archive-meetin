use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum StemSource {
    #[serde(rename = "MIC")]
    Mic,
    #[serde(rename = "SYSTEM")]
    System,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum SpeakerOrigin {
    #[serde(rename = "LOCAL")]
    Local,
    #[serde(rename = "REMOTE")]
    Remote,
    #[serde(rename = "UNKNOWN")]
    Unknown,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum SegmentState {
    #[serde(rename = "PARTIAL")]
    Partial,
    #[serde(rename = "FINAL")]
    Final,
    #[serde(rename = "SUPERSEDED")]
    Superseded,
    #[serde(rename = "FAILED")]
    Failed,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IngestSegmentItem {
    pub segment_key: String,
    pub revision: u32,
    pub sequence: u32,
    pub source: StemSource,
    pub state: SegmentState,
    pub start_ms: u64,
    pub end_ms: u64,
    pub text: String,
    pub language_code: Option<String>,
    pub confidence: Option<f32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IngestBatchRequest {
    pub protocol_version: u32,
    pub batch_id: String,
    pub session_id: String,
    pub segments: Vec<IngestSegmentItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateSessionRequest {
    pub meeting_id: String,
    pub device_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RegisterAudioStemRequest {
    pub source: StemSource,
    pub sample_rate: u32,
    pub channels: u16,
    pub encoding: String,
}
