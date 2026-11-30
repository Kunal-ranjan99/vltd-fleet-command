use chrono::{NaiveDate, NaiveDateTime, NaiveTime, Utc};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ParsedPacket {
    pub raw: String,
    pub header: String,                   // "PVT", "EPB", "HP", "LOGIN", etc.
    pub packet_type: String,             // "NR", "EMR", "PVT", "BD", "BL", "BR", "IN", "IF", "TA", "EA10", etc.
    pub vendor_id: Option<String>,        // e.g. "TRAXINA", "1.2.0"
    pub firmware_version: Option<String>, // e.g. "4.1.01", "1.0.0"
    pub alert_id: Option<String>,         // e.g. "02"
    pub packet_mode: Option<char>,        // 'L', 'H', 'E', etc.
    pub packet_status_str: Option<String>,// "Live", "History", "Normal", "Stored", "Emergency"
    pub imei: String,
    pub vehicle_reg_no: Option<String>,   // e.g. "BR24GA1732", "DL1PC9821"
    pub gps_fix: Option<bool>,            // true (1 / 'A'), false (0 / 'V')
    pub timestamp_iso: String,            // RFC3339 / ISO-8601
    pub latitude: Option<f64>,            // signed decimal degrees e.g. 25.616653
    pub latitude_dir: Option<char>,       // 'N' or 'S'
    pub longitude: Option<f64>,           // signed decimal degrees e.g. 85.109353
    pub longitude_dir: Option<char>,      // 'E' or 'W'
    pub speed_kph: Option<f64>,           // e.g. 0.2
    pub heading_deg: Option<f64>,         // e.g. 91.11
    pub satellite_count: Option<u32>,     // e.g. 24
    pub altitude: Option<f64>,            // e.g. 23.6 (meters)
    pub pdop: Option<f64>,                // e.g. 1.0
    pub hdop: Option<f64>,                // e.g. 0.6
    pub network_operator: Option<String>, // e.g. "airtel"
    pub ignition: Option<bool>,           // e.g. false
    pub main_power_status: Option<bool>,  // true = connected, false = disconnected
    pub main_input_voltage: Option<f64>,  // e.g. 24.1 (V)
    pub battery_voltage: Option<f64>,     // e.g. 4.3 (V internal battery)
    pub emergency_status: Option<bool>,   // true = emergency button active
    pub tamper_alert: Option<char>,       // 'C' = closed, 'O' = open
    pub gsm_signal_strength: Option<u32>, // 0-31 e.g. 21
    pub mcc: Option<String>,              // "405"
    pub mnc: Option<String>,              // "52"
    pub lac: Option<String>,              // "0643"
    pub cell_id: Option<String>,          // "b05d"
    pub digital_inputs: Option<String>,   // "0000"
    pub digital_outputs: Option<String>,  // "00"
    pub frame_number: Option<String>,     // "000107"
}

/// Decodes hex string into ASCII if the raw input is represented as hex characters (e.g. "24505654...")
pub fn try_hex_to_string(input: &str) -> String {
    let trimmed = input.trim();
    if (trimmed.starts_with("24") || trimmed.starts_with("2024")) && trimmed.len() > 10 {
        if let Ok(bytes) = hex::decode(trimmed) {
            if let Ok(s) = String::from_utf8(bytes) {
                return s;
            }
        }
    }
    trimmed.to_string()
}

/// Extracts any 14-16 digit sequence from any raw text (useful for arbitrary or vendor-proprietary packets)
pub fn extract_any_imei(raw: &str) -> Option<String> {
    let mut digits = String::new();
    for ch in raw.chars() {
        if ch.is_ascii_digit() {
            digits.push(ch);
        } else {
            if digits.len() >= 14 && digits.len() <= 16 {
                return Some(digits);
            }
            digits.clear();
        }
    }
    if digits.len() >= 14 && digits.len() <= 16 {
        return Some(digits);
    }
    None
}

/// Robust packet parser adhering to the official AIS-140 / VLTD Excel Specification:
/// Handles Standard Data Packets ($PVT/NR/BD/etc.), Emergency Alerts ($EPB), Device Login, and Health Packets.
pub fn parse_packet(raw_line: &str) -> Option<ParsedPacket> {
    let clean = try_hex_to_string(raw_line);
    let trimmed = clean.trim();
    if trimmed.is_empty() {
        return None;
    }

    // Strip leading '$' or '$$' and trailing '#', '\r', '\n', '*'
    let mut content = trimmed
        .trim_start_matches('$')
        .trim_end_matches('#')
        .trim_end_matches('\r')
        .trim_end_matches('\n')
        .trim_end_matches('*');

    // Handle "$,PVT,..." where a comma follows the initial '$'
    if content.starts_with(',') {
        content = &content[1..];
    }

    // Remove checksum after '*' if present
    let (data_part, _checksum) = match content.split_once('*') {
        Some((data, cs)) => (data, Some(cs)),
        None => (content, None),
    };

    let parts: Vec<&str> = data_part.split(',').map(|s| s.trim()).collect();
    if parts.is_empty() {
        return None;
    }

    let header = parts[0].to_uppercase();
    if header.is_empty() {
        return None;
    }

    // Find 14-16 digit IMEI and its index within the packet
    let (imei_idx, imei) = find_imei_with_index(&parts)?;
    let now = Utc::now().to_rfc3339();

    let mut vendor_id = None;
    let mut firmware_version = None;
    let mut packet_type = header.clone();
    let mut alert_id = None;
    let mut packet_mode = None;
    let mut packet_status_str = None;
    let mut vehicle_reg_no = None;
    let mut gps_fix = None;
    let mut timestamp_iso = now.clone();
    let mut latitude = None;
    let mut latitude_dir = None;
    let mut longitude = None;
    let mut longitude_dir = None;
    let mut speed_kph = None;
    let mut heading_deg = None;
    let mut satellite_count = None;
    let mut altitude = None;
    let mut pdop = None;
    let mut hdop = None;
    let mut network_operator = None;
    let mut ignition = None;
    let mut main_power_status = None;
    let mut main_input_voltage = None;
    let mut battery_voltage = None;
    let mut emergency_status = None;
    let mut tamper_alert = None;
    let mut gsm_signal_strength = None;
    let mut mcc = None;
    let mut mnc = None;
    let mut lac = None;
    let mut cell_id = None;
    let digital_inputs = None;
    let digital_outputs = None;
    let mut frame_number = None;

    // Check if this is the Standard AIS-140 Data Packet format:
    // [imei, reg_no, fix, date, time, lat, lat_dir, lon, lon_dir, speed, heading, ...]
    let is_standard_ais140 = parts.len() > imei_idx + 8
        && (parts.get(imei_idx + 6) == Some(&"N") || parts.get(imei_idx + 6) == Some(&"S"))
        && (parts.get(imei_idx + 8) == Some(&"E") || parts.get(imei_idx + 8) == Some(&"W"));

    if is_standard_ais140 {
        // 1. Extract prefix metadata (Vendor, Firmware, Packet Type, Alert ID, Status)
        if imei_idx >= 6 {
            // Sample format: $PVT,TRAXINA,4.1.01,NR,02,H,IMEI...
            vendor_id = parts.get(1).map(|s| s.to_string());
            firmware_version = parts.get(2).map(|s| s.to_string());
            packet_type = parts.get(3).unwrap_or(&"NR").to_string();
            alert_id = parts.get(4).map(|s| s.to_string());
            packet_mode = parts.get(5).and_then(|s| s.chars().next());
        } else if imei_idx == 5 {
            // Format: $PVT,VENDOR,VERSION,TYPE,STATUS,IMEI...
            vendor_id = parts.get(1).map(|s| s.to_string());
            firmware_version = parts.get(2).map(|s| s.to_string());
            packet_type = parts.get(3).unwrap_or(&"NR").to_string();
            packet_mode = parts.get(4).and_then(|s| s.chars().next());
        } else if imei_idx == 4 {
            // Excel sample: $,PVT,1.2.0,NR,L,IMEI...
            vendor_id = parts.get(1).map(|s| s.to_string());
            packet_type = parts.get(2).unwrap_or(&"NR").to_string();
            packet_mode = parts.get(3).and_then(|s| s.chars().next());
        } else if imei_idx == 3 {
            vendor_id = parts.get(1).map(|s| s.to_string());
            packet_mode = parts.get(2).and_then(|s| s.chars().next());
        }

        // Map status mode to human readable text
        packet_status_str = match packet_mode {
            Some('H') | Some('h') => Some("History".to_string()),
            Some('L') | Some('l') => Some("Live".to_string()),
            Some('E') | Some('e') => Some("Emergency".to_string()),
            Some('A') | Some('a') => Some("Alert".to_string()),
            _ => Some("Normal".to_string()),
        };

        // 2. Extract vehicle registration & fix
        if let Some(reg) = parts.get(imei_idx + 1) {
            if !reg.is_empty() && *reg != "0" {
                vehicle_reg_no = Some(reg.to_string());
            }
        }
        if let Some(fix_str) = parts.get(imei_idx + 2) {
            gps_fix = Some(*fix_str == "1" || *fix_str == "A");
        }

        // 3. Extract GPS Date & Time
        if let (Some(d_str), Some(t_str)) = (parts.get(imei_idx + 3), parts.get(imei_idx + 4)) {
            if let Some(ts) = parse_ais140_datetime(d_str, t_str) {
                timestamp_iso = ts;
            }
        }

        // 4. Coordinates with Direction
        if let (Some(lat_str), Some(lat_d)) = (parts.get(imei_idx + 5), parts.get(imei_idx + 6)) {
            if let Ok(mut lat_val) = lat_str.parse::<f64>() {
                let dir_char = lat_d.chars().next().unwrap_or('N');
                if dir_char == 'S' {
                    lat_val = -lat_val;
                }
                latitude = Some(lat_val);
                latitude_dir = Some(dir_char);
            }
        }

        if let (Some(lon_str), Some(lon_d)) = (parts.get(imei_idx + 7), parts.get(imei_idx + 8)) {
            if let Ok(mut lon_val) = lon_str.parse::<f64>() {
                let dir_char = lon_d.chars().next().unwrap_or('E');
                if dir_char == 'W' {
                    lon_val = -lon_val;
                }
                longitude = Some(lon_val);
                longitude_dir = Some(dir_char);
            }
        }

        // 5. Speed & Heading
        if let Some(spd) = parts.get(imei_idx + 9) {
            speed_kph = spd.parse::<f64>().ok();
        }
        if let Some(hdg) = parts.get(imei_idx + 10) {
            heading_deg = hdg.parse::<f64>().ok();
        }

        // 6. Satellites & Altitude & DOP
        if let Some(sat) = parts.get(imei_idx + 11) {
            satellite_count = sat.parse::<u32>().ok();
        }
        if let Some(alt) = parts.get(imei_idx + 12) {
            altitude = alt.parse::<f64>().ok();
        }
        if let Some(pd) = parts.get(imei_idx + 13) {
            pdop = pd.parse::<f64>().ok();
        }
        if let Some(hd) = parts.get(imei_idx + 14) {
            hdop = hd.parse::<f64>().ok();
        }

        // 7. Network Operator
        if let Some(op) = parts.get(imei_idx + 15) {
            if !op.is_empty() {
                network_operator = Some(op.to_string());
            }
        }

        // 8. Ignition & Main Power Status
        if let Some(ign) = parts.get(imei_idx + 16) {
            ignition = Some(*ign == "1" || *ign == "T" || *ign == "true");
        }
        if let Some(mp) = parts.get(imei_idx + 17) {
            main_power_status = Some(*mp == "1");
        }

        // 9. Battery Voltages (Main input & internal battery)
        if let Some(mv) = parts.get(imei_idx + 18) {
            main_input_voltage = mv.parse::<f64>().ok();
        }
        if let Some(bv) = parts.get(imei_idx + 19) {
            battery_voltage = bv.parse::<f64>().ok();
        }

        // 10. Emergency Status & Tamper Alert
        if let Some(emg) = parts.get(imei_idx + 20) {
            emergency_status = Some(*emg == "1");
        }
        if let Some(tamp) = parts.get(imei_idx + 21) {
            tamper_alert = tamp.chars().next();
        }

        // 11. Cellular metrics (GSM Signal, MCC, MNC, LAC, Cell ID)
        if let Some(gsm) = parts.get(imei_idx + 22) {
            gsm_signal_strength = gsm.parse::<u32>().ok();
        }
        if let Some(mcc_val) = parts.get(imei_idx + 23) {
            mcc = Some(mcc_val.to_string());
        }
        if let Some(mnc_val) = parts.get(imei_idx + 24) {
            mnc = Some(mnc_val.to_string());
        }
        if let Some(lac_val) = parts.get(imei_idx + 25) {
            lac = Some(lac_val.to_string());
        }
        if let Some(cell_val) = parts.get(imei_idx + 26) {
            cell_id = Some(cell_val.to_string());
        }

        // 12. Frame sequence number (scanned towards end)
        for p in parts.iter().rev().take(4) {
            if p.len() == 6 && p.chars().all(|c| c.is_ascii_digit()) {
                frame_number = Some(p.to_string());
                break;
            }
        }
    } else if header == "EPB" || parts.get(1) == Some(&"EMR") || parts.get(1) == Some(&"SEM") {
        // Emergency Alert (Govt. format):
        // $EPB,EMR,IMEI,NM,DDMMYYYYhhmmss,A,LAT,N,LON,E,ALT,SPEED,DIST,G,REG,REPLY,*CS
        packet_type = parts.get(1).unwrap_or(&"EMR").to_string();
        packet_mode = Some('E');
        packet_status_str = parts.get(3).map(|s| {
            if *s == "NM" {
                "Normal".to_string()
            } else {
                "Stored".to_string()
            }
        });
        emergency_status = Some(true);

        if let Some(dt_str) = parts.get(4) {
            if let Some(ts) = parse_ais140_datetime(dt_str, "") {
                timestamp_iso = ts;
            }
        }

        gps_fix = parts.get(5).map(|v| *v == "A");

        if let (Some(lat_str), Some(lat_d)) = (parts.get(6), parts.get(7)) {
            if let Ok(mut lat_val) = lat_str.parse::<f64>() {
                let dir_char = lat_d.chars().next().unwrap_or('N');
                if dir_char == 'S' {
                    lat_val = -lat_val;
                }
                latitude = Some(lat_val);
                latitude_dir = Some(dir_char);
            }
        }

        if let (Some(lon_str), Some(lon_d)) = (parts.get(8), parts.get(9)) {
            if let Ok(mut lon_val) = lon_str.parse::<f64>() {
                let dir_char = lon_d.chars().next().unwrap_or('E');
                if dir_char == 'W' {
                    lon_val = -lon_val;
                }
                longitude = Some(lon_val);
                longitude_dir = Some(dir_char);
            }
        }

        if let Some(alt) = parts.get(10) {
            altitude = alt.parse::<f64>().ok();
        }
        if let Some(spd) = parts.get(11) {
            speed_kph = spd.parse::<f64>().ok();
        }
        if let Some(reg) = parts.get(14) {
            vehicle_reg_no = Some(reg.to_string());
        }
    } else {
        // Fallback for compact or alternate formats:
        // $<TYPE>,<IMEI>,<LAT>,<LON>,<SPEED>,<HEADING>,<IGNITION>
        let mut idx = 1;
        if parts.get(idx) == Some(&imei.as_str()) {
            idx += 1;
        }

        if let (Some(lat_val), Some(lon_val)) = (
            parts.get(idx).and_then(|v| v.parse::<f64>().ok()),
            parts.get(idx + 1).and_then(|v| v.parse::<f64>().ok()),
        ) {
            if lat_val >= -90.0 && lat_val <= 90.0 && lon_val >= -180.0 && lon_val <= 180.0 {
                latitude = Some(lat_val);
                latitude_dir = Some(if lat_val >= 0.0 { 'N' } else { 'S' });
                longitude = Some(lon_val);
                longitude_dir = Some(if lon_val >= 0.0 { 'E' } else { 'W' });
                if let Some(spd) = parts.get(idx + 2).and_then(|v| v.parse::<f64>().ok()) {
                    speed_kph = Some(spd);
                }
                if let Some(hdg) = parts.get(idx + 3).and_then(|v| v.parse::<f64>().ok()) {
                    heading_deg = Some(hdg);
                }
                if let Some(ign) = parts.get(idx + 4) {
                    ignition = Some(*ign == "1" || *ign == "T" || *ign == "true");
                }
            }
        }
    }

    Some(ParsedPacket {
        raw: trimmed.to_string(),
        header,
        packet_type,
        vendor_id,
        firmware_version,
        alert_id,
        packet_mode,
        packet_status_str,
        imei,
        vehicle_reg_no,
        gps_fix,
        timestamp_iso,
        latitude,
        latitude_dir,
        longitude,
        longitude_dir,
        speed_kph,
        heading_deg,
        satellite_count,
        altitude,
        pdop,
        hdop,
        network_operator,
        ignition,
        main_power_status,
        main_input_voltage,
        battery_voltage,
        emergency_status,
        tamper_alert,
        gsm_signal_strength,
        mcc,
        mnc,
        lac,
        cell_id,
        digital_inputs,
        digital_outputs,
        frame_number,
    })
}

/// Helper to search for a 14-16 digit numeric IMEI anywhere in packet parts, returning (index, imei_string)
fn find_imei_with_index(parts: &[&str]) -> Option<(usize, String)> {
    for (i, part) in parts.iter().enumerate() {
        let p = part.trim().trim_start_matches('$');
        if (p.len() == 15 || p.len() == 14 || p.len() == 16) && p.chars().all(|c| c.is_ascii_digit()) {
            return Some((i, p.to_string()));
        }
    }
    None
}

/// Parses AIS-140 date (DDMMYYYY) and time (HHMMSS) or DDMMYYYYhhmmss into RFC3339 / ISO 8601 string
fn parse_ais140_datetime(date_str: &str, time_str: &str) -> Option<String> {
    let d = date_str.trim();
    let t = time_str.trim();

    if d.len() == 8 && t.len() >= 6 {
        let day = d[0..2].parse::<u32>().ok()?;
        let month = d[2..4].parse::<u32>().ok()?;
        let year = d[4..8].parse::<i32>().ok()?;

        let hour = t[0..2].parse::<u32>().ok()?;
        let min = t[2..4].parse::<u32>().ok()?;
        let sec = t[4..6].parse::<u32>().ok()?;

        let date = NaiveDate::from_ymd_opt(year, month, day)?;
        let time = NaiveTime::from_hms_opt(hour, min, sec)?;
        let dt = NaiveDateTime::new(date, time);
        return Some(chrono::DateTime::<Utc>::from_naive_utc_and_offset(dt, Utc).to_rfc3339());
    } else if d.len() == 14 {
        let day = d[0..2].parse::<u32>().ok()?;
        let month = d[2..4].parse::<u32>().ok()?;
        let year = d[4..8].parse::<i32>().ok()?;

        let hour = d[8..10].parse::<u32>().ok()?;
        let min = d[10..12].parse::<u32>().ok()?;
        let sec = d[12..14].parse::<u32>().ok()?;

        let date = NaiveDate::from_ymd_opt(year, month, day)?;
        let time = NaiveTime::from_hms_opt(hour, min, sec)?;
        let dt = NaiveDateTime::new(date, time);
        return Some(chrono::DateTime::<Utc>::from_naive_utc_and_offset(dt, Utc).to_rfc3339());
    } else if d.contains(' ') {
        let mut split = d.split_whitespace();
        if let (Some(d_part), Some(t_part)) = (split.next(), split.next()) {
            return parse_ais140_datetime(d_part, t_part);
        }
    }

    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_user_traxina_sample_packet() {
        let raw = "$PVT,TRAXINA,4.1.01,NR,02,H,868329087775858,BR24GA1732,1,06102026,124951,25.616653,N,85.109353,E,0.2,091.11,24,023.6,01.0,00.6,airtel,0,1,24.1,4.3,0,C,21,405,52,0643,b05d,b054,643,17,178c,643,13,b059,643,11,0,0,0,0000,00,000107,2FDE*";
        let parsed = parse_packet(raw).expect("should parse TRAXINA sample packet");
        assert_eq!(parsed.header, "PVT");
        assert_eq!(parsed.vendor_id.as_deref(), Some("TRAXINA"));
        assert_eq!(parsed.firmware_version.as_deref(), Some("4.1.01"));
        assert_eq!(parsed.packet_type, "NR");
        assert_eq!(parsed.alert_id.as_deref(), Some("02"));
        assert_eq!(parsed.packet_mode, Some('H'));
        assert_eq!(parsed.packet_status_str.as_deref(), Some("History"));
        assert_eq!(parsed.imei, "868329087775858");
        assert_eq!(parsed.vehicle_reg_no.as_deref(), Some("BR24GA1732"));
        assert_eq!(parsed.gps_fix, Some(true));
        assert_eq!(parsed.latitude, Some(25.616653));
        assert_eq!(parsed.latitude_dir, Some('N'));
        assert_eq!(parsed.longitude, Some(85.109353));
        assert_eq!(parsed.longitude_dir, Some('E'));
        assert_eq!(parsed.speed_kph, Some(0.2));
        assert_eq!(parsed.heading_deg, Some(91.11));
        assert_eq!(parsed.satellite_count, Some(24));
        assert_eq!(parsed.altitude, Some(23.6));
        assert_eq!(parsed.pdop, Some(1.0));
        assert_eq!(parsed.hdop, Some(0.6));
        assert_eq!(parsed.network_operator.as_deref(), Some("airtel"));
        assert_eq!(parsed.ignition, Some(false));
        assert_eq!(parsed.main_power_status, Some(true));
        assert_eq!(parsed.main_input_voltage, Some(24.1));
        assert_eq!(parsed.battery_voltage, Some(4.3));
        assert_eq!(parsed.emergency_status, Some(false));
        assert_eq!(parsed.tamper_alert, Some('C'));
        assert_eq!(parsed.gsm_signal_strength, Some(21));
        assert_eq!(parsed.mcc.as_deref(), Some("405"));
        assert_eq!(parsed.mnc.as_deref(), Some("52"));
        assert_eq!(parsed.lac.as_deref(), Some("0643"));
        assert_eq!(parsed.cell_id.as_deref(), Some("b05d"));
    }

    #[test]
    fn test_parse_excel_standard_packet() {
        let raw = "$,PVT,1.2.0,NR,L,123456789012345,DL1PC9821,1,22072014,050656,28.758963,N,77.6277844,W,25.1,310.56,8,183.5,0.90,0.50,INA Airtel,1,1,12.5,4.2,0,C,25,404,10,00D6,CFBD,31,17F6,5A67,00,0000,0000,0001,01,000005,16*";
        let parsed = parse_packet(raw).expect("should parse Excel standard packet");
        assert_eq!(parsed.header, "PVT");
        assert_eq!(parsed.vendor_id.as_deref(), Some("1.2.0"));
        assert_eq!(parsed.packet_type, "NR");
        assert_eq!(parsed.packet_mode, Some('L'));
        assert_eq!(parsed.packet_status_str.as_deref(), Some("Live"));
        assert_eq!(parsed.imei, "123456789012345");
        assert_eq!(parsed.vehicle_reg_no.as_deref(), Some("DL1PC9821"));
        assert_eq!(parsed.gps_fix, Some(true));
        assert_eq!(parsed.latitude, Some(28.758963));
        assert_eq!(parsed.latitude_dir, Some('N'));
        assert_eq!(parsed.longitude, Some(-77.6277844));
        assert_eq!(parsed.longitude_dir, Some('W'));
        assert_eq!(parsed.speed_kph, Some(25.1));
        assert_eq!(parsed.heading_deg, Some(310.56));
        assert_eq!(parsed.satellite_count, Some(8));
        assert_eq!(parsed.altitude, Some(183.5));
        assert_eq!(parsed.pdop, Some(0.90));
        assert_eq!(parsed.hdop, Some(0.50));
        assert_eq!(parsed.network_operator.as_deref(), Some("INA Airtel"));
        assert_eq!(parsed.ignition, Some(true));
        assert_eq!(parsed.main_power_status, Some(true));
        assert_eq!(parsed.main_input_voltage, Some(12.5));
        assert_eq!(parsed.battery_voltage, Some(4.2));
    }

    #[test]
    fn test_parse_excel_emergency_packet() {
        let raw = "$EPB,EMR,861409071728332,NM,30072025145800,A,19.076000,N,72.877700,E,685.4,0.0,0.0,G,MH012345,0,*A41F2B3C";
        let parsed = parse_packet(raw).expect("should parse Emergency EPB packet");
        assert_eq!(parsed.header, "EPB");
        assert_eq!(parsed.packet_type, "EMR");
        assert_eq!(parsed.imei, "861409071728332");
        assert_eq!(parsed.packet_mode, Some('E'));
        assert_eq!(parsed.packet_status_str.as_deref(), Some("Normal"));
        assert_eq!(parsed.emergency_status, Some(true));
        assert_eq!(parsed.latitude, Some(19.076000));
        assert_eq!(parsed.longitude, Some(72.877700));
        assert_eq!(parsed.vehicle_reg_no.as_deref(), Some("MH012345"));
    }

    #[test]
    fn test_parse_login_packet() {
        let raw = "$LOGIN,860240000001017,AIS140#";
        let parsed = parse_packet(raw).expect("should parse login packet");
        assert_eq!(parsed.header, "LOGIN");
        assert_eq!(parsed.imei, "860240000001017");
    }
}
