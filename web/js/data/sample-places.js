// Daftar contoh yang dipakai jika data OpenStreetMap gagal dimuat atau kosong.
// Posisinya ditulis sebagai offset (meter) dari titik pusat, supaya jaraknya
// tetap masuk akal di mana pun pengguna berada. dx = ke timur, dy = ke utara.

export const SAMPLE_PLACES = Object.freeze([
  { name: "Warung Soto Pak Darmo", food: "Soto Ayam Kampung", dx: 120, dy: -80, hours: "Mo-Su 06:00-14:00", amenity: "restaurant" },
  { name: "Bakmi Ayam Gang Kelinci", food: "Bakmi Ayam Pangsit", dx: -250, dy: 160, hours: "Mo-Sa 08:00-21:00", amenity: "restaurant" },
  { name: "RM Padang Sederhana Minang", food: "Nasi Rendang Daging", dx: 380, dy: 210, hours: "Mo-Su 07:00-22:00", amenity: "restaurant" },
  { name: "Sate Madura Cak Mamat", food: "Sate Ayam Madura", dx: -90, dy: -420, hours: "Mo-Su 16:00-23:00", amenity: "fast_food" },
  { name: "Gado-Gado Bu Endang", food: "Gado-Gado Siram", dx: 520, dy: -300, hours: "Mo-Sa 09:00-16:00", amenity: "restaurant" },
  { name: "Pecel Lele Lamongan Mas Joko", food: "Pecel Lele Sambal Terasi", dx: -610, dy: 340, hours: "Mo-Su 17:00-24:00", amenity: "fast_food" },
  { name: "Bakso Urat Mas Kumis", food: "Bakso Urat Jumbo", dx: 700, dy: 520, hours: "Mo-Su 10:00-21:00", amenity: "restaurant" },
  { name: "Kedai Kopi Senja", food: "Kopi Susu Gula Aren & Roti Bakar", dx: -430, dy: -650, hours: "Mo-Su 07:00-23:00", amenity: "cafe" },
  { name: "Gudeg Yu Narni", food: "Gudeg Komplit Krecek", dx: 900, dy: -120, hours: "Mo-Su 05:00-11:00", amenity: "restaurant" },
  { name: "Martabak Bangka Asoy", food: "Martabak Manis Keju Cokelat", dx: -980, dy: 600, hours: "Mo-Su 16:00-01:00", amenity: "fast_food" },
  { name: "Rawon Setan Mbak Atun", food: "Rawon Daging Empal", dx: 1150, dy: 700, hours: "Tu-Su 10:00-22:00", amenity: "restaurant" },
  { name: "Ayam Taliwang Pak Ali", food: "Ayam Taliwang Plecing Kangkung", dx: -1150, dy: -780, hours: "Mo-Su 11:00-22:00", amenity: "restaurant" },
]);
