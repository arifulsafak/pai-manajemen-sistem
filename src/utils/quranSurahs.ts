import type { SurahMeta } from '../types';

/**
 * Metadata resmi 114 surah Al-Qur'an (penomoran Mushaf Standar Utsmani / Kemenag RI).
 * Jumlah seluruh ayat: 6.236 ayat.
 * Tidak menyertakan teks ayat Arab atau terjemahan buatan sendiri.
 */
export const QURAN_TOTAL_SURAHS = 114;
export const QURAN_TOTAL_VERSES = 6236;

export const QURAN_SURAHS: readonly SurahMeta[] = [
  { surahNumber: 1, nameLatin: 'Al-Fatihah', totalVerses: 7, revelationPlace: 'Makkiyah', juzHint: '1' },
  { surahNumber: 2, nameLatin: 'Al-Baqarah', totalVerses: 286, revelationPlace: 'Madaniyah', juzHint: '1–3' },
  { surahNumber: 3, nameLatin: "Ali 'Imran", totalVerses: 200, revelationPlace: 'Madaniyah', juzHint: '3–4' },
  { surahNumber: 4, nameLatin: "An-Nisa'", totalVerses: 176, revelationPlace: 'Madaniyah', juzHint: '4–6' },
  { surahNumber: 5, nameLatin: "Al-Ma'idah", totalVerses: 120, revelationPlace: 'Madaniyah', juzHint: '6–7' },
  { surahNumber: 6, nameLatin: "Al-An'am", totalVerses: 165, revelationPlace: 'Makkiyah', juzHint: '7–8' },
  { surahNumber: 7, nameLatin: "Al-A'raf", totalVerses: 206, revelationPlace: 'Makkiyah', juzHint: '8–9' },
  { surahNumber: 8, nameLatin: 'Al-Anfal', totalVerses: 75, revelationPlace: 'Madaniyah', juzHint: '9–10' },
  { surahNumber: 9, nameLatin: 'At-Taubah', totalVerses: 129, revelationPlace: 'Madaniyah', juzHint: '10–11' },
  { surahNumber: 10, nameLatin: 'Yunus', totalVerses: 109, revelationPlace: 'Makkiyah', juzHint: '11' },
  { surahNumber: 11, nameLatin: 'Hud', totalVerses: 123, revelationPlace: 'Makkiyah', juzHint: '11–12' },
  { surahNumber: 12, nameLatin: 'Yusuf', totalVerses: 111, revelationPlace: 'Makkiyah', juzHint: '12–13' },
  { surahNumber: 13, nameLatin: "Ar-Ra'd", totalVerses: 43, revelationPlace: 'Madaniyah', juzHint: '13' },
  { surahNumber: 14, nameLatin: 'Ibrahim', totalVerses: 52, revelationPlace: 'Makkiyah', juzHint: '13' },
  { surahNumber: 15, nameLatin: 'Al-Hijr', totalVerses: 99, revelationPlace: 'Makkiyah', juzHint: '14' },
  { surahNumber: 16, nameLatin: 'An-Nahl', totalVerses: 128, revelationPlace: 'Makkiyah', juzHint: '14' },
  { surahNumber: 17, nameLatin: "Al-Isra'", totalVerses: 111, revelationPlace: 'Makkiyah', juzHint: '15' },
  { surahNumber: 18, nameLatin: 'Al-Kahfi', totalVerses: 110, revelationPlace: 'Makkiyah', juzHint: '15–16' },
  { surahNumber: 19, nameLatin: 'Maryam', totalVerses: 98, revelationPlace: 'Makkiyah', juzHint: '16' },
  { surahNumber: 20, nameLatin: 'Taha', totalVerses: 135, revelationPlace: 'Makkiyah', juzHint: '16' },
  { surahNumber: 21, nameLatin: "Al-Anbiya'", totalVerses: 112, revelationPlace: 'Makkiyah', juzHint: '17' },
  { surahNumber: 22, nameLatin: 'Al-Hajj', totalVerses: 78, revelationPlace: 'Madaniyah', juzHint: '17' },
  { surahNumber: 23, nameLatin: "Al-Mu'minun", totalVerses: 118, revelationPlace: 'Makkiyah', juzHint: '18' },
  { surahNumber: 24, nameLatin: 'An-Nur', totalVerses: 64, revelationPlace: 'Madaniyah', juzHint: '18' },
  { surahNumber: 25, nameLatin: 'Al-Furqan', totalVerses: 77, revelationPlace: 'Makkiyah', juzHint: '18–19' },
  { surahNumber: 26, nameLatin: "Asy-Syu'ara'", totalVerses: 227, revelationPlace: 'Makkiyah', juzHint: '19' },
  { surahNumber: 27, nameLatin: 'An-Naml', totalVerses: 93, revelationPlace: 'Makkiyah', juzHint: '19–20' },
  { surahNumber: 28, nameLatin: 'Al-Qasas', totalVerses: 88, revelationPlace: 'Makkiyah', juzHint: '20' },
  { surahNumber: 29, nameLatin: 'Al-Ankabut', totalVerses: 69, revelationPlace: 'Makkiyah', juzHint: '20–21' },
  { surahNumber: 30, nameLatin: 'Ar-Rum', totalVerses: 60, revelationPlace: 'Makkiyah', juzHint: '21' },
  { surahNumber: 31, nameLatin: 'Luqman', totalVerses: 34, revelationPlace: 'Makkiyah', juzHint: '21' },
  { surahNumber: 32, nameLatin: 'As-Sajdah', totalVerses: 30, revelationPlace: 'Makkiyah', juzHint: '21' },
  { surahNumber: 33, nameLatin: 'Al-Ahzab', totalVerses: 73, revelationPlace: 'Madaniyah', juzHint: '21–22' },
  { surahNumber: 34, nameLatin: "Saba'", totalVerses: 54, revelationPlace: 'Makkiyah', juzHint: '22' },
  { surahNumber: 35, nameLatin: 'Fatir', totalVerses: 45, revelationPlace: 'Makkiyah', juzHint: '22' },
  { surahNumber: 36, nameLatin: 'Yasin', totalVerses: 83, revelationPlace: 'Makkiyah', juzHint: '22–23' },
  { surahNumber: 37, nameLatin: 'As-Saffat', totalVerses: 182, revelationPlace: 'Makkiyah', juzHint: '23' },
  { surahNumber: 38, nameLatin: 'Sad', totalVerses: 88, revelationPlace: 'Makkiyah', juzHint: '23' },
  { surahNumber: 39, nameLatin: 'Az-Zumar', totalVerses: 75, revelationPlace: 'Makkiyah', juzHint: '23–24' },
  { surahNumber: 40, nameLatin: 'Gafir', totalVerses: 85, revelationPlace: 'Makkiyah', juzHint: '24' },
  { surahNumber: 41, nameLatin: 'Fussilat', totalVerses: 54, revelationPlace: 'Makkiyah', juzHint: '24–25' },
  { surahNumber: 42, nameLatin: 'Asy-Syura', totalVerses: 53, revelationPlace: 'Makkiyah', juzHint: '25' },
  { surahNumber: 43, nameLatin: 'Az-Zukhruf', totalVerses: 89, revelationPlace: 'Makkiyah', juzHint: '25' },
  { surahNumber: 44, nameLatin: 'Ad-Dukhan', totalVerses: 59, revelationPlace: 'Makkiyah', juzHint: '25' },
  { surahNumber: 45, nameLatin: 'Al-Jasiyah', totalVerses: 37, revelationPlace: 'Makkiyah', juzHint: '25' },
  { surahNumber: 46, nameLatin: 'Al-Ahqaf', totalVerses: 35, revelationPlace: 'Makkiyah', juzHint: '26' },
  { surahNumber: 47, nameLatin: 'Muhammad', totalVerses: 38, revelationPlace: 'Madaniyah', juzHint: '26' },
  { surahNumber: 48, nameLatin: 'Al-Fath', totalVerses: 29, revelationPlace: 'Madaniyah', juzHint: '26' },
  { surahNumber: 49, nameLatin: 'Al-Hujurat', totalVerses: 18, revelationPlace: 'Madaniyah', juzHint: '26' },
  { surahNumber: 50, nameLatin: 'Qaf', totalVerses: 45, revelationPlace: 'Makkiyah', juzHint: '26' },
  { surahNumber: 51, nameLatin: 'Az-Zariyat', totalVerses: 60, revelationPlace: 'Makkiyah', juzHint: '26–27' },
  { surahNumber: 52, nameLatin: 'At-Tur', totalVerses: 49, revelationPlace: 'Makkiyah', juzHint: '27' },
  { surahNumber: 53, nameLatin: 'An-Najm', totalVerses: 62, revelationPlace: 'Makkiyah', juzHint: '27' },
  { surahNumber: 54, nameLatin: 'Al-Qamar', totalVerses: 55, revelationPlace: 'Makkiyah', juzHint: '27' },
  { surahNumber: 55, nameLatin: 'Ar-Rahman', totalVerses: 78, revelationPlace: 'Madaniyah', juzHint: '27' },
  { surahNumber: 56, nameLatin: "Al-Waqi'ah", totalVerses: 96, revelationPlace: 'Makkiyah', juzHint: '27' },
  { surahNumber: 57, nameLatin: 'Al-Hadid', totalVerses: 29, revelationPlace: 'Madaniyah', juzHint: '27' },
  { surahNumber: 58, nameLatin: 'Al-Mujadalah', totalVerses: 22, revelationPlace: 'Madaniyah', juzHint: '28' },
  { surahNumber: 59, nameLatin: 'Al-Hasyr', totalVerses: 24, revelationPlace: 'Madaniyah', juzHint: '28' },
  { surahNumber: 60, nameLatin: 'Al-Mumtahanah', totalVerses: 13, revelationPlace: 'Madaniyah', juzHint: '28' },
  { surahNumber: 61, nameLatin: 'As-Saff', totalVerses: 14, revelationPlace: 'Madaniyah', juzHint: '28' },
  { surahNumber: 62, nameLatin: "Al-Jumu'ah", totalVerses: 11, revelationPlace: 'Madaniyah', juzHint: '28' },
  { surahNumber: 63, nameLatin: 'Al-Munafiqun', totalVerses: 11, revelationPlace: 'Madaniyah', juzHint: '28' },
  { surahNumber: 64, nameLatin: 'At-Tagabun', totalVerses: 18, revelationPlace: 'Madaniyah', juzHint: '28' },
  { surahNumber: 65, nameLatin: 'At-Talaq', totalVerses: 12, revelationPlace: 'Madaniyah', juzHint: '28' },
  { surahNumber: 66, nameLatin: 'At-Tahrim', totalVerses: 12, revelationPlace: 'Madaniyah', juzHint: '28' },
  { surahNumber: 67, nameLatin: 'Al-Mulk', totalVerses: 30, revelationPlace: 'Makkiyah', juzHint: '29' },
  { surahNumber: 68, nameLatin: 'Al-Qalam', totalVerses: 52, revelationPlace: 'Makkiyah', juzHint: '29' },
  { surahNumber: 69, nameLatin: 'Al-Haqqah', totalVerses: 52, revelationPlace: 'Makkiyah', juzHint: '29' },
  { surahNumber: 70, nameLatin: "Al-Ma'arij", totalVerses: 44, revelationPlace: 'Makkiyah', juzHint: '29' },
  { surahNumber: 71, nameLatin: 'Nuh', totalVerses: 28, revelationPlace: 'Makkiyah', juzHint: '29' },
  { surahNumber: 72, nameLatin: 'Al-Jinn', totalVerses: 28, revelationPlace: 'Makkiyah', juzHint: '29' },
  { surahNumber: 73, nameLatin: 'Al-Muzzammil', totalVerses: 20, revelationPlace: 'Makkiyah', juzHint: '29' },
  { surahNumber: 74, nameLatin: 'Al-Muddassir', totalVerses: 56, revelationPlace: 'Makkiyah', juzHint: '29' },
  { surahNumber: 75, nameLatin: 'Al-Qiyamah', totalVerses: 40, revelationPlace: 'Makkiyah', juzHint: '29' },
  { surahNumber: 76, nameLatin: 'Al-Insan', totalVerses: 31, revelationPlace: 'Madaniyah', juzHint: '29' },
  { surahNumber: 77, nameLatin: 'Al-Mursalat', totalVerses: 50, revelationPlace: 'Makkiyah', juzHint: '29' },
  { surahNumber: 78, nameLatin: "An-Naba'", totalVerses: 40, revelationPlace: 'Makkiyah', juzHint: '30' },
  { surahNumber: 79, nameLatin: "An-Nazi'at", totalVerses: 46, revelationPlace: 'Makkiyah', juzHint: '30' },
  { surahNumber: 80, nameLatin: "'Abasa", totalVerses: 42, revelationPlace: 'Makkiyah', juzHint: '30' },
  { surahNumber: 81, nameLatin: 'At-Takwir', totalVerses: 29, revelationPlace: 'Makkiyah', juzHint: '30' },
  { surahNumber: 82, nameLatin: 'Al-Infitar', totalVerses: 19, revelationPlace: 'Makkiyah', juzHint: '30' },
  { surahNumber: 83, nameLatin: 'Al-Mutaffifin', totalVerses: 36, revelationPlace: 'Makkiyah', juzHint: '30' },
  { surahNumber: 84, nameLatin: 'Al-Insyiqaq', totalVerses: 25, revelationPlace: 'Makkiyah', juzHint: '30' },
  { surahNumber: 85, nameLatin: 'Al-Buruj', totalVerses: 22, revelationPlace: 'Makkiyah', juzHint: '30' },
  { surahNumber: 86, nameLatin: 'At-Tariq', totalVerses: 17, revelationPlace: 'Makkiyah', juzHint: '30' },
  { surahNumber: 87, nameLatin: "Al-A'la", totalVerses: 19, revelationPlace: 'Makkiyah', juzHint: '30' },
  { surahNumber: 88, nameLatin: 'Al-Gasyiyah', totalVerses: 26, revelationPlace: 'Makkiyah', juzHint: '30' },
  { surahNumber: 89, nameLatin: 'Al-Fajr', totalVerses: 30, revelationPlace: 'Makkiyah', juzHint: '30' },
  { surahNumber: 90, nameLatin: 'Al-Balad', totalVerses: 20, revelationPlace: 'Makkiyah', juzHint: '30' },
  { surahNumber: 91, nameLatin: 'Asy-Syams', totalVerses: 15, revelationPlace: 'Makkiyah', juzHint: '30' },
  { surahNumber: 92, nameLatin: 'Al-Lail', totalVerses: 21, revelationPlace: 'Makkiyah', juzHint: '30' },
  { surahNumber: 93, nameLatin: 'Ad-Duha', totalVerses: 11, revelationPlace: 'Makkiyah', juzHint: '30' },
  { surahNumber: 94, nameLatin: 'Asy-Syarh', totalVerses: 8, revelationPlace: 'Makkiyah', juzHint: '30' },
  { surahNumber: 95, nameLatin: 'At-Tin', totalVerses: 8, revelationPlace: 'Makkiyah', juzHint: '30' },
  { surahNumber: 96, nameLatin: "Al-'Alaq", totalVerses: 19, revelationPlace: 'Makkiyah', juzHint: '30' },
  { surahNumber: 97, nameLatin: 'Al-Qadr', totalVerses: 5, revelationPlace: 'Makkiyah', juzHint: '30' },
  { surahNumber: 98, nameLatin: 'Al-Bayyinah', totalVerses: 8, revelationPlace: 'Madaniyah', juzHint: '30' },
  { surahNumber: 99, nameLatin: 'Az-Zalzalah', totalVerses: 8, revelationPlace: 'Madaniyah', juzHint: '30' },
  { surahNumber: 100, nameLatin: "Al-'Adiyat", totalVerses: 11, revelationPlace: 'Makkiyah', juzHint: '30' },
  { surahNumber: 101, nameLatin: "Al-Qari'ah", totalVerses: 11, revelationPlace: 'Makkiyah', juzHint: '30' },
  { surahNumber: 102, nameLatin: 'At-Takasur', totalVerses: 8, revelationPlace: 'Makkiyah', juzHint: '30' },
  { surahNumber: 103, nameLatin: "Al-'Asr", totalVerses: 3, revelationPlace: 'Makkiyah', juzHint: '30' },
  { surahNumber: 104, nameLatin: 'Al-Humazah', totalVerses: 9, revelationPlace: 'Makkiyah', juzHint: '30' },
  { surahNumber: 105, nameLatin: 'Al-Fil', totalVerses: 5, revelationPlace: 'Makkiyah', juzHint: '30' },
  { surahNumber: 106, nameLatin: 'Quraisy', totalVerses: 4, revelationPlace: 'Makkiyah', juzHint: '30' },
  { surahNumber: 107, nameLatin: "Al-Ma'un", totalVerses: 7, revelationPlace: 'Makkiyah', juzHint: '30' },
  { surahNumber: 108, nameLatin: 'Al-Kausar', totalVerses: 3, revelationPlace: 'Makkiyah', juzHint: '30' },
  { surahNumber: 109, nameLatin: 'Al-Kafirun', totalVerses: 6, revelationPlace: 'Makkiyah', juzHint: '30' },
  { surahNumber: 110, nameLatin: 'An-Nasr', totalVerses: 3, revelationPlace: 'Madaniyah', juzHint: '30' },
  { surahNumber: 111, nameLatin: 'Al-Lahab', totalVerses: 5, revelationPlace: 'Makkiyah', juzHint: '30' },
  { surahNumber: 112, nameLatin: 'Al-Ikhlas', totalVerses: 4, revelationPlace: 'Makkiyah', juzHint: '30' },
  { surahNumber: 113, nameLatin: 'Al-Falaq', totalVerses: 5, revelationPlace: 'Makkiyah', juzHint: '30' },
  { surahNumber: 114, nameLatin: 'An-Nas', totalVerses: 6, revelationPlace: 'Makkiyah', juzHint: '30' },
] as const;

const SURAH_BY_NUMBER = new Map<number, SurahMeta>(
  QURAN_SURAHS.map((s) => [s.surahNumber, s])
);

export function getSurahMeta(surahNumber: number): SurahMeta | undefined {
  return SURAH_BY_NUMBER.get(surahNumber);
}

export function isValidVerseRange(
  surahNumber: number,
  startVerse: number,
  endVerse: number
): boolean {
  const surah = getSurahMeta(surahNumber);
  if (!surah) return false;
  if (!Number.isInteger(startVerse) || !Number.isInteger(endVerse)) return false;
  if (startVerse < 1 || endVerse < startVerse) return false;
  return endVerse <= surah.totalVerses;
}

export function formatSurahRange(
  surahNumber: number,
  surahName: string,
  startVerse: number,
  endVerse: number
): string {
  if (startVerse === endVerse) {
    return `${surahNumber}. ${surahName} : ${startVerse}`;
  }
  return `${surahNumber}. ${surahName} : ${startVerse}–${endVerse}`;
}
