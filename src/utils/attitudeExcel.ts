import * as XLSX from 'xlsx';
import { sanitizeExcelCell } from './studentUtils';
import {
  ATTITUDE_ASPECT_MAP,
  ATTITUDE_CATEGORY_LABELS,
  ATTITUDE_OBSERVATION_TYPE_LABELS,
  SOCIAL_ASPECTS,
  SPIRITUAL_ASPECTS,
} from './attitudeConstants';
import {
  formatAttitudeScoreId,
  type StudentAttitudeRecapRow,
} from './attitudeUtils';
import type {
  AttitudeDescription,
  AttitudeObservation,
  AttitudePeriodScope,
} from '../types';

function periodTitle(period: AttitudePeriodScope): string {
  if (period === 'ganjil') return 'Semester Ganjil';
  if (period === 'genap') return 'Semester Genap';
  return 'Rekap Tahunan';
}

export function exportAttitudeRecapToExcel(params: {
  recap: StudentAttitudeRecapRow[];
  observations: AttitudeObservation[];
  descriptions: AttitudeDescription[];
  className: string;
  academicYearName: string;
  period: AttitudePeriodScope;
}) {
  const wb = XLSX.utils.book_new();
  const descByStudent = new Map(params.descriptions.map((d) => [d.studentId, d]));

  // Sheet 1: Rekap KI-1 & KI-2
  const recapRows = params.recap.map((row, idx) => {
    const record: Record<string, string | number> = {
      No: idx + 1,
      Nama_Siswa: sanitizeExcelCell(row.studentName),
      NIS: sanitizeExcelCell(row.nis || '-'),
    };
    for (const aspect of SPIRITUAL_ASPECTS) {
      const cell = row.aspects[aspect.code];
      record[`KI1_${aspect.label}`] = formatAttitudeScoreId(cell.average);
    }
    record['KI1_Rata_Rata'] = formatAttitudeScoreId(row.spiritualAverage);
    for (const aspect of SOCIAL_ASPECTS) {
      const cell = row.aspects[aspect.code];
      record[`KI2_${aspect.label}`] = formatAttitudeScoreId(cell.average);
    }
    record['KI2_Rata_Rata'] = formatAttitudeScoreId(row.socialAverage);
    record['Jumlah_Bukti_Valid'] = row.totalValidObservations;
    record['Jumlah_BTD'] = row.totalBtdObservations;
    return record;
  });

  const wsRecap = XLSX.utils.json_to_sheet(
    recapRows.length > 0
      ? recapRows
      : [{ No: 0, Keterangan: 'Belum ada peserta didik pada filter ini.' }]
  );
  XLSX.utils.book_append_sheet(wb, wsRecap, 'Rekap KI-1 & KI-2');

  // Sheet 2: Jurnal Observasi
  const journalRows = params.observations.map((obs, idx) => ({
    No: idx + 1,
    Tanggal: sanitizeExcelCell(obs.observationDate),
    Semester: obs.semester === 'ganjil' ? 'Ganjil' : 'Genap',
    Kelas: sanitizeExcelCell(obs.className),
    Nama_Siswa: sanitizeExcelCell(obs.studentName),
    Ranah: obs.aspectType === 'spiritual' ? 'KI-1 Spiritual' : 'KI-2 Sosial',
    Aspek: sanitizeExcelCell(ATTITUDE_ASPECT_MAP[obs.aspectCode]?.label || obs.aspectCode),
    Indikator: sanitizeExcelCell(obs.indicatorText),
    Jenis_Pengamatan: sanitizeExcelCell(
      ATTITUDE_OBSERVATION_TYPE_LABELS[obs.observationType] || obs.observationType
    ),
    Situasi: sanitizeExcelCell(obs.context || '-'),
    Bukti_Faktual: sanitizeExcelCell(obs.factualEvidence || '-'),
    Skor: obs.status === 'btd' || obs.score === null ? 'BTD' : obs.score,
    Pengamat: sanitizeExcelCell(obs.observerName),
    Revisi: obs.revisionCount,
  }));

  const wsJournal = XLSX.utils.json_to_sheet(
    journalRows.length > 0
      ? journalRows
      : [{ No: 0, Keterangan: 'Belum ada catatan observasi pada periode ini.' }]
  );
  XLSX.utils.book_append_sheet(wb, wsJournal, 'Jurnal Observasi');

  // Sheet 3: Deskripsi Perkembangan
  const descRows = params.recap.map((row, idx) => {
    const desc = descByStudent.get(row.studentId);
    return {
      No: idx + 1,
      Nama_Siswa: sanitizeExcelCell(row.studentName),
      Periode: periodTitle(params.period),
      Deskripsi_KI1_Spiritual: sanitizeExcelCell(desc?.spiritualText || '-'),
      Deskripsi_KI2_Sosial: sanitizeExcelCell(desc?.socialText || '-'),
      Deskripsi_Gabungan: sanitizeExcelCell(desc?.combinedText || '-'),
      Status_Persetujuan: desc?.isApproved ? 'Disetujui Guru' : 'Draf',
      Disetujui_Oleh: sanitizeExcelCell(desc?.approvedByName || '-'),
    };
  });

  const wsDesc = XLSX.utils.json_to_sheet(
    descRows.length > 0
      ? descRows
      : [{ No: 0, Keterangan: 'Belum ada deskripsi perkembangan sikap.' }]
  );
  XLSX.utils.book_append_sheet(wb, wsDesc, 'Deskripsi Perkembangan');

  const safeClass = params.className.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const safeYear = params.academicYearName.replace(/[^0-9]+/g, '-');
  XLSX.writeFile(
    wb,
    `penilaian-sikap-${safeClass}-${params.period}-${safeYear}.xlsx`
  );
}

export function exportAttitudeStudentExcel(params: {
  row: StudentAttitudeRecapRow;
  observations: AttitudeObservation[];
  description?: AttitudeDescription | null;
  className: string;
  academicYearName: string;
  period: AttitudePeriodScope;
}) {
  const wb = XLSX.utils.book_new();
  const aspectRows = [...SPIRITUAL_ASPECTS, ...SOCIAL_ASPECTS].map((meta, idx) => {
    const cell = params.row.aspects[meta.code];
    return {
      No: idx + 1,
      Ranah: meta.type === 'spiritual' ? 'KI-1 Spiritual' : 'KI-2 Sosial',
      Aspek: sanitizeExcelCell(meta.label),
      Rata_Rata: formatAttitudeScoreId(cell.average),
      Kategori: sanitizeExcelCell(ATTITUDE_CATEGORY_LABELS[cell.category]),
      Jumlah_Bukti_Valid: cell.validCount,
      Jumlah_BTD: cell.btdCount,
    };
  });

  const wsSummary = XLSX.utils.json_to_sheet(aspectRows);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Ringkasan Aspek');

  const evidenceRows = params.observations.map((obs, idx) => ({
    No: idx + 1,
    Tanggal: sanitizeExcelCell(obs.observationDate),
    Aspek: sanitizeExcelCell(ATTITUDE_ASPECT_MAP[obs.aspectCode]?.label || obs.aspectCode),
    Indikator: sanitizeExcelCell(obs.indicatorText),
    Situasi: sanitizeExcelCell(obs.context || '-'),
    Bukti_Faktual: sanitizeExcelCell(obs.factualEvidence || '-'),
    Skor: obs.status === 'btd' || obs.score === null ? 'BTD' : obs.score,
    Pengamat: sanitizeExcelCell(obs.observerName),
  }));

  const wsEvidence = XLSX.utils.json_to_sheet(
    evidenceRows.length > 0
      ? evidenceRows
      : [{ No: 0, Keterangan: 'Belum ada bukti observasi tercatat.' }]
  );
  XLSX.utils.book_append_sheet(wb, wsEvidence, 'Bukti Observasi');

  if (params.description) {
    const wsDesc = XLSX.utils.json_to_sheet([
      {
        Nama_Siswa: sanitizeExcelCell(params.row.studentName),
        Kelas: sanitizeExcelCell(params.className),
        Periode: periodTitle(params.period),
        Deskripsi_Spiritual: sanitizeExcelCell(params.description.spiritualText),
        Deskripsi_Sosial: sanitizeExcelCell(params.description.socialText),
        Status: params.description.isApproved ? 'Disetujui Guru' : 'Draf',
      },
    ]);
    XLSX.utils.book_append_sheet(wb, wsDesc, 'Deskripsi');
  }

  const safeName = params.row.studentName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const safeYear = params.academicYearName.replace(/[^0-9]+/g, '-');
  XLSX.writeFile(
    wb,
    `sikap-${safeName}-${params.period}-${safeYear}.xlsx`
  );
}
