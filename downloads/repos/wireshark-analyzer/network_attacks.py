from scapy.all import rdpcap, ARP, DHCP, DNS, ICMP, TCP, UDP
from collections import defaultdict

def detect_attacks(pcap_path, gw_ip=None, trusted_dhcp=None, syn_threshold=100):
    print(f"[*] {pcap_path} taranıyor (Ağ Saldırıları)...")
    packets = rdpcap(pcap_path)
    alerts = []
    
    arp_responses = defaultdict(set)
    syn_counts = defaultdict(int)
    
    for pkt in packets:
        # ARP Spoofing / Posioning Detection
        if ARP in pkt and pkt[ARP].op == 2: # is-at (response)
            ip = pkt[ARP].psrc
            mac = pkt[ARP].hwsrc
            arp_responses[ip].add(mac)
            if len(arp_responses[ip]) > 1:
                alerts.append({'type': 'ARP Spoofing', 'severity': 'Yüksek', 'target': ip, 'desc': f'Aynı IP ({ip}) için birden fazla MAC adresi tespit edildi: {arp_responses[ip]}', 'time': pkt.time})
                
        # Rogue DHCP Detection
        if DHCP in pkt:
            for opt in pkt[DHCP].options:
                if isinstance(opt, tuple) and opt[0] == 'message-type' and opt[1] == 2: # DHCPOFFER
                    src_ip = pkt.getlayer(3).src if pkt.haslayer(3) else 'Unknown'
                    if trusted_dhcp and src_ip != trusted_dhcp:
                        alerts.append({'type': 'Sahte DHCP', 'severity': 'Yüksek', 'target': src_ip, 'desc': f'Güvenilmeyen kaynaktan DHCP Offer alındı: {src_ip}', 'time': pkt.time})
                        
        # SYN Flood Detection
        if TCP in pkt and pkt[TCP].flags == 'S':
            src_ip = pkt.getlayer(3).src if pkt.haslayer(3) else 'Unknown'
            syn_counts[src_ip] += 1
            
    for ip, count in syn_counts.items():
        if count > syn_threshold:
            alerts.append({'type': 'SYN Flood', 'severity': 'Orta', 'target': ip, 'desc': f'{ip} adresinden eşiği aşan ({count} > {syn_threshold}) SYN paketi gönderildi.', 'time': None})
            
    return alerts

if __name__ == '__main__':
    import sys
    if len(sys.argv) > 1:
        res = detect_attacks(sys.argv[1])
        for r in res:
            print(r)
