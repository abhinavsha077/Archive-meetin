/// Stateful resampler and channel mixer that downmixes multi-channel audio
/// to 16kHz mono PCM for VAD and Speech-to-Text processing.
pub struct AudioResampler {
    in_sample_rate: f64,
    out_sample_rate: f64,
    channels: usize,
    phase: f64,
    last_sample: f32,
}

impl AudioResampler {
    pub fn new(in_sample_rate: u32, channels: u16) -> Self {
        Self {
            in_sample_rate: in_sample_rate as f64,
            out_sample_rate: 16000.0,
            channels: channels.max(1) as usize,
            phase: 0.0,
            last_sample: 0.0,
        }
    }

    /// Downmix multi-channel interleaved audio to mono and resample to 16,000 Hz.
    pub fn process(&mut self, input: &[f32]) -> Vec<f32> {
        if input.is_empty() {
            return Vec::new();
        }

        // 1. Downmix interleaved channels to mono
        let frame_count = input.len() / self.channels;
        let mut mono = Vec::with_capacity(frame_count);
        for frame_idx in 0..frame_count {
            let offset = frame_idx * self.channels;
            let mut sum = 0.0f32;
            for ch in 0..self.channels {
                sum += input[offset + ch];
            }
            mono.push(sum / self.channels as f32);
        }

        // Fast path: if input is already 16kHz mono, return mono directly
        if (self.in_sample_rate - self.out_sample_rate).abs() < 1.0 {
            return mono;
        }

        // 2. Continuous linear interpolation to 16kHz
        let ratio = self.in_sample_rate / self.out_sample_rate;
        let mut output = Vec::new();

        while self.phase < mono.len() as f64 {
            let index = self.phase.floor() as usize;
            let frac = (self.phase - index as f64) as f32;

            let s0 = if index == 0 {
                self.last_sample
            } else {
                mono[index - 1]
            };

            let s1 = mono[index];
            let interpolated = s0 + frac * (s1 - s0);
            output.push(interpolated);

            self.phase += ratio;
        }

        // Update state for next block
        if let Some(&last) = mono.last() {
            self.last_sample = last;
        }
        self.phase -= mono.len() as f64;

        output
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_resampler_48k_to_16k() {
        let mut resampler = AudioResampler::new(48000, 2);
        // 48000 samples stereo = 24000 frames (0.5 seconds at 48kHz)
        let stereo_samples = vec![0.5f32; 48000];
        let out = resampler.process(&stereo_samples);
        // At 16kHz, 0.5s should produce ~8000 samples
        assert!((out.len() as i32 - 8000).abs() < 5);
    }
}
