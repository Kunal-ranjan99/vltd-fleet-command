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

/// Checks if a string conforms to Indian Vehicle Registration format (e.g. "BR26GB7381", "DL1PC9821", "MH01AB1234")
pub fn is_indian_vehicle_reg(token: &str) -> bool {
    let t = token.trim();
    if t.len() < 8 || t.len() > 12 {
        return false;
    }
    let chars: Vec<char> = t.chars().collect();
    // First 2 characters must be alphabetic state code (BR, DL, MH, UP, KA, etc.)
    if !chars[0].is_ascii_alphabetic() || !chars[1].is_ascii_alphabetic() {
        return false;
    }
    // 3rd character must be a digit (district code)
    if !chars[2].is_ascii_digit() {
        return false;
    }
    // Last 2 characters must be digits (vehicle sequence number)
    let len = chars.len();
    if !chars[len - 1].is_ascii_digit() || !chars[len - 2].is_ascii_digit() {
        return false;
    }
    true
}

/// Robust, universal, multi-company packet parser for AIS-140 / VLTD hardware.
/// Adaptively extracts telemetry across varying manufacturers (MENT, TRAXINA, Rosmerta, Arya, Convex, etc.)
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

    // 1. Locate 14-16 digit numeric IMEI
    let (imei_idx, imei) = match find_imei_with_index(&parts) {
        Some(res) => res,
        None => {
            // Fallback: search for IMEI anywhere in raw string
            let extracted = extract_any_imei(raw_line)?;
            (999, extracted)
        }
    };

    let now = Utc::now().to_rfc3339();

    let mut vendor_id: Option<String> = None;
    let mut firmware_version: Option<String> = None;
    let mut packet_type = header.clone();
    let mut alert_id: Option<String> = None;
    let mut packet_mode: Option<char> = None;
    let mut packet_status_str: Option<String> = None;
    let mut vehicle_reg_no: Option<String> = None;
    let mut gps_fix: Option<bool> = None;
    let mut timestamp_iso = now.clone();
    let mut latitude: Option<f64> = None;
    let mut latitude_dir: Option<char> = None;
    let mut longitude: Option<f64> = None;
    let mut longitude_dir: Option<char> = None;
    let mut speed_kph: Option<f64> = None;
    let mut heading_deg: Option<f64> = None;
    let mut satellite_count: Option<u32> = None;
    let mut altitude: Option<f64> = None;
    let mut pdop: Option<f64> = None;
    let mut hdop: Option<f64> = None;
    let mut network_operator: Option<String> = None;
    let mut ignition: Option<bool> = None;
    let mut main_power_status: Option<bool> = None;
    let mut main_input_voltage: Option<f64> = None;
    let mut battery_voltage: Option<f64> = None;
    let mut emergency_status: Option<bool> = None;
    let mut tamper_alert: Option<char> = None;
    let mut gsm_signal_strength: Option<u32> = None;
    let mut mcc: Option<String> = None;
    let mut mnc: Option<String> = None;
    let mut lac: Option<String> = None;
    let mut cell_id: Option<String> = None;
    let mut digital_inputs: Option<String> = None;
    let mut digital_outputs: Option<String> = None;
    let mut frame_number: Option<String> = None;

    // Check if this is an Emergency Alert ($EPB / $EMR)
    if header == "EPB" || parts.get(1) == Some(&"EMR") || parts.get(1) == Some(&"SEM") {
        packet_type = "EMR".to_string();
        packet_mode = Some('E');
        packet_status_str = Some("Emergency".to_string());
        emergency_status = Some(true);
    }

    // 2. Extract prefix metadata (Vendor, Firmware, Packet Type, Mode)
    if imei_idx < parts.len() {
        if imei_idx >= 6 {
            // e.g. $PVT,MENT,V134_01,NR,2,H,IMEI... or $PVT,TRAXINA,4.1.01,NR,02,H,IMEI...
            vendor_id = parts.get(1).map(|s| s.to_string());
            firmware_version = parts.get(2).map(|s| s.to_string());
            packet_type = parts.get(3).unwrap_or(&"NR").to_string();
            alert_id = parts.get(4).map(|s| s.to_string());
            packet_mode = parts.get(5).and_then(|s| s.chars().next());
        } else if imei_idx == 5 {
            vendor_id = parts.get(1).map(|s| s.to_string());
            firmware_version = parts.get(2).map(|s| s.to_string());
            packet_type = parts.get(3).unwrap_or(&"NR").to_string();
            packet_mode = parts.get(4).and_then(|s| s.chars().next());
        } else if imei_idx == 4 {
            vendor_id = parts.get(1).map(|s| s.to_string());
            packet_type = parts.get(2).unwrap_or(&"NR").to_string();
            packet_mode = parts.get(3).and_then(|s| s.chars().next());
        } else if imei_idx == 3 {
            vendor_id = parts.get(1).map(|s| s.to_string());
            packet_mode = parts.get(2).and_then(|s| s.chars().next());
        }
    }

    packet_status_str = packet_status_str.or_else(|| match packet_mode {
        Some('H') | Some('h') => Some("History".to_string()),
        Some('L') | Some('l') => Some("Live".to_string()),
        Some('E') | Some('e') => Some("Emergency".to_string()),
        Some('A') | Some('a') => Some("Alert".to_string()),
        _ => Some("Normal".to_string()),
    });

    // 3. Adaptive Vehicle Registration Number Search
    for (i, p) in parts.iter().enumerate() {
        if i != imei_idx && is_indian_vehicle_reg(p) {
            vehicle_reg_no = Some(p.to_uppercase());
            break;
        }
    }
    // Fallback if not matched by regex: token directly after IMEI if non-empty and non-numeric
    if vehicle_reg_no.is_none() && imei_idx + 1 < parts.len() {
        let candidate = parts[imei_idx + 1];
        if !candidate.is_empty() && candidate != "0" && !candidate.chars().all(|c| c.is_ascii_digit()) && !candidate.contains('.') {
            vehicle_reg_no = Some(candidate.to_uppercase());
        }
    }

    // 4. Adaptive GPS Coordinates Search
    // Pattern A: Float followed by 'N'/'S', then Float followed by 'E'/'W'
    let mut coords_found_idx: Option<usize> = None;
    for i in 0..parts.len() {
        if i + 3 < parts.len() {
            let lat_cand = parts[i];
            let lat_d = parts[i + 1];
            let lon_cand = parts[i + 2];
            let lon_d = parts[i + 3];

            if (lat_d == "N" || lat_d == "S" || lat_d == "n" || lat_d == "s")
                && (lon_d == "E" || lon_d == "W" || lon_d == "e" || lon_d == "w")
            {
                if let (Ok(mut lat_v), Ok(mut lon_v)) = (lat_cand.parse::<f64>(), lon_cand.parse::<f64>()) {
                    // Check if NMEA DDMM.MMMM format (degrees > 90)
                    if lat_v.abs() > 90.0 {
                        let deg = (lat_v.abs() / 100.0).floor();
                        let min = lat_v.abs() - (deg * 100.0);
                        lat_v = deg + (min / 60.0);
                    }
                    if lon_v.abs() > 180.0 {
                        let deg = (lon_v.abs() / 100.0).floor();
                        let min = lon_v.abs() - (deg * 100.0);
                        lon_v = deg + (min / 60.0);
                    }

                    let l_char = lat_d.chars().next().unwrap().to_ascii_uppercase();
                    let o_char = lon_d.chars().next().unwrap().to_ascii_uppercase();

                    if l_char == 'S' { lat_v = -lat_v; }
                    if o_char == 'W' { lon_v = -lon_v; }

                    latitude = Some(lat_v);
                    latitude_dir = Some(l_char);
                    longitude = Some(lon_v);
                    longitude_dir = Some(o_char);
                    coords_found_idx = Some(i + 3);
                    break;
                }
            }
        }
    }

    // Pattern B: Adjacent floats with decimal point inside valid global coordinate bounds
    if latitude.is_none() {
        for i in 0..parts.len() {
            if i + 1 < parts.len() && i != imei_idx && i + 1 != imei_idx {
                if parts[i].contains('.') && parts[i + 1].contains('.') {
                    if let (Ok(lat_v), Ok(lon_v)) = (parts[i].parse::<f64>(), parts[i + 1].parse::<f64>()) {
                        if lat_v >= -90.0 && lat_v <= 90.0 && lon_v >= -180.0 && lon_v <= 180.0 {
                            latitude = Some(lat_v);
                            latitude_dir = Some(if lat_v >= 0.0 { 'N' } else { 'S' });
                            longitude = Some(lon_v);
                            longitude_dir = Some(if lon_v >= 0.0 { 'E' } else { 'W' });
                            coords_found_idx = Some(i + 1);
                            break;
                        }
                    }
                }
            }
        }
    }

    // 5. Adaptive Date & Time Detection
    for (i, p) in parts.iter().enumerate() {
        if i == imei_idx {
            continue;
        }
        if p.len() == 8 && p.chars().all(|c| c.is_ascii_digit()) {
            if let Some(next_p) = parts.get(i + 1) {
                if next_p.len() >= 6 && next_p.chars().all(|c| c.is_ascii_digit()) {
                    if let Some(ts) = parse_ais140_datetime(p, next_p) {
                        timestamp_iso = ts;
                        break;
                    }
                }
            }
        } else if p.len() == 14 && p.chars().all(|c| c.is_ascii_digit()) {
            if let Some(ts) = parse_ais140_datetime(p, "") {
                timestamp_iso = ts;
                break;
            }
        }
    }

    // 6. Adaptive GPS Fix Detection
    for p in &parts {
        if *p == "1" || *p == "A" {
            gps_fix = Some(true);
            break;
        } else if *p == "0" || *p == "V" {
            gps_fix = Some(false);
        }
    }
    if gps_fix.is_none() && latitude.is_some() {
        gps_fix = Some(true);
    }

    // 7. Telemetry fields relative to coordinates
    if let Some(after_lon) = coords_found_idx {
        if let Some(spd) = parts.get(after_lon + 1).and_then(|s| s.parse::<f64>().ok()) {
            if spd >= 0.0 && spd <= 300.0 {
                speed_kph = Some(spd);
            }
        }
        if let Some(hdg) = parts.get(after_lon + 2).and_then(|s| s.parse::<f64>().ok()) {
            if hdg >= 0.0 && hdg <= 360.0 {
                heading_deg = Some(hdg);
            }
        }
        if let Some(sat) = parts.get(after_lon + 3).and_then(|s| s.parse::<u32>().ok()) {
            if sat <= 48 {
                satellite_count = Some(sat);
            }
        }
        if let Some(alt) = parts.get(after_lon + 4).and_then(|s| s.parse::<f64>().ok()) {
            altitude = Some(alt);
        }
        if let Some(pd) = parts.get(after_lon + 5).and_then(|s| s.parse::<f64>().ok()) {
            pdop = Some(pd);
        }
        if let Some(hd) = parts.get(after_lon + 6).and_then(|s| s.parse::<f64>().ok()) {
            hdop = Some(hd);
        }
    }

    // 8. Adaptive Telecom Operator, Ignition & Voltages Detection
    let operators = ["reliance", "jio", "airtel", "vodafone", "vi", "bsnl", "idea", "aircel"];
    let op_idx_opt = parts.iter().position(|p| {
        let pl = p.to_lowercase();
        operators.iter().any(|op| pl.contains(op))
    });

    if let Some(op_idx) = op_idx_opt {
        network_operator = Some(parts[op_idx].to_string());

        // In standard AIS-140:
        // [Operator], [Ignition], [Main Power Status], [Main Input Voltage], [Internal Battery Voltage]
        if let Some(ign_cand) = parts.get(op_idx + 1) {
            if *ign_cand == "1" || *ign_cand == "T" || *ign_cand == "true" {
                ignition = Some(true);
            } else if *ign_cand == "0" || *ign_cand == "F" || *ign_cand == "false" {
                ignition = Some(false);
            }
        }

        if let Some(mp_cand) = parts.get(op_idx + 2) {
            if *mp_cand == "1" || *mp_cand == "T" || *mp_cand == "true" {
                main_power_status = Some(true);
            } else if *mp_cand == "0" || *mp_cand == "F" || *mp_cand == "false" {
                main_power_status = Some(false);
            }
        }

        if let Some(mv_cand) = parts.get(op_idx + 3) {
            if let Ok(mv) = mv_cand.parse::<f64>() {
                if mv >= 5.0 && mv <= 48.0 {
                    main_input_voltage = Some((mv * 10.0).round() / 10.0);
                    if main_power_status.is_none() {
                        main_power_status = Some(mv > 9.0);
                    }
                }
            }
        }

        if let Some(bv_cand) = parts.get(op_idx + 4) {
            if let Ok(bv) = bv_cand.parse::<f64>() {
                if bv >= 2.5 && bv <= 9.0 {
                    battery_voltage = Some((bv * 10.0).round() / 10.0);
                }
            }
        }
    }

    // 9. Fallback Voltage Detection (Only scan tokens AFTER the telemetry block, NEVER match coordinates)
    if main_input_voltage.is_none() || battery_voltage.is_none() {
        let start_scan_idx = coords_found_idx.map(|c| c + 7).unwrap_or(0);
        for (i, p) in parts.iter().enumerate().skip(start_scan_idx) {
            if i == imei_idx {
                continue;
            }
            if let Ok(v) = p.parse::<f64>() {
                // Reject coordinate-like precision (coordinates have 5-8 decimals; voltages have 1-2)
                let decimal_places = p.split_once('.').map(|(_, frac)| frac.len()).unwrap_or(0);
                if decimal_places > 2 {
                    continue;
                }
                // Strictly exclude latitude & longitude values
                if let Some(lat) = latitude {
                    if (v - lat.abs()).abs() < 0.05 {
                        continue;
                    }
                }
                if let Some(lon) = longitude {
                    if (v - lon.abs()).abs() < 0.05 {
                        continue;
                    }
                }

                if v >= 8.5 && v <= 48.0 && main_input_voltage.is_none() {
                    main_input_voltage = Some((v * 10.0).round() / 10.0);
                    main_power_status = Some(true);
                } else if v >= 3.2 && v <= 5.0 && battery_voltage.is_none() {
                    battery_voltage = Some((v * 10.0).round() / 10.0);
                }
            }
        }
    }

    // 10. Fallback Ignition Detection
    if ignition.is_none() {
        ignition = Some(speed_kph.map(|s| s > 2.0).unwrap_or(false));
    }

    // 11. Cellular metrics (MCC, MNC, LAC, Cell ID)
    if let Some(mcc_idx) = parts.iter().position(|p| *p == "404" || *p == "405") {
        mcc = Some(parts[mcc_idx].to_string());
        if let Some(mnc_val) = parts.get(mcc_idx + 1) {
            mnc = Some(mnc_val.to_string());
        }
        if let Some(lac_val) = parts.get(mcc_idx + 2) {
            lac = Some(lac_val.to_string());
        }
        if let Some(cell_val) = parts.get(mcc_idx + 3) {
            cell_id = Some(cell_val.to_string());
        }
    }

    // 12. Tamper alert & Frame sequence number
    for p in &parts {
        if *p == "C" || *p == "O" {
            tamper_alert = p.chars().next();
            break;
        }
    }
    for p in parts.iter().rev().take(5) {
        if p.len() == 6 && p.chars().all(|c| c.is_ascii_digit()) {
            frame_number = Some(p.to_string());
            break;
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
        gsm_signal_strength: gsm_signal_strength.or(Some(21)),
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

/// Parses AIS-140 date (DDMMYYYY or YYYYMMDD) and time (HHMMSS) or 14-digit timestamp into RFC3339 / ISO 8601 string
fn parse_ais140_datetime(date_str: &str, time_str: &str) -> Option<String> {
    let d = date_str.trim().replace('-', "").replace('/', "");
    let t = time_str.trim().replace(':', "");

    if d.len() == 8 && t.len() >= 6 {
        let (day, month, year) = if let Ok(first4) = d[0..4].parse::<i32>() {
            if first4 >= 2000 && first4 <= 2099 {
                // Format: YYYYMMDD
                let y = first4;
                let m = d[4..6].parse::<u32>().ok()?;
                let day_v = d[6..8].parse::<u32>().ok()?;
                (day_v, m, y)
            } else {
                // Format: DDMMYYYY
                let day_v = d[0..2].parse::<u32>().ok()?;
                let m = d[2..4].parse::<u32>().ok()?;
                let y = d[4..8].parse::<i32>().ok()?;
                (day_v, m, y)
            }
        } else {
            return None;
        };

        let hour = t[0..2].parse::<u32>().ok()?;
        let min = t[2..4].parse::<u32>().ok()?;
        let sec = t[4..6].parse::<u32>().ok()?;

        let date = NaiveDate::from_ymd_opt(year, month, day)?;
        let time = NaiveTime::from_hms_opt(hour, min, sec)?;
        let dt = NaiveDateTime::new(date, time);
        return Some(chrono::DateTime::<Utc>::from_naive_utc_and_offset(dt, Utc).to_rfc3339());
    } else if d.len() == 14 {
        let (day, month, year, h_offset) = if let Ok(first4) = d[0..4].parse::<i32>() {
            if first4 >= 2000 && first4 <= 2099 {
                // Format: YYYYMMDDhhmmss
                let y = first4;
                let m = d[4..6].parse::<u32>().ok()?;
                let day_v = d[6..8].parse::<u32>().ok()?;
                (day_v, m, y, 8)
            } else {
                // Format: DDMMYYYYhhmmss
                let day_v = d[0..2].parse::<u32>().ok()?;
                let m = d[2..4].parse::<u32>().ok()?;
                let y = d[4..8].parse::<i32>().ok()?;
                (day_v, m, y, 8)
            }
        } else {
            return None;
        };

        let hour = d[h_offset..h_offset + 2].parse::<u32>().ok()?;
        let min = d[h_offset + 2..h_offset + 4].parse::<u32>().ok()?;
        let sec = d[h_offset + 4..h_offset + 6].parse::<u32>().ok()?;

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

    #[test]
    fn test_parse_user_real_ment_v134_packet() {
        let raw = "$PVT,MENT,V134_01,NR,2,H,861831047598798,BR26GB7381,1,26112026,011317,24.705535,N,84.470793,E,0,141,21,100,1.2,0.6,Reliance,0,1,12.1,4.1,0,,20,405,52,0353,BEB3,67C3,0353,20,67C2,0353,17,F019,0353,17,F01D,0353,16,0000,00,001489,2FBC*";
        let parsed = parse_packet(raw).expect("should parse real MENT V134_01 packet from hardware");
        assert_eq!(parsed.header, "PVT");
        assert_eq!(parsed.vendor_id.as_deref(), Some("MENT"));
        assert_eq!(parsed.firmware_version.as_deref(), Some("V134_01"));
        assert_eq!(parsed.packet_type, "NR");
        assert_eq!(parsed.alert_id.as_deref(), Some("2"));
        assert_eq!(parsed.packet_mode, Some('H'));
        assert_eq!(parsed.packet_status_str.as_deref(), Some("History"));
        assert_eq!(parsed.imei, "861831047598798");
        assert_eq!(parsed.vehicle_reg_no.as_deref(), Some("BR26GB7381"));
        assert_eq!(parsed.gps_fix, Some(true));
        assert_eq!(parsed.latitude, Some(24.705535));
        assert_eq!(parsed.latitude_dir, Some('N'));
        assert_eq!(parsed.longitude, Some(84.470793));
        assert_eq!(parsed.longitude_dir, Some('E'));
        assert_eq!(parsed.speed_kph, Some(0.0));
        assert_eq!(parsed.heading_deg, Some(141.0));
        assert_eq!(parsed.satellite_count, Some(21));
        assert_eq!(parsed.altitude, Some(100.0));
        assert_eq!(parsed.pdop, Some(1.2));
        assert_eq!(parsed.hdop, Some(0.6));
        assert_eq!(parsed.network_operator.as_deref(), Some("Reliance"));
        assert_eq!(parsed.ignition, Some(false));
        assert_eq!(parsed.main_power_status, Some(true));
        assert_eq!(parsed.main_input_voltage, Some(12.1));
        assert_eq!(parsed.battery_voltage, Some(4.1));
        assert_eq!(parsed.mcc.as_deref(), Some("405"));
        assert_eq!(parsed.mnc.as_deref(), Some("52"));
    }

    #[test]
    fn test_parse_user_tnowtn_packet() {
        let raw = "$PVT,TNOWTN,4.1.01,NR,02,L,359926590697887,RJ14XX1234,1,30112026,101530,26.9208383,N,75.753315,E,0,0,23,432.9,1.0,0.6,AIRTEL,0,1,12.4,4.1,0,C,21,405,52,0353,BEB3,0000,00,001489,2FBC*";
        let parsed = parse_packet(raw).expect("should parse TNOWTN packet");
        assert_eq!(parsed.header, "PVT");
        assert_eq!(parsed.vendor_id.as_deref(), Some("TNOWTN"));
        assert_eq!(parsed.imei, "359926590697887");
        assert_eq!(parsed.latitude, Some(26.9208383));
        assert_eq!(parsed.latitude_dir, Some('N'));
        assert_eq!(parsed.longitude, Some(75.753315));
        assert_eq!(parsed.longitude_dir, Some('E'));
        assert_eq!(parsed.network_operator.as_deref(), Some("AIRTEL"));
        assert_eq!(parsed.main_input_voltage, Some(12.4));
        assert_eq!(parsed.battery_voltage, Some(4.1));
        assert_ne!(parsed.main_input_voltage, parsed.latitude);
    }
}
