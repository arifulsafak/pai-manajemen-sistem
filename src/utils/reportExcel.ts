import * as XLSX from 'xlsx';
import { sanitizeExcelCell } from './studentUtils';
import {
  DOCUMENT_CATEGORY_LABELS,
  DOCUMENT_STORAGE_LABELS,
  SCORE_STATUS_LABELS,
} from './constants';
import { formatIndonesianDate } from './syncLogic';
import type {
  AdminChecklistItem,
  AuditLog,
  DocumentArchive,
  TeachingJournal,
} from '../types';
import type { ClassRecapRow } from './assessmentUtils';
import type { StudentTahfidzProgress } from './tahfidzUtils';

function safeSheet(rows: Record<string, string | number>[]) {
  return XLSX.utils.json_to_sheet(rows);
}

export function exportIntegratedReportToExcel(params: {
  schoolName: string;
  npsn: string;
  academicYearName: string;
  checklist: AdminChecklistItem[];
  journals: TeachingJournal[];
  classRecap: ClassRecapRow[];
  tahfidzProgress: StudentTahfidzProgress[];
  documents: DocumentArchive[];
}) {
  const wb = XLSX.utils.book_new();

  const summaryRows = params.checklist.map((item, idx) => ({
    No: idx + 1,
    Komponen: sanitizeExcelCell(item.label),
    Status: item.completed ? 'Lengkap' : 'Belum Lengkap',
    Jumlah_Data: item.count,
    Keterangan: sanitizeExcelCell(item.description),
  }));
  XLSX.utils.book_append_sheet(wb, safeSheet(summaryRows), 'Ringkasan Administrasi');

  const journalRows = params.journals.map((j, idx) => ({
    No: idx + 1,
    Tanggal: sanitizeExcelCell(j.date),
    Kelas: sanitizeExcelCell(j.className),
    Semester: sanitizeExcelCell(j.semester === 'ganjil' ? 'Ganjil' : 'Genap'),
    JP: j.jpCount,
    Materi: sanitizeExcelCell(j.materialTitle),
    Metode: sanitizeExcelCell(j.method),
    Hadir: j.attendanceSummary?.hadir || 0,
    Sakit: j.attendanceSummary?.sakit || 0,
    Izin: j.attendanceSummary?.izin || 0,
    Alpha: j.attendanceSummary?.alpha || 0,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    safeSheet(journalRows.length ? journalRows : [{ No: 0, Info: 'Belum ada jurnal' }]),
    'Laporan Jurnal'
  );

  const gradeRows = params.classRecap.map((r, idx) => ({
    No: idx + 1,
    Nama_Siswa: sanitizeExcelCell(r.studentName),
    NIS: sanitizeExcelCell(r.nis || '-'),
    Tingkat_Kelas: r.grade,
    Asesmen_Selesai: r.completedCount,
    Belum_Dinilai: r.missingCount,
    Rata_Rata_Terbobot: r.weightedAverage,
    Remedial: r.remedialCount,
    Pengayaan: r.enrichmentCount,
    Status: sanitizeExcelCell(
      r.overallStatus === 'belum_dinilai'
        ? 'Belum Dinilai'
        : SCORE_STATUS_LABELS[r.overallStatus]
    ),
  }));
  XLSX.utils.book_append_sheet(
    wb,
    safeSheet(gradeRows.length ? gradeRows : [{ No: 0, Info: 'Belum ada nilai' }]),
    'Rekap Nilai'
  );

  const tahfidzRows = params.tahfidzProgress.map((p, idx) => ({
    No: idx + 1,
    Nama_Siswa: sanitizeExcelCell(p.studentName),
    NIS: sanitizeExcelCell(p.nis || '-'),
    Kelas: sanitizeExcelCell(p.className),
    Ayat_Unik_Lulus: p.passedVerseCount,
    Target_Ayat: p.targetVerseCount,
    Tercapai_Target: p.coveredTargetVerses,
    Capaian_Persen: p.targetPct,
    Sesi_Setoran: p.setoranCount,
    Sesi_Murajaah: p.murajaahCount,
    Rata_Rata_5_Aspek: p.averageScore,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    safeSheet(tahfidzRows.length ? tahfidzRows : [{ No: 0, Info: 'Belum ada setoran' }]),
    'Laporan Tahfidz'
  );

  const docRows = params.documents.map((d, idx) => ({
    No: idx + 1,
    Judul: sanitizeExcelCell(d.title),
    Kategori: sanitizeExcelCell(DOCUMENT_CATEGORY_LABELS[d.category]),
    Semester: sanitizeExcelCell(d.semester),
    Cakupan_Kelas: sanitizeExcelCell(d.gradeScope),
    Nomor_Dokumen: sanitizeExcelCell(d.documentNumber || '-'),
    Tanggal: sanitizeExcelCell(d.documentDate || '-'),
    Penyimpanan: sanitizeExcelCell(DOCUMENT_STORAGE_LABELS[d.storageType]),
    Format: sanitizeExcelCell(d.fileFormat || '-'),
    Status: d.status === 'aktif' ? 'Aktif' : 'Arsip',
    Tautan: sanitizeExcelCell(d.fileUrl || '-'),
  }));
  XLSX.utils.book_append_sheet(
    wb,
    safeSheet(docRows.length ? docRows : [{ No: 0, Info: 'Belum ada dokumen' }]),
    'Arsip Dokumen'
  );

  const metaSheet = safeSheet([
    { Atribut: 'Sekolah', Nilai: sanitizeExcelCell(params.schoolName) },
    { Atribut: 'NPSN', Nilai: sanitizeExcelCell(params.npsn) },
    { Atribut: 'Tahun Ajaran', Nilai: sanitizeExcelCell(params.academicYearName) },
    { Atribut: 'Diekspor Pada', Nilai: sanitizeExcelCell(new Date().toISOString()) },
  ]);
  XLSX.utils.book_append_sheet(wb, metaSheet, 'Identitas Laporan');

  const slug = params.academicYearName.replace(/[^0-9]/g, '-') || 'semua';
  XLSX.writeFile(wb, `Laporan_PAI_Terpadu_${slug}.xlsx`);
}

export function exportAuditLogsToExcel(logs: AuditLog[], schoolName: string) {
  const wb = XLSX.utils.book_new();
  const rows = logs.map((l, idx) => ({
    No: idx + 1,
    Tanggal: sanitizeExcelCell(formatIndonesianDate(l.createdAt)),
    Pelaku: sanitizeExcelCell(l.actorName),
    Peran: l.actorRole === 'admin' ? 'Admin' : 'Guru PAI',
    Aksi: sanitizeExcelCell(l.action),
    Entitas: sanitizeExcelCell(l.entityType),
    ID_Entitas: sanitizeExcelCell(l.entityId),
    Ringkasan: sanitizeExcelCell(l.summary),
  }));
  XLSX.utils.book_append_sheet(
    wb,
    safeSheet(rows.length ? rows : [{ No: 0, Info: 'Tidak ada log audit' }]),
    'Audit Log'
  );
  const slug = schoolName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 30);
  XLSX.writeFile(wb, `Audit_Log_${slug}.xlsx`);
}
