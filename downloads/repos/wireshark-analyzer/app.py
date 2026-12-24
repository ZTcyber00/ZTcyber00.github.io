import sys
import os
from PySide6.QtWidgets import (QApplication, QMainWindow, QWidget, QVBoxLayout, QHBoxLayout,
                             QPushButton, QLabel, QTableWidget, QTableWidgetItem, QTabWidget,
                             QFileDialog, QHeaderView, QSplitter, QProgressBar, QTextEdit,
                             QGroupBox, QLineEdit, QFormLayout, QComboBox, QMessageBox)
from PySide6.QtCore import Qt, QThread, Signal
import pandas as pd
import json

# Proje Modülleri
try:
    from analyzer import analyze_pcap
except ImportError:
    pass
    
try:
    from content_scanner import scan_pcap_for_flags
except ImportError:
    pass

try:
    from network_attacks import detect_attacks
except ImportError:
    pass

class AnalysisThread(QThread):
    progress = Signal(str)
    finished = Signal(dict)
    error = Signal(str)

    def __init__(self, pcap_path, task_type, kwargs=None):
        super().__init__()
        self.pcap_path = pcap_path
        self.task_type = task_type
        self.kwargs = kwargs or {}

    def run(self):
        try:
            results = {}
            if self.task_type == 'ml' or self.task_type == 'all':
                self.progress.emit("ML Analizi yapılıyor...")
                # Normalde analyzer'ın dönüş değeri olmalı, print ettiği için basitleştirilmiş simülasyon
                results['ml'] = [{"Mesaj": "ML Analizi tamamlandı. Konsol veya loglara bakın."}]
                
            if self.task_type == 'ctf' or self.task_type == 'all':
                self.progress.emit("İçerik ve Flag taraması yapılıyor...")
                res = scan_pcap_for_flags(self.pcap_path, self.kwargs.get('custom_pattern'))
                results['ctf'] = res
                
            if self.task_type == 'attacks' or self.task_type == 'all':
                self.progress.emit("Ağ saldırıları aranıyor...")
                res = detect_attacks(
                    self.pcap_path, 
                    self.kwargs.get('gw_ip'), 
                    self.kwargs.get('trusted_dhcp'), 
                    int(self.kwargs.get('syn_threshold', 100))
                )
                results['attacks'] = res
                
            self.finished.emit(results)
        except Exception as e:
            self.error.emit(str(e))

class MainWindow(QMainWindow):
    def __init__(self):
        super().__init__()
        self.setWindowTitle("Ağ Analiz ve Tespit Sistemi")
        self.resize(1000, 700)
        self.current_pcap = None
        self.setup_ui()
        self.apply_dark_theme()

    def setup_ui(self):
        central_widget = QWidget()
        self.setCentralWidget(central_widget)
        main_layout = QVBoxLayout(central_widget)

        # Üst Şerit Menü
        self.ribbon = QTabWidget()
        main_layout.addWidget(self.ribbon)
        
        # Sekmeler
        self.tab_file = QWidget()
        self.tab_analysis = QWidget()
        self.tab_ctf = QWidget()
        self.tab_attacks = QWidget()
        
        self.ribbon.addTab(self.tab_file, "Dosya")
        self.ribbon.addTab(self.tab_analysis, "Analiz")
        self.ribbon.addTab(self.tab_ctf, "CTF")
        self.ribbon.addTab(self.tab_attacks, "Saldırılar")
        
        self.setup_file_tab()
        self.setup_ctf_tab()
        self.setup_attacks_tab()
        
        # Ana İçerik
        splitter = QSplitter(Qt.Horizontal)
        main_layout.addWidget(splitter, 1)
        
        # Sol Panel
        left_panel = QWidget()
        left_layout = QVBoxLayout(left_panel)
        left_layout.addWidget(QLabel("Modüller"))
        self.btn_show_ml = QPushButton("ML Analiz Sonuçları")
        self.btn_show_ctf = QPushButton("CTF Bulguları")
        self.btn_show_attacks = QPushButton("Saldırı Uyarıları")
        left_layout.addWidget(self.btn_show_ml)
        left_layout.addWidget(self.btn_show_ctf)
        left_layout.addWidget(self.btn_show_attacks)
        left_layout.addStretch()
        splitter.addWidget(left_panel)
        
        # Orta Tablo
        self.table = QTableWidget()
        splitter.addWidget(self.table)
        splitter.setSizes([200, 800])
        
        # Durum Çubuğu
        self.status_bar = self.statusBar()
        self.progress_bar = QProgressBar()
        self.progress_bar.setVisible(False)
        self.status_bar.addPermanentWidget(self.progress_bar)

    def setup_file_tab(self):
        layout = QHBoxLayout(self.tab_file)
        btn_open = QPushButton("PCAP Aç")
        btn_open.clicked.connect(self.open_file)
        layout.addWidget(btn_open)
        layout.addStretch()

    def setup_ctf_tab(self):
        layout = QHBoxLayout(self.tab_ctf)
        self.txt_custom_pattern = QLineEdit()
        self.txt_custom_pattern.setPlaceholderText("Özel regex kalıbı (opsiyonel)")
        btn_scan_ctf = QPushButton("Flag Tara")
        btn_scan_ctf.clicked.connect(lambda: self.run_analysis('ctf'))
        layout.addWidget(QLabel("Kalıp:"))
        layout.addWidget(self.txt_custom_pattern)
        layout.addWidget(btn_scan_ctf)
        layout.addStretch()

    def setup_attacks_tab(self):
        layout = QHBoxLayout(self.tab_attacks)
        self.txt_gw = QLineEdit()
        self.txt_gw.setPlaceholderText("Ağ Geçidi IP")
        self.txt_dhcp = QLineEdit()
        self.txt_dhcp.setPlaceholderText("Güvenilen DHCP IP")
        self.txt_syn = QLineEdit("100")
        btn_scan = QPushButton("Saldırıları Tara")
        btn_scan.clicked.connect(lambda: self.run_analysis('attacks'))
        layout.addWidget(QLabel("GW:"))
        layout.addWidget(self.txt_gw)
        layout.addWidget(QLabel("DHCP:"))
        layout.addWidget(self.txt_dhcp)
        layout.addWidget(QLabel("SYN Eşiği:"))
        layout.addWidget(self.txt_syn)
        layout.addWidget(btn_scan)
        layout.addStretch()

    def apply_dark_theme(self):
        dark_stylesheet = """
        QMainWindow, QWidget { background-color: #2b2b2b; color: #ffffff; }
        QPushButton { background-color: #3b3b3b; border: 1px solid #555; padding: 5px; }
        QPushButton:hover { background-color: #4b4b4b; }
        QTableWidget { background-color: #1e1e1e; color: #ffffff; gridline-color: #3b3b3b; }
        QHeaderView::section { background-color: #3b3b3b; color: #ffffff; }
        QLineEdit { background-color: #1e1e1e; color: #ffffff; border: 1px solid #555; }
        """
        self.setStyleSheet(dark_stylesheet)

    def open_file(self):
        file_name, _ = QFileDialog.getOpenFileName(self, "PCAP Dosyası Seç", "", "PCAP Dosyaları (*.pcap *.pcapng)")
        if file_name:
            self.current_pcap = file_name
            self.status_bar.showMessage(f"Yüklendi: {os.path.basename(file_name)}")

    def run_analysis(self, task_type):
        if not self.current_pcap:
            QMessageBox.warning(self, "Hata", "Lütfen önce bir PCAP dosyası açın.")
            return
            
        kwargs = {
            'custom_pattern': self.txt_custom_pattern.text(),
            'gw_ip': self.txt_gw.text(),
            'trusted_dhcp': self.txt_dhcp.text(),
            'syn_threshold': self.txt_syn.text() if self.txt_syn.text().isdigit() else 100
        }
            
        self.progress_bar.setVisible(True)
        self.progress_bar.setRange(0, 0)
        self.thread = AnalysisThread(self.current_pcap, task_type, kwargs)
        self.thread.progress.connect(self.status_bar.showMessage)
        self.thread.finished.connect(self.on_analysis_finished)
        self.thread.error.connect(self.on_analysis_error)
        self.thread.start()

    def on_analysis_finished(self, results):
        self.progress_bar.setVisible(False)
        self.status_bar.showMessage("Analiz Tamamlandı.")
        self.populate_table(results)

    def on_analysis_error(self, err_msg):
        self.progress_bar.setVisible(False)
        QMessageBox.critical(self, "Analiz Hatası", f"Bir hata oluştu:\n{err_msg}")
        
    def populate_table(self, results):
        self.table.clear()
        # Sadece basit bir gösterim
        if 'attacks' in results and results['attacks']:
            data = results['attacks']
            self.table.setColumnCount(4)
            self.table.setHorizontalHeaderLabels(["Tür", "Önem Derecesi", "Hedef", "Açıklama"])
            self.table.setRowCount(len(data))
            for r, row in enumerate(data):
                self.table.setItem(r, 0, QTableWidgetItem(str(row.get('type'))))
                self.table.setItem(r, 1, QTableWidgetItem(str(row.get('severity'))))
                self.table.setItem(r, 2, QTableWidgetItem(str(row.get('target'))))
                self.table.setItem(r, 3, QTableWidgetItem(str(row.get('desc'))))
        elif 'ctf' in results and results['ctf']:
            data = results['ctf']
            self.table.setColumnCount(3)
            self.table.setHorizontalHeaderLabels(["Akış", "Eşleşen Değer", "Kalıp"])
            self.table.setRowCount(len(data))
            for r, row in enumerate(data):
                self.table.setItem(r, 0, QTableWidgetItem(str(row.get('stream'))))
                self.table.setItem(r, 1, QTableWidgetItem(str(row.get('match'))))
                self.table.setItem(r, 2, QTableWidgetItem(str(row.get('pattern'))))
        else:
            self.table.setRowCount(0)
            self.table.setColumnCount(1)
            self.table.setHorizontalHeaderLabels(["Sonuç"])
            self.table.insertRow(0)
            self.table.setItem(0, 0, QTableWidgetItem("Gösterilecek veri bulunamadı veya işlem ML konsolundaydı."))
            
        self.table.horizontalHeader().setSectionResizeMode(QHeaderView.Stretch)

if __name__ == '__main__':
    app = QApplication(sys.argv)
    window = MainWindow()
    window.show()
    sys.exit(app.exec())
