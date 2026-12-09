pub const VAD_SAMPLE_RATE: usize = 16000;
pub const VAD_FRAME_SIZE: usize = 480; // 30ms at 16,000 Hz

#[derive(Debug, Clone)]
pub struct SpeechSegment {
    pub start_ms: u64,
    pub end_ms: u64,
    pub samples: Vec<f32>,
    pub confidence: f32,
    pub rms_level: f32,
}

pub struct EnergyVad {
    frame_size: usize,
    buffer: Vec<f32>,
    current_speech: Vec<f32>,
    in_speech: bool,
    speech_start_ms: u64,
    last_speech_ms: u64,
    total_samples_processed: u64,
    threshold: f32,
    hangover_ms: u64,
    min_speech_ms: u64,
    max_speech_ms: u64,
}

impl EnergyVad {
    pub fn new(threshold: f32) -> Self {
        Self {
            frame_size: VAD_FRAME_SIZE,
            buffer: Vec::with_capacity(VAD_FRAME_SIZE * 2),
            current_speech: Vec::new(),
            in_speech: false,
            speech_start_ms: 0,
            last_speech_ms: 0,
            total_samples_processed: 0,
            threshold: threshold.max(0.005),
            hangover_ms: 800,
            min_speech_ms: 300,
            max_speech_ms: 8000,
        }
    }

    /// Process incoming 16kHz mono samples and return any completed speech segments.
    pub fn process_samples(&mut self, samples: &[f32]) -> Vec<SpeechSegment> {
        self.buffer.extend_from_slice(samples);
        let mut completed = Vec::new();

        while self.buffer.len() >= self.frame_size {
            let frame: Vec<f32> = self.buffer.drain(..self.frame_size).collect();
            let current_ms = (self.total_samples_processed * 1000) / (VAD_SAMPLE_RATE as u64);
            self.total_samples_processed += self.frame_size as u64;

            let rms = (frame.iter().map(|&s| s * s).sum::<f32>() / frame.len() as f32).sqrt();
            let is_voice = rms >= self.threshold;

            if is_voice {
                if !self.in_speech {
                    self.in_speech = true;
                    self.speech_start_ms = current_ms;
                    self.current_speech.clear();
                }
                self.last_speech_ms = current_ms;
                self.current_speech.extend_from_slice(&frame);
            } else if self.in_speech {
                let silence_duration = current_ms.saturating_sub(self.last_speech_ms);
                let speech_duration = current_ms.saturating_sub(self.speech_start_ms);

                // Still in hangover period (natural pause)?
                if silence_duration <= self.hangover_ms && speech_duration < self.max_speech_ms {
                    self.current_speech.extend_from_slice(&frame);
                } else {
                    // Speech segment completed
                    self.in_speech = false;
                    let valid_duration = self.last_speech_ms.saturating_sub(self.speech_start_ms);
                    if valid_duration >= self.min_speech_ms && !self.current_speech.is_empty() {
                        let avg_rms = (self.current_speech.iter().map(|&s| s * s).sum::<f32>()
                            / self.current_speech.len() as f32)
                            .sqrt();

                        completed.push(SpeechSegment {
                            start_ms: self.speech_start_ms,
                            end_ms: self.last_speech_ms + (self.frame_size as u64 * 1000 / VAD_SAMPLE_RATE as u64),
                            samples: std::mem::take(&mut self.current_speech),
                            confidence: (avg_rms * 10.0).clamp(0.70, 0.99),
                            rms_level: avg_rms,
                        });
                    } else {
                        self.current_speech.clear();
                    }
                }
            }
        }

        completed
    }

    /// Flush any remaining active speech at the end of recording.
    pub fn flush(&mut self) -> Option<SpeechSegment> {
        if self.in_speech && !self.current_speech.is_empty() {
            let valid_duration = self.last_speech_ms.saturating_sub(self.speech_start_ms);
            if valid_duration >= self.min_speech_ms {
                let avg_rms = (self.current_speech.iter().map(|&s| s * s).sum::<f32>()
                    / self.current_speech.len() as f32)
                    .sqrt();

                let seg = SpeechSegment {
                    start_ms: self.speech_start_ms,
                    end_ms: self.last_speech_ms + (self.frame_size as u64 * 1000 / VAD_SAMPLE_RATE as u64),
                    samples: std::mem::take(&mut self.current_speech),
                    confidence: (avg_rms * 10.0).clamp(0.70, 0.99),
                    rms_level: avg_rms,
                };
                self.in_speech = false;
                return Some(seg);
            }
        }
        self.in_speech = false;
        self.current_speech.clear();
        None
    }
}
