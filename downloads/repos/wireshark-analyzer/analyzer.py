import sys
import os
import pandas as pd
import numpy as np
import joblib
import warnings
from scapy.all import rdpcap, IP, TCP, UDP
from collections import defaultdict

warnings.filterwarnings('ignore')

# CICFlowMeter ile uyumlu özellik listesi
FEATURES = [
    'Flow Duration', 'Total Fwd Packets', 'Total Backward Packets',
    'Fwd Packets Length Total', 'Bwd Packets Length Total',
    'Fwd Packet Length Max', 'Fwd Packet Length Min', 'Fwd Packet Length Mean', 'Fwd Packet Length Std',
    'Bwd Packet Length Max', 'Bwd Packet Length Min', 'Bwd Packet Length Mean', 'Bwd Packet Length Std',
    'Flow Bytes/s', 'Flow Packets/s', 'Flow IAT Mean', 'Flow IAT Std', 'Flow IAT Max', 'Flow IAT Min',
    'FIN Flag Count', 'SYN Flag Count', 'RST Flag Count', 'PSH Flag Count', 'ACK Flag Count', 'URG Flag Count',
    'Down/Up Ratio', 'Avg Packet Size'
]

def calculate_stats(lst):
    if not lst:
        return 0.0, 0.0, 0.0, 0.0
    return float(np.max(lst)), float(np.min(lst)), float(np.mean(lst)), float(np.std(lst))

def extract_features(pcap_file):
    print(f"[*] {pcap_file} okunuyor ve akış özellikleri (CICFlowMeter formatında) çıkarılıyor...")
    try:
        packets = rdpcap(pcap_file)
    except Exception as e:
        print(f"Hata: PCAP okunamadı - {e}")
        sys.exit(1)
        
    flows = defaultdict(list)
    
    # Paketleri akışlara (Flow) ayırma (Bidirectional)
    for pkt in packets:
        if IP in pkt:
            src_ip = pkt[IP].src
            dst_ip = pkt[IP].dst
            proto = pkt[IP].proto
            src_port = 0
            dst_port = 0
            
            if TCP in pkt:
                src_port = pkt[TCP].sport
                dst_port = pkt[TCP].dport
            elif UDP in pkt:
                src_port = pkt[UDP].sport
                dst_port = pkt[UDP].dport
            else:
                continue # Sadece TCP ve UDP
                
            # İki yönlü akış tespiti (İlk gören yön 'İleri' - Fwd kabul edilir)
            key_fwd = (src_ip, dst_ip, src_port, dst_port, proto)
            key_bwd = (dst_ip, src_ip, dst_port, src_port, proto)
            
            if key_fwd in flows:
                flows[key_fwd].append(('fwd', pkt))
            elif key_bwd in flows:
                flows[key_bwd].append(('bwd', pkt))
            else:
                flows[key_fwd].append(('fwd', pkt))
                
    features_list = []
    flow_info = []
    
    for key, pkts_dir in flows.items():
        src_ip, dst_ip, src_port, dst_port, proto = key
        
        fwd_pkts = [p[1] for p in pkts_dir if p[0] == 'fwd']
        bwd_pkts = [p[1] for p in pkts_dir if p[0] == 'bwd']
        all_pkts = [p[1] for p in pkts_dir]
        
        # Zaman damgaları
        timestamps = sorted([float(p.time) for p in all_pkts])
        flow_duration_sec = timestamps[-1] - timestamps[0] if len(timestamps) > 1 else 0
        flow_duration_micro = flow_duration_sec * 1e6  # CICFlowMeter Mikrosaniye kullanır
        
        # Paket Boyutları (IP Payload + Header)
        fwd_lens = [len(p[IP]) for p in fwd_pkts]
        bwd_lens = [len(p[IP]) for p in bwd_pkts]
        all_lens = fwd_lens + bwd_lens
        
        tot_fwd_pkts = len(fwd_pkts)
        tot_bwd_pkts = len(bwd_pkts)
        fwd_len_tot = sum(fwd_lens)
        bwd_len_tot = sum(bwd_lens)
        
        f_max, f_min, f_mean, f_std = calculate_stats(fwd_lens)
        b_max, b_min, b_mean, b_std = calculate_stats(bwd_lens)
        
        flow_bytes_s = ((fwd_len_tot + bwd_len_tot) / flow_duration_sec) if flow_duration_sec > 0 else 0
        flow_pkts_s = (len(all_pkts) / flow_duration_sec) if flow_duration_sec > 0 else 0
        
        # Inter-Arrival Times (IAT)
        iats = [(timestamps[i] - timestamps[i-1]) * 1e6 for i in range(1, len(timestamps))]
        i_max, i_min, i_mean, i_std = calculate_stats(iats)
        
        # TCP Flagleri
        fin = syn = rst = psh = ack = urg = 0
        for p in all_pkts:
            if TCP in p:
                flags = p[TCP].flags
                if flags & 0x01: fin += 1
                if flags & 0x02: syn += 1
                if flags & 0x04: rst += 1
                if flags & 0x08: psh += 1
                if flags & 0x10: ack += 1
                if flags & 0x20: urg += 1
                
        down_up_ratio = (tot_bwd_pkts / tot_fwd_pkts) if tot_fwd_pkts > 0 else 0
        avg_pkt_size = np.mean(all_lens) if all_lens else 0
        
        # Exact Feature Dictionary
        feat_dict = {
            'Flow Duration': flow_duration_micro,
            'Total Fwd Packets': tot_fwd_pkts,
            'Total Backward Packets': tot_bwd_pkts,
            'Fwd Packets Length Total': fwd_len_tot,
            'Bwd Packets Length Total': bwd_len_tot,
            'Fwd Packet Length Max': f_max,
            'Fwd Packet Length Min': f_min,
            'Fwd Packet Length Mean': f_mean,
            'Fwd Packet Length Std': f_std,
            'Bwd Packet Length Max': b_max,
            'Bwd Packet Length Min': b_min,
            'Bwd Packet Length Mean': b_mean,
            'Bwd Packet Length Std': b_std,
            'Flow Bytes/s': flow_bytes_s,
            'Flow Packets/s': flow_pkts_s,
            'Flow IAT Mean': i_mean,
            'Flow IAT Std': i_std,
            'Flow IAT Max': i_max,
            'Flow IAT Min': i_min,
            'FIN Flag Count': fin,
            'SYN Flag Count': syn,
            'RST Flag Count': rst,
            'PSH Flag Count': psh,
            'ACK Flag Count': ack,
            'URG Flag Count': urg,
            'Down/Up Ratio': down_up_ratio,
            'Avg Packet Size': avg_pkt_size
        }
        features_list.append(feat_dict)
        
        flow_info.append({
            'Kaynak IP': src_ip,
            'Hedef IP': dst_ip,
            'Kaynak Port': src_port,
            'Hedef Port': dst_port,
            'Protokol': proto
        })
        
    df_features = pd.DataFrame(features_list)
    df_info = pd.DataFrame(flow_info)
    
    # Model için sütun sırasını eşitle ve eksik verileri doldur
    if not df_features.empty:
        df_features = df_features[FEATURES]  # Özellikleri sırala
        df_features.replace([np.inf, -np.inf], np.nan, inplace=True)
        df_features.fillna(0, inplace=True)
        
    return df_features, df_info

def analyze_pcap(pcap_file, model_path="/content/veri/cic_ids_rf_model.pkl"):
    if not os.path.exists(model_path):
        # Try current directory if absolute path fails
        model_path = "cic_ids_rf_model.pkl"
        if not os.path.exists(model_path):
            print(f"Hata: Model dosyası '{model_path}' bulunamadı.")
            return
            
    print(f"[*] Model yükleniyor: {model_path}")
    model_data = joblib.load(model_path)
    clf = model_data['model']
    
    df_features, df_info = extract_features(pcap_file)
    
    if df_features.empty:
        print("[!] Geçerli TCP/UDP akışı bulunamadı.")
        return
        
    print("[*] Tahminler yapılıyor...")
    predictions = clf.predict(df_features)
    probabilities = clf.predict_proba(df_features)
    max_probs = np.max(probabilities, axis=1) * 100
    
    df_info['Tahmin Sınıfı'] = predictions
    df_info['Güven Skoru (%)'] = max_probs.round(2)
    
    print("\n" + "="*70)
    print("DETAYLI AKIŞ SONUÇLARI")
    print("="*70)
    # Pandas tablo formatını konsola yazdır
    pd.set_option('display.max_rows', None)
    pd.set_option('display.width', 1000)
    print(df_info.to_string(index=False))
    
    print("\n" + "="*40)
    print("ÖZET: SINIF BAZINDA AKIŞ SAYILARI")
    print("="*40)
    summary = df_info['Tahmin Sınıfı'].value_counts().to_frame().reset_index()
    summary.columns = ['Tahmin Sınıfı', 'Akış Sayısı']
    print(summary.to_string(index=False))
    print("="*40)

if __name__ == '__main__':
    if len(sys.argv) < 2:
        print("Kullanım: python analyzer.py <dosya_yolu.pcap|pcapng>")
        sys.exit(1)
    
    pcap_path = sys.argv[1]
    analyze_pcap(pcap_path)
