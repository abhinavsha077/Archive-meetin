use anyhow::{anyhow, Result};
use reqwest::header::{HeaderMap, HeaderValue, CONTENT_TYPE};
use crate::capture::types::{
    CreateSessionRequest, IngestBatchRequest, RegisterAudioStemRequest,
};

pub struct ApiClient {
    base_url: String,
    token: Option<String>,
    client: reqwest::Client,
}

impl ApiClient {
    pub fn new(base_url: String, token: Option<String>) -> Self {
        Self {
            base_url: base_url.trim_end_matches('/').to_string(),
            token,
            client: reqwest::Client::new(),
        }
    }

    fn headers(&self) -> HeaderMap {
        let mut headers = HeaderMap::new();
        headers.insert(CONTENT_TYPE, HeaderValue::from_static("application/json"));
        if let Some(ref token) = self.token {
            if let Ok(val) = HeaderValue::from_str(token) {
                headers.insert("x-capture-token", val);
            }
        }
        headers
    }

    pub async fn create_session(&self, meeting_id: &str, device_id: &str) -> Result<String> {
        let url = format!("{}/capture/sessions", self.base_url);
        let req = CreateSessionRequest {
            meeting_id: meeting_id.to_string(),
            device_id: device_id.to_string(),
        };

        let res = self.client.post(&url)
            .headers(self.headers())
            .json(&req)
            .send()
            .await?;

        if !res.status().is_success() {
            let status = res.status();
            let body = res.text().await.unwrap_or_default();
            return Err(anyhow!("Failed to create capture session ({status}): {body}"));
        }

        let body: serde_json::Value = res.json().await?;
        let session_id = body.get("id")
            .and_then(|v| v.as_str())
            .ok_or_else(|| anyhow!("Missing session id in API response"))?;

        Ok(session_id.to_string())
    }

    pub async fn register_stem(
        &self,
        session_id: &str,
        req: &RegisterAudioStemRequest,
    ) -> Result<String> {
        let url = format!("{}/capture/sessions/{}/stems", self.base_url, session_id);
        let res = self
            .client
            .post(&url)
            .headers(self.headers())
            .json(req)
            .send()
            .await?;

        if !res.status().is_success() {
            let status = res.status();
            let body = res.text().await.unwrap_or_default();
            return Err(anyhow!("Failed to register stem ({status}): {body}"));
        }

        let body: serde_json::Value = res.json().await?;
        let stem_id = body
            .get("id")
            .and_then(|v| v.as_str())
            .unwrap_or_default();
        Ok(stem_id.to_string())
    }

    pub async fn ingest_batch(&self, session_id: &str, batch: &IngestBatchRequest) -> Result<u32> {
        let url = format!("{}/capture/sessions/{}/segments/batch", self.base_url, session_id);
        let res = self.client.post(&url)
            .headers(self.headers())
            .json(batch)
            .send()
            .await?;

        if !res.status().is_success() {
            let status = res.status();
            let body = res.text().await.unwrap_or_default();
            return Err(anyhow!("Failed to ingest batch ({status}): {body}"));
        }

        let body: serde_json::Value = res.json().await?;
        let accepted = body.get("accepted").and_then(|v| v.as_u64()).unwrap_or(0) as u32;
        Ok(accepted)
    }

    pub async fn complete_session(&self, session_id: &str) -> Result<()> {
        let url = format!("{}/capture/sessions/{}/complete", self.base_url, session_id);
        let res = self.client.post(&url)
            .headers(self.headers())
            .send()
            .await?;

        if !res.status().is_success() {
            let status = res.status();
            let body = res.text().await.unwrap_or_default();
            return Err(anyhow!("Failed to complete session ({status}): {body}"));
        }

        Ok(())
    }
}
