import React, { useState, useEffect } from 'react';
import { 
   View, 
   Text, 
   StyleSheet, 
   Image, 
   TouchableOpacity,
   Alert,
   ActivityIndicator,
   ScrollView,
   Platform,
   Dimensions
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useKullanici } from '../context/KullaniciContext';
import { API_URL } from '../src/config/api';

// Platform'a göre bottom inset değeri
const BOTTOM_INSET = Platform.OS === 'ios' ? 34 : 0;
const { height } = Dimensions.get('window');

function UserProductDetailScreen({ route, navigation }) {
   // Context'ten sipariş bilgilerini kaydetmek için metodu al
   const { setSiparisDetaylari, userToken, isLoggedIn } = useKullanici();

   // Navigation ile gelen ürün ID'sini al
   const { urunId } = route.params;
   
   // Ürün bilgileri state'i
   const [urun, setUrun] = useState(null);
   const [yukleniyor, setYukleniyor] = useState(true);
   const [hata, setHata] = useState(null);
   
   // Miktar ve boyut için state'ler
   const [miktar, setMiktar] = useState(1);
   const [seciliBoyut, setSeciliBoyut] = useState('Orta Boy');
   
   // Geçici seçenekler (API çalışana kadar)
   const [secenekler, setSecenekler] = useState([
      { name: 'Orta Boy', priceModifier: 0, is_default: true },
      { name: 'Büyük Boy', priceModifier: 10, is_default: false }
   ]);

   // Ürün bilgilerini API'den çek
   useEffect(() => {
      const urunGetir = async () => {
         try {
            setYukleniyor(true);
            setHata(null);
            
            console.log(`Ürün detayları çekiliyor: ${API_URL}/api/products/${urunId}`);
            
            // Önce ürünleri çek
            const response = await fetch(`${API_URL}/api/products`);
            
            if (!response.ok) {
               throw new Error(`Ürünler alınamadı. HTTP Kodu: ${response.status}`);
            }
            
            const responseData = await response.json();
            
            if (responseData.status === "success" && Array.isArray(responseData.data)) {
               // İlgili ürünü bul
               const bulunanUrun = responseData.data.find(urun => urun.id === parseInt(urunId));
               
               if (bulunanUrun) {
                  setUrun(bulunanUrun);
                  
                  // Ürün seçenekleri varsa ayarla
                  if (bulunanUrun.options && bulunanUrun.options.length > 0) {
                     setSecenekler(bulunanUrun.options);
                     
                     // Varsayılan seçeneği bul ve seç
                     const varsayilanSecenek = bulunanUrun.options.find(opt => opt.is_default);
                     if (varsayilanSecenek) {
                        setSeciliBoyut(varsayilanSecenek.name);
                     } else {
                        setSeciliBoyut(bulunanUrun.options[0].name);
                     }
                  }
               } else {
                  throw new Error('Ürün bulunamadı');
               }
            } else {
               throw new Error('Geçersiz API yanıtı');
            }
         } catch (error) {
            console.error('Ürün detayları yüklenirken hata oluştu:', error);
            setHata(`Ürün detayları yüklenemedi: ${error.message}`);
            
            // Hata mesajını göster ama yine de devam et
            Alert.alert(
               'Uyarı',
               'Ürün detayları tam olarak yüklenemedi, bazı bilgiler sınırlı olabilir.',
               [{ text: 'Tamam' }]
            );
            
            // Ana ürün listesinden ürünü bularak geçici veri oluştur
            const tempUrun = {
               id: parseInt(urunId),
               name: "Ürün #" + urunId,
               description: "Ürün açıklaması yüklenemedi",
               base_price: 0,
               image_url: null
            };
            
            setUrun(tempUrun);
         } finally {
            setYukleniyor(false);
         }
      };
      
      urunGetir();
   }, [urunId]);

   // Seçilen seçeneğe göre fiyat hesapla
   const secilenSecenekFiyatFarki = () => {
      if (!seciliBoyut || secenekler.length === 0) return 0;
      
      const secilenSecenek = secenekler.find(opt => opt.name === seciliBoyut);
      return secilenSecenek ? (secilenSecenek.priceModifier || 0) : 0;
   };

   // Toplam fiyat hesaplama
   const toplamFiyat = () => {
      if (!urun) return "0.00";
      const birimFiyat = parseFloat(urun.base_price || 0) + secilenSecenekFiyatFarki();
      return (birimFiyat * miktar).toFixed(2);
   };

   const handleSepeteEkle = async () => {
    // Boyut seçilmemişse uyarı ver
    if (!seciliBoyut) {
      Alert.alert('Uyarı', 'Lütfen boyut seçiniz');
      return;
    }
  
    // Seçilen seçeneği bul
    const secilenSecenek = secenekler.find(opt => opt.name === seciliBoyut);
  
    // Kullanıcı giriş yapmış mı kontrol et
    if (!isLoggedIn) {
      const token = await AsyncStorage.getItem('userToken');
      if (!token) {
        Alert.alert(
          'Oturum Gerekli',
          'Sepete ürün eklemek için lütfen giriş yapın.',
          [
            { 
              text: 'Giriş Yap', 
              onPress: () => navigation.navigate('Login') 
            },
            {
              text: 'İptal',
              style: 'cancel'
            }
          ]
        );
        return;
      }
    }
  
    try {
      setYukleniyor(true);
  
      // Token'ı al
      const token = userToken || await AsyncStorage.getItem('userToken');
  
      // API'ye sepete ekleme isteği
      const response = await fetch(`${API_URL}/api/products/cart`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          product_id: urun.id,
          quantity: miktar,
          option: seciliBoyut,
          note: 'Az tuzlu olsun'  // Opsiyonel not
          // ingredients parametresini kaldır
        })
      });
  
      // Yanıtın detaylarını al
      const responseData = await response.json();
  
      if (!response.ok) {
        console.error('Sepete ekleme hatası:', {
          status: response.status,
          body: responseData
        });
  
        // Daha detaylı hata mesajı
        Alert.alert(
          'Hata', 
          responseData.details || responseData.error || 'Ürün sepete eklenemedi',
          [{ text: 'Tamam' }]
        );
        return;
      }
  
      // Context'e sipariş detayları kaydedilir
      const siparisDetaylari = {
        urunId: urun.id,
        urunAdi: urun.name,
        fiyat: parseFloat(urun.base_price),
        miktar: miktar,
        boyut: seciliBoyut,
        boyutFiyatFarki: secilenSecenek ? (secilenSecenek.priceModifier || 0) : 0,
        toplamFiyat: parseFloat(toplamFiyat())
      };
  
      // Context'e kaydet
      setSiparisDetaylari(siparisDetaylari);
  
      // Başarılı mesajı göster
      Alert.alert(
        'Başarılı',
        'Ürün sepete eklendi',
        [
          { 
            text: 'Sepete Git', 
            onPress: () => navigation.navigate('Sepet') 
          },
          {
            text: 'Alışverişe Devam',
            onPress: () => navigation.goBack()
          }
        ]
      );
    } catch (error) {
      console.error('Sepete eklerken ağ hatası:', error);
      Alert.alert(
        'Hata',
        `Bağlantı hatası: ${error.message}`,
        [{ text: 'Tamam' }]
      );
    } finally {
      setYukleniyor(false);
    }
  };

   // Yükleniyor durumunda göster
   if (yukleniyor) {
      return (
         <View style={styles.yuklemeContainer}>
            <ActivityIndicator size="large" color="#007bff" />
            <Text style={styles.yuklemeText}>Ürün detayları yükleniyor...</Text>
         </View>
      );
   }

   // Ürün bulunamazsa kontrol
   if (!urun) {
      return (
         <View style={styles.container}>
            <Text>Ürün bulunamadı</Text>
            <TouchableOpacity 
               style={styles.yenidenDeneButton}
               onPress={() => navigation.goBack()}
            >
               <Text style={styles.yenidenDeneButtonText}>Geri Dön</Text>
            </TouchableOpacity>
         </View>
      );
   }

   return (
      <View style={styles.container}>
          <ScrollView style={styles.scrollContainer} contentContainerStyle={styles.scrollContent}>
              {/* Ürün Resmi */}
              <Image 
                  source={{ 
                      uri: urun.image_url 
                          ? `${API_URL}${urun.image_url}` 
                          : 'https://www.shutterstock.com/image-photo/background-food-dishes-european-cuisine-260nw-2490284951.jpg' 
                  }} 
                  style={styles.urunResmi} 
                  resizeMode="cover"
              />
  
              {/* Ürün Adı */}
              <Text style={styles.urunAdi}>{urun.name}</Text>
  
              {/* Ürün Açıklaması */}
              <Text style={styles.urunAciklama}>{urun.description || "Ürün açıklaması bulunmamaktadır."}</Text>
  
              {/* Miktar Seçimi */}
              <View style={styles.miktarContainer}>
                  <TouchableOpacity 
                      style={styles.miktarButon}
                      onPress={() => setMiktar(Math.max(1, miktar - 1))}
                  >
                      <Text style={styles.miktarButonText}>-</Text>
                  </TouchableOpacity>
                  <Text style={styles.miktarText}>{miktar}</Text>
                  <TouchableOpacity 
                      style={styles.miktarButon}
                      onPress={() => setMiktar(miktar + 1)}
                  >
                      <Text style={styles.miktarButonText}>+</Text>
                  </TouchableOpacity>
              </View>
  
              {/* Boyut Seçimi */}
              {secenekler.length > 0 && (
                  <View style={styles.boyutContainer}>
                      <Text style={styles.boyutBaslik}>Seçenekler:</Text>
                      <View style={styles.seceneklerRow}>
                          {secenekler.map((secenek, index) => (
                              <TouchableOpacity 
                                  key={index}
                                  style={[
                                      styles.boyutSecenegi, 
                                      seciliBoyut === secenek.name && styles.seciliBoyut
                                  ]}
                                  onPress={() => setSeciliBoyut(secenek.name)}
                              >
                                  <Text style={[
                                      styles.boyutText,
                                      seciliBoyut === secenek.name && styles.seciliBoyutText
                                  ]}>
                                      {secenek.name}
                                      {secenek.priceModifier > 0 && ` (+${secenek.priceModifier} TL)`}
                                  </Text>
                              </TouchableOpacity>
                          ))}
                      </View>
                  </View>
              )}
  
              {/* Malzemeler */}
              {urun.ingredients && urun.ingredients.length > 0 && (
                  <View style={styles.malzemelerContainer}>
                      <Text style={styles.malzemelerBaslik}>İçindekiler:</Text>
                      <Text style={styles.malzemelerText}>
                          {urun.ingredients.map(ing => ing.name || ing).join(', ')}
                      </Text>
                  </View>
              )}
              
              {/* Boşluk */}
              <View style={{ height: 120 }} />
          </ScrollView>
          
          {/* Alt Kısım - Sabit pozisyonda */}
          <View style={styles.altKisimContainer}>
              <Text style={styles.fiyatText}>{toplamFiyat()} TL</Text>
              <TouchableOpacity 
                  style={styles.sepeteEkleButon}
                  onPress={handleSepeteEkle}
                  disabled={yukleniyor}
              >
                  <Text style={styles.sepeteEkleText}>
                      {yukleniyor ? 'Ekleniyor...' : 'Sepete Ekle'}
                  </Text>
              </TouchableOpacity>
          </View>
          
          {hata && (
              <View style={styles.uyariContainer}>
                  <Text style={styles.uyariText}>
                      ⚠️ Bazı bilgiler tam olarak yüklenemedi. Sınırlı içerik gösteriliyor.
                  </Text>
              </View>
          )}
      </View>
  );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#f8f8f8',
        position: 'relative'
    },
    scrollContainer: {
        flex: 1,
        width: '100%',
    },
    scrollContent: {
        paddingBottom: 120, // Alt kısım için boşluk
        alignItems: 'center'
    },
    yuklemeContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#f8f8f8',
    },
    yuklemeText: {
        marginTop: 12,
        fontSize: 16,
        color: '#666',
    },
    hataContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
        backgroundColor: '#f8f8f8',
    },
    hataText: {
        fontSize: 16,
        color: '#d32f2f',
        textAlign: 'center',
        marginBottom: 20,
    },
    yenidenDeneButton: {
        backgroundColor: '#FF6B00',
        paddingHorizontal: 20,
        paddingVertical: 10,
        borderRadius: 25,
        shadowColor: "#FF6B00",
        shadowOffset: {
            width: 0,
            height: 2,
        },
        shadowOpacity: 0.2,
        shadowRadius: 3.84,
        elevation: 3,
    },
    yenidenDeneButtonText: {
        color: 'white',
        fontWeight: 'bold',
    },
    urunResmi: {
        width: '100%',
        height: 280, // Daha büyük resim
        borderRadius: 0, // Yukarıda köşe yok
        marginBottom: 15,
    },
    urunAdi: {
        fontSize: 24,
        fontWeight: 'bold',
        marginBottom: 8,
        color: '#333333',
        textAlign: 'left',
        alignSelf: 'flex-start',
        paddingHorizontal: 15,
        width: '100%',
    },
    urunAciklama: {
        color: '#666666',
        textAlign: 'left',
        marginBottom: 20,
        fontSize: 14,
        lineHeight: 20,
        paddingHorizontal: 15,
        width: '100%',
    },
    miktarContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 25,
        backgroundColor: 'white',
        padding: 12,
        borderRadius: 15,
        shadowColor: "#000",
        shadowOffset: {
            width: 0,
            height: 1,
        },
        shadowOpacity: 0.1,
        shadowRadius: 2,
        elevation: 2,
        width: '90%',
    },
    miktarButon: {
        backgroundColor: '#f0f0f0',
        padding: 8,
        borderRadius: 25,
        width: 40,
        height: 40,
        alignItems: 'center',
        justifyContent: 'center',
    },
    miktarButonText: {
        fontSize: 20,
        color: '#333',
        fontWeight: 'bold',
    },
    miktarText: {
        fontSize: 18,
        marginHorizontal: 20,
        color: '#333',
        fontWeight: '500',
    },
    boyutBaslik: {
        fontSize: 16,
        fontWeight: 'bold',
        marginBottom: 12,
        alignSelf: 'flex-start',
        paddingHorizontal: 20,
        color: '#333333',
    },
    boyutContainer: {
        width: '100%',
        marginBottom: 25,
        paddingHorizontal: 15,
    },
    seceneklerRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'flex-start',
    },
    boyutSecenegi: {
        backgroundColor: '#f5f5f5',
        padding: 12,
        margin: 5,
        borderRadius: 12,
        minWidth: 110,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#eeeeee',
        shadowColor: "#000",
        shadowOffset: {
            width: 0,
            height: 1,
        },
        shadowOpacity: 0.1,
        shadowRadius: 1.5,
        elevation: 1,
    },
    boyutText: {
        textAlign: 'center',
        color: '#555555',
        fontWeight: '500',
    },
    seciliBoyut: {
        backgroundColor: '#FF6B00',
        borderColor: '#FF6B00',
    },
    seciliBoyutText: {
        color: 'white',
        fontWeight: 'bold',
    },
    malzemelerContainer: {
        width: '100%',
        marginBottom: 25,
        paddingHorizontal: 15,
        backgroundColor: 'white',
        padding: 15,
        borderRadius: 12,
        shadowColor: "#000",
        shadowOffset: {
            width: 0,
            height: 1,
        },
        shadowOpacity: 0.1,
        shadowRadius: 2,
        elevation: 2,
        marginHorizontal: 15,
    },
    malzemelerBaslik: {
        fontSize: 16,
        fontWeight: 'bold',
        marginBottom: 8,
        color: '#333333',
    },
    malzemelerText: {
        color: '#666666',
        lineHeight: 20,
    },
    altKisimContainer: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        position: 'absolute',
        bottom: Platform.OS === 'ios' ? 25 : 25, // Gezinme çubuğu biraz yukarıda
        left: 0,
        right: 0,
        backgroundColor: 'white',
        paddingVertical: 15,
        paddingHorizontal: 20,
        borderTopWidth: 1,
        borderTopColor: '#f0f0f0',
        shadowColor: "#000",
        shadowOffset: {
            width: 0,
            height: -3,
        },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        elevation: 5,
        zIndex: 100,
    },
    fiyatText: {
        fontSize: 24,
        fontWeight: 'bold',
        color: '#333333',
    },
    sepeteEkleButon: {
        backgroundColor: '#FF6B00',
        padding: 15,
        borderRadius: 25,
        minWidth: 160,
        alignItems: 'center',
        shadowColor: "#FF6B00",
        shadowOffset: {
            width: 0,
            height: 2,
        },
        shadowOpacity: 0.2,
        shadowRadius: 3.84,
        elevation: 3,
    },
    pasifButon: {
        backgroundColor: '#cccccc',
        shadowColor: "#999",
    },
    sepeteEkleText: {
        color: 'white',
        fontWeight: 'bold',
        fontSize: 16,
    },
    uyariContainer: {
        backgroundColor: '#FFF9C4',
        padding: 12,
        borderRadius: 10,
        marginVertical: 15,
        width: '90%',
        alignSelf: 'center',
        borderWidth: 1,
        borderColor: '#FFE082',
    },
    uyariText: {
        color: '#F57F17',
        textAlign: 'center',
        fontSize: 14,
    }
});

export default UserProductDetailScreen;