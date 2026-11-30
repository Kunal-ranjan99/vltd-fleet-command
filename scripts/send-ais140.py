#!/usr/bin/env python3
"""
AIS-140 / VLTD GPS Telemetry Sender & Live Simulator
Sends official AIS-140 standard GPS packets over TCP to the FleetCommand Rust Gateway.

Default Server: 16.4.6.23:5001
Usage Examples:
    # 1. Send single live tracking packet
    python scripts/send-ais140.py

    # 2. Continuous live GPS stream (moving vehicle on dashboard map every 3 seconds)
    python scripts/send-ais140.py --stream

    # 3. Send Emergency SOS packet ($EPB)
    python scripts/send-ais140.py --sos

    # 4. Custom vehicle, IMEI, and coordinates
    python scripts/send-ais140.py --imei 868329087775858 --vehicle DL1PC9821 --lat 28.6139 --lon 77.2090
"""

import sys
import time
import socket
import argparse
from datetime import datetime, timezone

DEFAULT_HOST = "16.4.6.23"
DEFAULT_PORT = 5001
DEFAULT_IMEI = "868329087775858"
DEFAULT_VEHICLE = "BR24GA1732"


def compute_ais140_checksum(payload: str) -> str:
    """Calculates standard 8-bit XOR checksum for AIS-140/NMEA string."""
    cs = 0
    for ch in payload:
        cs ^= ord(ch)
    return f"{cs:02X}"


def build_pvt_packet(
    imei: str,
    vehicle_no: str,
    lat: float,
    lon: float,
    speed: float,
    heading: float,
    ignition: bool,
    alert_id: str = "02",
    packet_mode: str = "L",
) -> str:
    """
    Constructs an official AIS-140 $PVT packet string.
    Format:
    $PVT,TRAXINA,4.1.01,NR,02,L,<IMEI>,<VEHICLE_NO>,1,<DDMMYYYY>,<HHMMSS>,<LAT>,N,<LON>,E,<SPEED>,<HEADING>,24,023.6,01.0,00.6,airtel,<IGN>,1,24.1,4.3,0,C,21,405,52,0643,b05d,b054,643,17,178c,643,13,b059,643,11,0,0,0,0000,00,000107,2FDE*<CS>
    """
    now = datetime.now(timezone.utc)
    date_str = now.strftime("%d%m%Y")
    time_str = now.strftime("%H%M%S")

    lat_dir = "N" if lat >= 0 else "S"
    lon_dir = "E" if lon >= 0 else "W"
    abs_lat = abs(lat)
    abs_lon = abs(lon)

    ign_str = "1" if ignition else "0"

    payload = (
        f"PVT,TRAXINA,4.1.01,NR,{alert_id},{packet_mode},{imei},{vehicle_no},1,"
        f"{date_str},{time_str},{abs_lat:.6f},{lat_dir},{abs_lon:.6f},{lon_dir},"
        f"{speed:.1f},{heading:06.2f},24,023.6,01.0,00.6,airtel,{ign_str},1,24.1,4.3,0,C,21,"
        f"405,52,0643,b05d,b054,643,17,178c,643,13,b059,643,11,0,0,0,0000,00,000107,2FDE"
    )
    cs = compute_ais140_checksum(payload)
    return f"${payload}*{cs}\r\n"


def build_emergency_packet(imei: str, vehicle_no: str, lat: float, lon: float, speed: float) -> str:
    """Constructs an official AIS-140 $EPB Emergency Panic Button packet."""
    now = datetime.now(timezone.utc)
    dt_str = now.strftime("%d%m%Y%H%M%S")
    lat_dir = "N" if lat >= 0 else "S"
    lon_dir = "E" if lon >= 0 else "W"

    payload = (
        f"EPB,EMR,{imei},NM,{dt_str},A,{abs(lat):.6f},{lat_dir},{abs(lon):.6f},{lon_dir},"
        f"{speed:.1f},0.0,0.0,G,{vehicle_no},0,"
    )
    cs = compute_ais140_checksum(payload)
    return f"${payload}*{cs}\r\n"


def send_packet(sock: socket.socket, packet_str: str) -> str:
    """Sends encoded packet to TCP server and reads the ACK response."""
    data = packet_str.encode("ascii")
    sock.sendall(data)
    sock.settimeout(5.0)
    try:
        resp = sock.recv(1024)
        return resp.decode("ascii", errors="replace").strip()
    except socket.timeout:
        return "(no response / timeout)"


def main():
    parser = argparse.ArgumentParser(description="AIS-140 Telemetry Command-Line Sender")
    parser.add_argument("--host", default=DEFAULT_HOST, help=f"Server host/IP (default: {DEFAULT_HOST})")
    parser.add_argument("--port", type=int, default=DEFAULT_PORT, help=f"Server TCP port (default: {DEFAULT_PORT})")
    parser.add_argument("--imei", default=DEFAULT_IMEI, help=f"Device 15-digit IMEI (default: {DEFAULT_IMEI})")
    parser.add_argument("--vehicle", default=DEFAULT_VEHICLE, help=f"Vehicle registration (default: {DEFAULT_VEHICLE})")
    parser.add_argument("--lat", type=float, default=25.616653, help="Latitude (default: 25.616653)")
    parser.add_argument("--lon", type=float, default=85.109353, help="Longitude (default: 85.109353)")
    parser.add_argument("--speed", type=float, default=48.5, help="Speed in km/h (default: 48.5)")
    parser.add_argument("--heading", type=float, default=90.0, help="Compass heading (0-360, default: 90.0)")
    parser.add_argument("--sos", action="store_true", help="Send Emergency SOS ($EPB) alert")
    parser.add_argument("--stream", action="store_true", help="Continuously stream live driving GPS telemetry")
    parser.add_argument("--interval", type=float, default=3.0, help="Stream interval in seconds (default: 3.0)")
    args = parser.parse_args()

    print("=" * 70)
    print("      FLEETCOMMAND AIS-140 TELEMETRY COMMAND PROMPT CLIENT          ")
    print("=" * 70)
    print(f" Target Server : {args.host}:{args.port}")
    print(f" Device IMEI   : {args.imei}")
    print(f" Vehicle No.   : {args.vehicle}")
    print("=" * 70)

    try:
        sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        sock.settimeout(10.0)
        sock.connect((args.host, args.port))
        print(f"[+] Connected to {args.host}:{args.port} successfully!\n")
    except Exception as e:
        print(f"[-] Connection failed to {args.host}:{args.port} - {e}")
        print("    Ensure AWS EC2 Security Group has inbound port 5001 open.")
        sys.exit(1)

    try:
        if args.sos:
            packet = build_emergency_packet(args.imei, args.vehicle, args.lat, args.lon, args.speed)
            print(f">> Sending Emergency SOS ($EPB) packet:")
            print(f"   {packet.strip()}")
            resp = send_packet(sock, packet)
            print(f"<< Server Response: {resp}\n")
            print("[+] Emergency packet logged. Check platform dashboard for SOS alert!")
            return

        if not args.stream:
            # Single packet transmission
            packet = build_pvt_packet(args.imei, args.vehicle, args.lat, args.lon, args.speed, args.heading, True)
            print(f">> Sending Standard AIS-140 ($PVT) packet:")
            print(f"   {packet.strip()}")
            resp = send_packet(sock, packet)
            print(f"<< Server Response: {resp}\n")
            print("[+] Successfully delivered telemetry to Rust Ingestion Gateway.")
            return

        # Continuous Live Simulation Stream
        print(f"[*] Starting live continuous vehicle simulation (Interval: {args.interval}s)...")
        print("    Press Ctrl+C to stop streaming.\n")

        curr_lat = args.lat
        curr_lon = args.lon
        curr_speed = args.speed
        curr_heading = args.heading
        packet_count = 0

        while True:
            packet_count += 1
            # Simulate real driving trajectory
            delta = (curr_speed / 3600.0) * 0.015
            import math
            rad = math.radians(curr_heading)
            curr_lat += delta * math.cos(rad)
            curr_lon += delta * math.sin(rad)
            curr_heading = (curr_heading + 2) % 360

            packet = build_pvt_packet(args.imei, args.vehicle, curr_lat, curr_lon, curr_speed, curr_heading, True)
            resp = send_packet(sock, packet)

            timestamp = datetime.now().strftime("%H:%M:%S")
            print(f"[{timestamp}] Frame #{packet_count} | Lat: {curr_lat:.6f}, Lon: {curr_lon:.6f} | Speed: {curr_speed:.1f} km/h | Server: {resp}")

            time.sleep(args.interval)

    except KeyboardInterrupt:
        print("\n[*] Stopped by user. Closing socket connection...")
    finally:
        sock.close()
        print("[+] Socket closed cleanly.")


if __name__ == "__main__":
    main()
