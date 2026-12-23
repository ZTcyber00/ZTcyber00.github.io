#Bu ekran bir dosya oluşturur ve içine ortalama hesaplama komutu ekler ve okur terminalde gösterir.
#Redline ile satır satır okur.
dosyam = open("OrtHesap.py" , "w")
dosyam.write("""

vize = int(input("Vize Notunuzu giriniz: "))

if vize < 0 or vize > 100:
    print("Lütfen geçerli bir sayı giriniz")
else:
    final = int(input("Final Notunuzu giriniz: "))

    if final < 0 or final > 100:
        print("Lütfen geçerli bir sayı giriniz")
    else:
    
        print("Ortalamanız hesaplandı ")
        ort = vize * 0.4 + final * 0.6
        büt = (50 - vize * 0.4 ) * 100 / 60

        if final < 50:
            print("Dersten Kaldınız ve ortalamanız bu" , ort , "Bütten almanız gereken puan : " , büt)
        else :
        
            if ort >= 50:
                print("Dersten geçtiniz ve ortalamanız bu :" , ort)
            else :
                print("Dersi Kaldınız ve ortalamınz bu :" , ort , "Bütten almanız gereken puan : " , büt)

""")
dosyam.close()  

OrtHesap = open("OrtHesap.py", "r")
for satir in OrtHesap:
    print(satir, end="")   # end="" koy çünkü satırın sonunda zaten \n var
OrtHesap.close()
