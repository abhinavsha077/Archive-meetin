use anyhow::{anyhow, Result};
use cpal::traits::{DeviceTrait, StreamTrait};
use cpal::{Device, SampleFormat, Stream};
use log::{error, info};
use tokio::sync::mpsc;

#[derive(Debug, Clone)]
pub struct AudioPacket {
    pub samples: Vec<f32>,
    pub sample_rate: u32,
    pub channels: u16,
}

pub struct CaptureStream {
    _stream: Stream,
}

impl CaptureStream {
    /// Start microphone audio capture stream
    pub fn start_input(
        device: &Device,
        tx: mpsc::UnboundedSender<AudioPacket>,
    ) -> Result<Self> {
        let config = match device.default_input_config() {
            Ok(c) => c,
            Err(_) => {
                let mut supported = device.supported_input_configs()?;
                supported
                    .next()
                    .ok_or_else(|| anyhow!("No supported input config"))?
                    .with_max_sample_rate()
            }
        };

        let sample_rate = config.sample_rate().0;
        let channels = config.channels();
        let sample_format = config.sample_format();

        info!(
            "[Audio Stream] Starting input capture: rate={} channels={} format={:?}",
            sample_rate, channels, sample_format
        );

        let err_fn = |err| error!("[Audio Stream] Input stream error: {}", err);

        let stream = match sample_format {
            SampleFormat::F32 => {
                let tx = tx.clone();
                device.build_input_stream(
                    &config.into(),
                    move |data: &[f32], _| {
                        let _ = tx.send(AudioPacket {
                            samples: data.to_vec(),
                            sample_rate,
                            channels,
                        });
                    },
                    err_fn,
                    None,
                )?
            }
            SampleFormat::I16 => {
                let tx = tx.clone();
                device.build_input_stream(
                    &config.into(),
                    move |data: &[i16], _| {
                        let f32_samples: Vec<f32> = data
                            .iter()
                            .map(|&s| s as f32 / i16::MAX as f32)
                            .collect();
                        let _ = tx.send(AudioPacket {
                            samples: f32_samples,
                            sample_rate,
                            channels,
                        });
                    },
                    err_fn,
                    None,
                )?
            }
            _ => return Err(anyhow!("Unsupported sample format: {:?}", sample_format)),
        };

        stream.play()?;
        Ok(Self { _stream: stream })
    }

    /// Start WASAPI system loopback capture stream (captures meeting participants / remote audio)
    pub fn start_loopback(
        device: &Device,
        tx: mpsc::UnboundedSender<AudioPacket>,
    ) -> Result<Self> {
        let config = match device.default_output_config() {
            Ok(c) => c,
            Err(_) => {
                let mut supported = device.supported_output_configs()?;
                supported
                    .next()
                    .ok_or_else(|| anyhow!("No supported output config"))?
                    .with_max_sample_rate()
            }
        };

        let sample_rate = config.sample_rate().0;
        let channels = config.channels();
        let sample_format = config.sample_format();

        info!(
            "[Audio Stream] Starting WASAPI loopback capture: rate={} channels={} format={:?}",
            sample_rate, channels, sample_format
        );

        let err_fn = |err| error!("[Audio Stream] Loopback stream error: {}", err);

        // In CPAL on Windows WASAPI, calling build_input_stream on an output device initiates loopback capture
        let stream = match sample_format {
            SampleFormat::F32 => {
                let tx = tx.clone();
                device.build_input_stream(
                    &config.into(),
                    move |data: &[f32], _| {
                        let _ = tx.send(AudioPacket {
                            samples: data.to_vec(),
                            sample_rate,
                            channels,
                        });
                    },
                    err_fn,
                    None,
                )?
            }
            SampleFormat::I16 => {
                let tx = tx.clone();
                device.build_input_stream(
                    &config.into(),
                    move |data: &[i16], _| {
                        let f32_samples: Vec<f32> = data
                            .iter()
                            .map(|&s| s as f32 / i16::MAX as f32)
                            .collect();
                        let _ = tx.send(AudioPacket {
                            samples: f32_samples,
                            sample_rate,
                            channels,
                        });
                    },
                    err_fn,
                    None,
                )?
            }
            _ => return Err(anyhow!("Unsupported sample format: {:?}", sample_format)),
        };

        stream.play()?;
        Ok(Self { _stream: stream })
    }
}
