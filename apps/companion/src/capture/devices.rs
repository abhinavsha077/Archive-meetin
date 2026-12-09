use anyhow::Result;
use cpal::traits::{DeviceTrait, HostTrait};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum DeviceType {
    Input,
    Output,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AudioDeviceInfo {
    pub name: String,
    pub device_type: DeviceType,
    pub is_default: bool,
}

pub fn list_audio_devices() -> Result<Vec<AudioDeviceInfo>> {
    let mut results = Vec::new();

    // Prefer WASAPI host on Windows for reliable loopback capture
    let host = match cpal::host_from_id(cpal::HostId::Wasapi) {
        Ok(h) => h,
        Err(_) => cpal::default_host(),
    };

    let default_in = host.default_input_device().and_then(|d| d.name().ok());
    let default_out = host.default_output_device().and_then(|d| d.name().ok());

    // Input devices (Microphones)
    if let Ok(devices) = host.input_devices() {
        for device in devices {
            if let Ok(name) = device.name() {
                let is_default = default_in.as_ref() == Some(&name);
                results.push(AudioDeviceInfo {
                    name,
                    device_type: DeviceType::Input,
                    is_default,
                });
            }
        }
    }

    // Output devices (for WASAPI loopback capture of meeting audio)
    if let Ok(devices) = host.output_devices() {
        for device in devices {
            if let Ok(name) = device.name() {
                let is_default = default_out.as_ref() == Some(&name);
                results.push(AudioDeviceInfo {
                    name,
                    device_type: DeviceType::Output,
                    is_default,
                });
            }
        }
    }

    Ok(results)
}
