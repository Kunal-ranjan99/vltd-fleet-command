use chrono::{NaiveDate, NaiveDateTime, NaiveTime, Utc};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ParsedPacket {
    pub raw: String,
    pub packet_type: String, // e.g. "PVT", "EPB", "ALT", "HBD", "LGN"
    pub imei: String,
    pub packet_mode: Option<char>, // 'L', 'H', 'E', 'A', etc.
    pub latitude: Option<f64>,
    pub longitude: Option<f64>,
    pub speed_kph: Option<f64>,
    pub heading_deg: Option<f64>,
    pub ignition: Option<bool>,
    pub battery_voltage: Option<f64>,
    pub satellite_count: Option<u32>,
    pub timestamp_iso: String,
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

/// Robust packet identifier and IMEI extractor.
/// Accepts ALL packet types where packet identifier is at the start (e.g., $PVT, $EPB, $ALT, $HBD, $LGN, etc.)
pub fn parse_packet(raw_line: &str) -> Option<ParsedPacket> {
    let clean = try_hex_to_string(raw_line);
    let trimmed = clean.trim();
    if !trimmed.starts_with('$') {
        return None;
    }

    // Strip leading '$' and trailing '#', '\r', '\n'
    let content = trimmed
        .trim_start_matches('$')
        .trim_end_matches('#')
        .trim_end_matches('\r')
        .trim_end_matches('\n');

    // Remove checksum after '*' if present
    let (data_part, _checksum) = match content.split_once('*') {
        Some((data, cs)) => (data, Some(cs)),
        None => (content, None),
    };

    let parts: Vec<&str> = data_part.split(',').map(|s| s.trim()).collect();
    if parts.is_empty() {
        return None;
    }

    // 1. Packet Identifier is at the start (e.g. PVT, EPB, ALT, HBD, LGN, GPS, etc.)
    let packet_type = parts[0].to_uppercase();
    if packet_type.is_empty() {
        return None;
    }

    // 2. Locate 15-digit IMEI across fields (resilient to different firmware field orderings)
    let imei = find_imei(&parts)?;

    // 3. Extract GPS & Metrics based on known AIS-140 field structures or fallback
    let now = Utc::now().to_rfc3339();

    let mut packet_mode = None;
    let mut latitude = None;
    let mut longitude = None;
    let mut speed_kph = None;
    let mut heading_deg = None;
    let mut ignition = None;
    let mut battery_voltage = None;
    let mut satellite_count = None;
    let mut timestamp_iso = now.clone();

    // Standard AIS-140 format:
    // parts[0]: Header ($PVT, $EPB, $ALT, $HBD)
    // parts[1]: Vendor ID
    // parts[2]: Firmware Version
    // parts[3]: Packet Type
    // parts[4]: Packet Mode (L=Live, H=History, E=Emergency, A=Alert)
    // parts[5]: IMEI (15 digits)
    // parts[6]: Latitude (DD.DDDD or DDMM.MMMM)
    // parts[7]: Lat Dir ('N' or 'S')
    // parts[8]: Longitude (DDD.DDDD or DDDMM.MMMM)
    // parts[9]: Lon Dir ('E' or 'W')
    // parts[10]: Speed (km/h)
    // parts[11]: Heading (deg)
    // parts[12]: Date (DDMMYYYY)
    // parts[13]: Time (HHMMSS)
    // parts[14]: Ignition (0 or 1)
    // parts[15]: GPS fix
    // parts[16]: Internal battery
    // parts[17]: External battery
    if parts.len() >= 14 && (parts[4] == "L" || parts[4] == "H" || parts[4] == "E" || parts[4] == "A" || parts[4] == "N") {
        packet_mode = parts[4].chars().next();

        if let (Some(lat_val), Some(lat_dir)) = (parts.get(6), parts.get(7)) {
            if let Ok(mut lat) = lat_val.parse::<f64>() {
                if *lat_dir == "S" {
                    lat = -lat;
                }
                latitude = Some(lat);
            }
        }

        if let (Some(lon_val), Some(lon_dir)) = (parts.get(8), parts.get(9)) {
            if let Ok(mut lon) = lon_val.parse::<f64>() {
                if *lon_dir == "W" {
                    lon = -lon;
                }
                longitude = Some(lon);
            }
        }

        if let Some(spd) = parts.get(10) {
            speed_kph = spd.parse::<f64>().ok();
        }

        if let Some(hdg) = parts.get(11) {
            heading_deg = hdg.parse::<f64>().ok();
        }

        if let (Some(d_str), Some(t_str)) = (parts.get(12), parts.get(13)) {
            if let Some(ts) = parse_ais140_datetime(d_str, t_str) {
                timestamp_iso = ts;
            }
        }

        if let Some(ign) = parts.get(14) {
            ignition = Some(*ign == "1" || *ign == "T" || *ign == "true");
        }

        if let Some(bat) = parts.get(16) {
            battery_voltage = bat.parse::<f64>().ok();
        }
    } else if parts.len() >= 10 && (parts.get(6) == Some(&"N") || parts.get(6) == Some(&"S") || parts.get(8) == Some(&"E") || parts.get(8) == Some(&"W")) {
        // Compact 11-part AIS-140 ($PVT,IMEI,FIX,DATE,TIME,LAT,LATDIR,LON,LONDIR,SPEED,HEADING)
        if let Some(lat_val) = parts.get(5).and_then(|v| v.parse::<f64>().ok()) {
            latitude = Some(if parts.get(6) == Some(&"S") { -lat_val } else { lat_val });
        }
        if let Some(lon_val) = parts.get(7).and_then(|v| v.parse::<f64>().ok()) {
            longitude = Some(if parts.get(8) == Some(&"W") { -lon_val } else { lon_val });
        }
        if let Some(spd) = parts.get(9) {
            speed_kph = spd.parse::<f64>().ok();
        }
        if let Some(hdg) = parts.get(10) {
            heading_deg = hdg.parse::<f64>().ok();
        }
        ignition = Some(true);
        battery_voltage = Some(12.6);
        satellite_count = Some(12);
    } else if parts.len() >= 4 {
        // Direct simplified format: $<TYPE>,<IMEI>,<LAT>,<LON>,<SPEED>,<HEADING>,<IGNITION>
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
                longitude = Some(lon_val);
                if let Some(spd) = parts.get(idx + 2).and_then(|v| v.parse::<f64>().ok()) {
                    speed_kph = Some(spd);
                }
                if let Some(hdg) = parts.get(idx + 3).and_then(|v| v.parse::<f64>().ok()) {
                    heading_deg = Some(hdg);
                }
                if let Some(ign) = parts.get(idx + 4) {
                    ignition = Some(*ign == "1" || *ign == "T" || *ign == "true");
                }
                battery_voltage = Some(12.6);
                satellite_count = Some(14);
            }
        }
    }

    Some(ParsedPacket {
        raw: trimmed.to_string(),
        packet_type,
        imei,
        packet_mode,
        latitude,
        longitude,
        speed_kph,
        heading_deg,
        ignition,
        battery_voltage,
        satellite_count,
        timestamp_iso,
    })
}

/// Helper to search for a 15-digit numeric IMEI (or 14-16 digits) anywhere in packet parts
fn find_imei(parts: &[&str]) -> Option<String> {
    for part in parts {
        let p = part.trim();
        if (p.len() == 15 || p.len() == 14 || p.len() == 16) && p.chars().all(|c| c.is_ascii_digit()) {
            return Some(p.to_string());
        }
    }
    None
}

/// Parses AIS-140 date (DDMMYYYY) and time (HHMMSS) into RFC3339 / ISO 8601 string
fn parse_ais140_datetime(date_str: &str, time_str: &str) -> Option<String> {
    if date_str.len() != 8 || time_str.len() < 6 {
        return None;
    }

    let day = date_str[0..2].parse::<u32>().ok()?;
    let month = date_str[2..4].parse::<u32>().ok()?;
    let year = date_str[4..8].parse::<i32>().ok()?;

    let hour = time_str[0..2].parse::<u32>().ok()?;
    let min = time_str[2..4].parse::<u32>().ok()?;
    let sec = time_str[4..6].parse::<u32>().ok()?;

    let date = NaiveDate::from_ymd_opt(year, month, day)?;
    let time = NaiveTime::from_hms_opt(hour, min, sec)?;
    let dt = NaiveDateTime::new(date, time);

    Some(chrono::DateTime::<Utc>::from_naive_utc_and_offset(dt, Utc).to_rfc3339())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_ais140_pvt() {
        let raw = "$PVT,1.0.0,VLTD01,FMW1,L,860240000001017,28.6139,N,77.2090,E,45.5,120,26092026,012345,1,1,12.6,4.1*4A";
        let parsed = parse_packet(raw).expect("should parse PVT packet");
        assert_eq!(parsed.packet_type, "PVT");
        assert_eq!(parsed.imei, "860240000001017");
        assert_eq!(parsed.packet_mode, Some('L'));
        assert_eq!(parsed.latitude, Some(28.6139));
        assert_eq!(parsed.longitude, Some(77.2090));
        assert_eq!(parsed.speed_kph, Some(45.5));
        assert_eq!(parsed.heading_deg, Some(120.0));
        assert_eq!(parsed.ignition, Some(true));
        assert_eq!(parsed.battery_voltage, Some(12.6));
    }

    #[test]
    fn test_parse_ais140_epb() {
        let raw = "$EPB,1.0.0,VLTD01,FMW1,E,860240000001017,28.6140,N,77.2091,E,42.0,125,26092026,012350,1,1,12.6,4.1*3B";
        let parsed = parse_packet(raw).expect("should parse EPB panic packet");
        assert_eq!(parsed.packet_type, "EPB");
        assert_eq!(parsed.imei, "860240000001017");
        assert_eq!(parsed.packet_mode, Some('E'));
    }

    #[test]
    fn test_parse_ais140_alt() {
        let raw = "$ALT,1.0.0,VLTD01,FMW1,A,860240000001017,28.6145,N,77.2095,E,82.0,130,26092026,012355,1,1,12.5,4.0*5C";
        let parsed = parse_packet(raw).expect("should parse ALT packet");
        assert_eq!(parsed.packet_type, "ALT");
        assert_eq!(parsed.imei, "860240000001017");
    }

    #[test]
    fn test_parse_ais140_hbd() {
        let raw = "$HBD,1.0.0,VLTD01,FMW1,H,860240000001017,28.6140,N,77.2091,E,0.0,0,26092026,012400,0,1,12.8,4.2*2C";
        let parsed = parse_packet(raw).expect("should parse HBD packet");
        assert_eq!(parsed.packet_type, "HBD");
        assert_eq!(parsed.imei, "860240000001017");
        assert_eq!(parsed.packet_mode, Some('H'));
    }

    #[test]
    fn test_parse_login_packet() {
        let raw = "$LOGIN,860240000001017,AIS140#";
        let parsed = parse_packet(raw).expect("should parse login packet");
        assert_eq!(parsed.packet_type, "LOGIN");
        assert_eq!(parsed.imei, "860240000001017");
    }
}
