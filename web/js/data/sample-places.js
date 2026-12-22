// Daftar contoh yang dipakai jika data OpenStreetMap gagal dimuat atau kosong.
// Posisinya ditulis sebagai offset (meter) dari titik pusat, supaya jaraknya
// tetap masuk akal di mana pun pengguna berada. dx = ke timur, dy = ke utara.
//
// Isinya makanan dari seluruh Indonesia, dari Aceh sampai Papua, dan disebar sampai
// sekitar 4,8 km supaya setiap pilihan jarak (500 m sampai 5 km) tetap beragam.
// Nama tempatnya rekaan. `region` adalah daerah asal makanannya, hanya sebagai catatan.

export const SAMPLE_PLACES = Object.freeze([
  { name: "Warung Soto Pak Darmo", food: "Soto Ayam Kampung", dx: 120, dy: -80, hours: "Mo-Su 06:00-14:00", amenity: "restaurant", region: "Jawa Timur" },
  { name: "Bakmi Ayam Gang Kelinci", food: "Bakmi Ayam Pangsit", dx: -250, dy: 160, hours: "Mo-Sa 08:00-21:00", amenity: "restaurant", region: "Jakarta" },
  { name: "Nasi Padang Uda Jon", food: "Nasi Rendang Daging", dx: 380, dy: 210, hours: "Mo-Su 07:00-22:00", amenity: "restaurant", region: "Sumatra Barat" },
  { name: "Sate Madura Cak Mamat", food: "Sate Ayam Madura", dx: -90, dy: -420, hours: "Mo-Su 16:00-23:00", amenity: "fast_food", region: "Jawa Timur" },
  { name: "Gado-Gado Bu Endang", food: "Gado-Gado Siram", dx: 520, dy: -300, hours: "Mo-Sa 09:00-16:00", amenity: "restaurant", region: "Jakarta" },
  { name: "Pecel Lele Lamongan Mas Joko", food: "Pecel Lele Sambal Terasi", dx: -610, dy: 340, hours: "Mo-Su 17:00-24:00", amenity: "fast_food", region: "Jawa Timur" },
  { name: "Bakso Urat Mas Kumis", food: "Bakso Urat Jumbo", dx: 700, dy: 520, hours: "Mo-Su 10:00-21:00", amenity: "restaurant", region: "Jawa Tengah" },
  { name: "Kedai Kopi Senja", food: "Kopi Susu Gula Aren & Roti Bakar", dx: -430, dy: -650, hours: "Mo-Su 07:00-23:00", amenity: "cafe", region: "Jakarta" },
  { name: "Gudeg Yu Narni", food: "Gudeg Komplit Krecek", dx: 900, dy: -120, hours: "Mo-Su 05:00-11:00", amenity: "restaurant", region: "Yogyakarta" },
  { name: "Martabak Bangka Asoy", food: "Martabak Manis Keju Cokelat", dx: -980, dy: 600, hours: "Mo-Su 16:00-01:00", amenity: "fast_food", region: "Bangka Belitung" },
  { name: "Rawon Mbak Sri", food: "Rawon Daging Empal", dx: 1150, dy: 700, hours: "Tu-Su 10:00-22:00", amenity: "restaurant", region: "Jawa Timur" },
  { name: "Ayam Taliwang Pak Ali", food: "Ayam Taliwang Plecing Kangkung", dx: -1150, dy: -780, hours: "Mo-Su 11:00-22:00", amenity: "restaurant", region: "Nusa Tenggara Barat" },
  { name: "Coto Makassar Daeng Sitti", food: "Coto Makassar & Ketupat", dx: -200, dy: 110, hours: "Mo-Su 07:00-17:00", amenity: "restaurant", region: "Sulawesi Selatan" },
  { name: "Soto Banjar Acil Imah", food: "Soto Banjar Perkedel", dx: -120, dy: -320, hours: "Mo-Su 06:00-15:00", amenity: "restaurant", region: "Kalimantan Selatan" },
  { name: "Ayam Betutu Bli Komang", food: "Ayam Betutu Sambal Matah", dx: 160, dy: 430, hours: "Mo-Su 10:00-22:00", amenity: "restaurant", region: "Bali" },
  { name: "Mie Aceh Bang Rizal", food: "Mie Aceh Goreng Daging", dx: -600, dy: -220, hours: "Mo-Su 16:00-02:00", amenity: "restaurant", region: "Aceh" },
  { name: "Pempek Cek Ina", food: "Pempek Kapal Selam Cuko Pedas", dx: 490, dy: -580, hours: "Mo-Su 09:00-20:00", amenity: "fast_food", region: "Sumatra Selatan" },
  { name: "Tinutuan Oma Lien", food: "Tinutuan & Nike Goreng", dx: -440, dy: 760, hours: "Mo-Sa 06:00-12:00", amenity: "restaurant", region: "Sulawesi Utara" },
  { name: "Papeda Mama Yuli", food: "Papeda Ikan Kuah Kuning", dx: 960, dy: 350, hours: "Mo-Su 10:00-20:00", amenity: "restaurant", region: "Papua" },
  { name: "Ayam Cincane Mama Ani", food: "Nasi Kuning Ayam Cincane", dx: 200, dy: -1160, hours: "Mo-Su 06:00-13:00", amenity: "restaurant", region: "Kalimantan Timur" },
  { name: "Se'i Om Yos", food: "Nasi Se'i Sapi Sambal Lu'at", dx: -1300, dy: 230, hours: "Mo-Su 10:00-21:00", amenity: "restaurant", region: "Nusa Tenggara Timur" },
  { name: "Kedai Kopi Gayo Datok", food: "Kopi Gayo Tubruk & Roti Selai Srikaya", dx: 1110, dy: 930, hours: "Mo-Su 07:00-23:00", amenity: "cafe", region: "Aceh" },
  { name: "Ikan Kuah Kuning Usi Ona", food: "Ikan Kuah Kuning & Colo-Colo", dx: -1060, dy: -1260, hours: "Mo-Su 10:00-21:00", amenity: "restaurant", region: "Maluku" },
  { name: "Kaledo Pak Rahman", food: "Kaledo Kaki Sapi", dx: 1580, dy: -920, hours: "Mo-Su 08:00-17:00", amenity: "restaurant", region: "Sulawesi Tengah" },
  { name: "Bubur Pedas Mak Long", food: "Bubur Pedas Sambas", dx: -350, dy: 1970, hours: "Mo-Su 06:00-12:00", amenity: "restaurant", region: "Kalimantan Barat" },
  { name: "Kerak Telor Bang Udin", food: "Kerak Telor Ebi", dx: -2170, dy: -380, hours: "Mo-Su 15:00-23:00", amenity: "fast_food", region: "Jakarta" },
  { name: "Es Pisang Ijo Daeng Tata", food: "Es Pisang Ijo & Pallu Butung", dx: 820, dy: -2260, hours: "Mo-Su 10:00-22:00", amenity: "cafe", region: "Sulawesi Selatan" },
  { name: "Empal Gentong Mang Darsa", food: "Empal Gentong & Sate Kambing", dx: 1300, dy: 2250, hours: "Mo-Su 08:00-20:00", amenity: "restaurant", region: "Jawa Barat" },
  { name: "Gulai Patin Uni Ros", food: "Gulai Ikan Patin Tempoyak", dx: -2180, dy: 1830, hours: "Mo-Su 10:00-20:00", amenity: "restaurant", region: "Riau & Jambi" },
  { name: "Konro Bakar Daeng Baso", food: "Konro Bakar Bumbu Kacang", dx: -1060, dy: -2910, hours: "Mo-Su 11:00-23:00", amenity: "restaurant", region: "Sulawesi Selatan" },
  { name: "Juhu Singkah Mina Ida", food: "Juhu Singkah Ikan Baung", dx: 3300, dy: -580, hours: "Mo-Sa 10:00-19:00", amenity: "restaurant", region: "Kalimantan Tengah" },
  { name: "Nasi Campur Bali Mbok Luh", food: "Nasi Campur Bali Sate Lilit", dx: 3120, dy: 1800, hours: "Mo-Su 08:00-21:00", amenity: "restaurant", region: "Bali" },
  { name: "Choi Pan A Pho", food: "Choi Pan Bengkuang Ebi", dx: -3330, dy: -1930, hours: "Mo-Su 06:00-12:00", amenity: "fast_food", region: "Kalimantan Barat" },
  { name: "Klappertaart Tante Nel", food: "Klappertaart Kenari & Kopi Susu", dx: -2050, dy: 3550, hours: "Mo-Su 09:00-21:00", amenity: "cafe", region: "Sulawesi Utara" },
  { name: "Seruit Lampung Mak Wo", food: "Seruit Ikan Bakar Sambal Terasi", dx: 2200, dy: -3810, hours: "Mo-Su 10:00-20:00", amenity: "restaurant", region: "Lampung" },
  { name: "Ikan Bakar Bang Yan", food: "Ikan Bakar Manokwari & Sagu Lempeng", dx: 820, dy: 4680, hours: "Mo-Su 11:00-22:00", amenity: "restaurant", region: "Papua Barat" },
]);
