export const CHARACTER_CONFIGS = [
  {
    id: 'baker',
    name: 'Fırıncı',
    role: 'Parkın Neşeli Fırıncısı',
    color: '#f59e0b',
    file: 'tiny_planet_friends_3d-chibibaker-2896.glb',
    targetHeight: 2.5,
    widthScale: 1.05,
    depthScale: 1.25,
    walkSpeed: 7.2,
    runSpeed: 12.8,
    spawnOffset: [0, 0],
    ambientLines: [
      'Bugün parkta yürüyüş yapmak harika!',
      'Taze poğaça kokusu buralara kadar geliyor mu?',
      'Ağaçların gölgesi çok güzel, biraz dolaşayım.',
      'Acaba diğer arkadaşlar nerede geziniyor?',
      'Şu rampanın tepesinden manzara süper görünüyor!'
    ],
    greetings: [
      'Selam dostum! Geniş parkta yürüyüşe mi çıktın? Hava bugün şahane!',
      'Hoş geldin! Fırını kapattım, biraz parkın tadını çıkarıyorum.'
    ],
    topics: [
      {
        label: '🌳 Park nasıl, beğendin mi?',
        reply: 'Bayıldım! Hem çimenlik hem yollar hem de yüksek tepeler var. Her köşesinde keşfedecek bir şey bulunuyor.'
      },
      {
        label: '🥐 Yanında sıcak bir şeyler var mı?',
        reply: 'Keşke sepetimi getirseydim! Ama park turu bitince herkese taze kruvasan ısmarlayacağım.'
      },
      {
        label: '😄 Zombilerle aran nasıl?',
        reply: 'Memo ve Zeki aslında çok kafa dengi! İlk başta biraz korkutucu görünüyorlar ama sadece parkta yürümeyi seviyorlar.'
      }
    ]
  },
  {
    id: 'zombie1',
    name: 'Zombi Memo',
    role: 'Sakin Park Gezgini',
    color: '#22c55e',
    file: 'pixellabs-zombie-3213.glb',
    targetHeight: 2.7,
    widthScale: 1.15,
    depthScale: 2.35,
    walkSpeed: 6.4,
    runSpeed: 11.4,
    spawnOffset: [8, 5],
    ambientLines: [
      'Hava mis gibi... Yürümek iyi geliyor.',
      'Buralarda çok güzel ağaçlar varmış!',
      'Fırıncı acaba bugün ne pişirdi?',
      'Adım adım bütün parkı gezeceğim.',
      'Biraz da asfalt yoldan yürüyeyim.'
    ],
    greetings: [
      'Hey, selam! Korkma, bugün sadece parkta sakin sakin yürüyüş yapıyorum.',
      'Ooh, merhaba! Bu koca parkta sohbet edecek birini bulmak güzel oldu.'
    ],
    topics: [
      {
        label: '👋 Neler yapıyorsun buralarda?',
        reply: 'Yeni açılan bu parkı keşfediyorum. Rampalar, sandıklar, ağaçlar... Geze geze bitmiyor!'
      },
      {
        label: '🗺️ En sevdiğin yer neresi?',
        reply: 'Asfalt yolun kenarındaki çimenlikler çok ferah. Hem koşması hem yürümesi çok rahat.'
      },
      {
        label: '🎮 2. oyunda ne olacak sence?',
        reply: 'Duyduğuma göre garajda 4 tane şahane araba bekliyormuş! İkinci oyunda ortalık fena hareketlenecek.'
      }
    ]
  },
  {
    id: 'zombie2',
    name: 'Zombi Zeki',
    role: 'Parkın Meraklı Kaşifi',
    color: '#a855f7',
    file: 'pixellabs-zombie-3403.glb',
    targetHeight: 2.8,
    walkSpeed: 6.2,
    runSpeed: 11.0,
    spawnOffset: [-9, 7],
    ambientLines: [
      'Hmm, şu tepenin arkasında ne var acaba?',
      'Park gerçekten devasa, kaybolmamak lazım!',
      'Selam doğa, selam ağaçlar!',
      'Biriyle sohbet etsem fena olmazdı.',
      'Güneş tam tepede, manzara harika.'
    ],
    greetings: [
      'Selamlar gezgin! Parkın her köşesini inceliyorum, sen de bayağı gezmişsin!',
      'Merhaba! Gel biraz laflayalım, yürümekten ayaklarım yoruldu.'
    ],
    topics: [
      {
        label: '🔍 İlginç bir şey buldun mu?',
        reply: 'Etrafta bir sürü ahşap rampa, sandık ve kule gördüm! Üstlerine çıkıp etrafı izlemek çok keyifli.'
      },
      {
        label: '💬 Sohbet etmeyi seviyor musun?',
        reply: 'Hem de nasıl! İstersen aşağıdan bana kendi cümleni yaz, hemen cevap vereyim.'
      },
      {
        label: '🏃 Yarış yapalım mı?',
        reply: 'Shift tuşuna basıp koşarsan beni geçebilirsin ama ben de az hızlı değilimdir!'
      }
    ]
  }
];

export function generateContextualReply(npcConfig, userText) {
  const t = userText.toLowerCase();
  if (t.includes('merhaba') || t.includes('selam') || t.includes('slm') || t.includes('nbr') || t.includes('nasılsın')) {
    return `Selam! Çok iyiyim, ${npcConfig.name} olarak bu geniş parkta keyfim yerinde. Sen nasılsın?`;
  }
  if (t.includes('adın') || t.includes('kimsin')) {
    return `Ben ${npcConfig.name}! ${npcConfig.role} olarak bu parkta dolaşıyorum.`;
  }
  if (t.includes('park') || t.includes('harita') || t.includes('güzel')) {
    return 'Evet, bu park gerçekten kocaman ve çok canlı! İstediğimiz gibi yürüyüp gezebiliyoruz.';
  }
  if (t.includes('gel') || t.includes('takip')) {
    return 'Tabii! Yukarıdaki "Benimle parkı gez" butonuna basarsan peşinden gelirim!';
  }
  if (t.includes('yemek') || t.includes('aç') || t.includes('fırın') || t.includes('ekmek')) {
    return 'Haha, yemek deyince akla hemen Fırıncı geliyor! Park turundan sonra güzel bir mola verelim.';
  }
  if (t.includes('araba') || t.includes('yarış')) {
    return 'Arabalar şimdilik parkın dışında bekliyor, sıradaki oyunda bol bol süreriz!';
  }
  const defaults = [
    `"${userText}" dedin ha? Çok haklısın, bunu duyduğuma sevindim!`,
    `İlginç bir nokta! Bu güzel parkta böyle sohbet etmek çok keyifli.`,
    `Aynen öyle! Hadi biraz daha yürüyüp parkın diğer taraflarına bakalım.`,
    `Haha, çok güzel söyledin! İstediğin zaman gelip yine konuşabilirsin.`
  ];
  return defaults[Math.floor(Math.random() * defaults.length)];
}
