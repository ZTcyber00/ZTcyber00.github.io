import re
import base64
import urllib.parse
import zlib
from scapy.all import rdpcap, TCP, Raw, IP
from collections import defaultdict

def decode_payload(payload):
    decoded_strings = []
    # Raw
    try:
        text = payload.decode('utf-8')
        decoded_strings.append(text)
    except UnicodeDecodeError:
        try:
            text = payload.decode('latin1')
            decoded_strings.append(text)
        except:
            text = ""
    
    # URL Decode
    if text:
        url_dec = urllib.parse.unquote(text)
        if url_dec != text:
            decoded_strings.append(url_dec)
            
    # Base64
    b64_pattern = re.compile(b'(?:[A-Za-z0-9+/]{4}){2,}(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?')
    for match in b64_pattern.findall(payload):
        try:
            b64_dec = base64.b64decode(match).decode('utf-8')
            decoded_strings.append(b64_dec)
        except:
            pass
            
    # Hex
    hex_pattern = re.compile(b'(?:[0-9a-fA-F]{2}){4,}')
    for match in hex_pattern.findall(payload):
        try:
            hex_dec = bytes.fromhex(match.decode('ascii')).decode('utf-8')
            decoded_strings.append(hex_dec)
        except:
            pass
            
    return decoded_strings

def scan_pcap_for_flags(pcap_path, custom_pattern=None):
    print(f"[*] {pcap_path} taranıyor (İçerik/Flag)...")
    packets = rdpcap(pcap_path)
    streams = defaultdict(b'')
    
    # TCP Stream Reassembly (Basitleştirilmiş)
    for pkt in packets:
        if TCP in pkt and Raw in pkt:
            if IP in pkt:
                src = pkt[IP].src
                dst = pkt[IP].dst
                sport = pkt[TCP].sport
                dport = pkt[TCP].dport
                stream_id = tuple(sorted([(src, sport), (dst, dport)]))
                streams[stream_id] += pkt[Raw].load
                
    flags_found = []
    patterns = [
        r'(?i)(flag\{[^\}]+\})',
        r'(?i)(ctf\{[^\}]+\})'
    ]
    if custom_pattern:
        patterns.append(custom_pattern)
        
    for stream_id, payload in streams.items():
        # Gzip decompress attempt
        if b'\x1f\x8b\x08' in payload:
            try:
                idx = payload.find(b'\x1f\x8b\x08')
                decompressed = zlib.decompress(payload[idx:], 16+zlib.MAX_WBITS)
                payload += decompressed
            except:
                pass
                
        decoded_variants = decode_payload(payload)
        
        for variant in decoded_variants:
            for pat in patterns:
                matches = re.findall(pat, variant)
                for match in matches:
                    flag_info = {
                        'stream': f"{stream_id[0][0]}:{stream_id[0][1]} <-> {stream_id[1][0]}:{stream_id[1][1]}",
                        'match': str(match),
                        'pattern': pat
                    }
                    if flag_info not in flags_found:
                        flags_found.append(flag_info)
                        
    return flags_found

if __name__ == '__main__':
    import sys
    if len(sys.argv) > 1:
        res = scan_pcap_for_flags(sys.argv[1])
        for r in res:
            print(r)
