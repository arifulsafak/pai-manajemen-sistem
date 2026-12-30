import { ArrowLeft, Printer } from 'lucide-react';
import {
  DEFAULT_SCHOOL_NAME,
  DEFAULT_SCHOOL_NPSN,
  LESSON_MODULE_STATUS_LABELS,
  ROMAN_GRADE,
} from '../../utils/constants';
import { getSafeHttpUrl } from '../../utils/curriculumUtils';
import type {
  AcademicYear,
  CurriculumItem,
  LearningObjective,
  LessonModule,
  School,
} from '../../types';

interface LessonModulePrintViewProps {
  moduleItem: LessonModule;
  school: School | null;
  academicYear: AcademicYear;
  cp?: CurriculumItem;
  tp?: LearningObjective;
  onBack: () => void;
}

export function LessonModulePrintView({
  moduleItem,
  school,
  academicYear,
  cp,
  tp,
  onBack,
}: LessonModulePrintViewProps) {
  const safeUrl = getSafeHttpUrl(moduleItem.sourceUrl);
  const todayStr = new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  function renderSection(title: string, body: string) {
    return (
      <section className="print-avoid-break space-y-1.5 border-b border-slate-200 pb-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-toska-800">{title}</h3>
        <p className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
          {body.trim() || '— Belum diisi —'}
        </p>
      </section>
    );
  }

  return (
    <div className="space-y-4">
      <div className="print:hidden flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Daftar Modul
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-lg bg-toska-600 px-4 py-2 text-sm font-medium text-white hover:bg-toska-700"
        >
          <Printer className="h-4 w-4" />
          Cetak / Simpan PDF
        </button>
      </div>

      <article className="print-only-document mx-auto max-w-4xl rounded-2xl border border-slate-200 bg-white p-8 sm:p-10 space-y-6 text-slate-900">
        {/* Letterhead */}
        <header className="border-b-2 border-slate-900 pb-4 text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-slate-600">
            Modul Ajar Pendidikan Agama Islam dan Budi Pekerti
          </p>
          <h1 className="mt-1 text-xl font-bold text-slate-900">
            {school?.name || DEFAULT_SCHOOL_NAME}
          </h1>
          <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
            NPSN {school?.npsn || DEFAULT_SCHOOL_NPSN}
            {school?.address ? ` · ${school.address}` : ''}
          </p>
        </header>

        {/* Identity Grid */}
        <section className="print-avoid-break rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <h2 className="text-base font-bold text-slate-900 mb-3">
            {moduleItem.code} — {moduleItem.title}
          </h2>
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <dt className="text-slate-500">Tahun Ajaran</dt>
              <dd className="font-semibold text-slate-900">{academicYear.name}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Kelas / Fase</dt>
              <dd className="font-semibold text-slate-900">
                Kelas {ROMAN_GRADE[moduleItem.grade]} · Fase {moduleItem.phase}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Semester / Status</dt>
              <dd className="font-semibold text-slate-900">
                {moduleItem.semester === 'ganjil' ? 'Ganjil' : 'Genap'} ·{' '}
                {LESSON_MODULE_STATUS_LABELS[moduleItem.status]}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Alokasi Waktu</dt>
              <dd className="font-semibold font-mono tabular-nums text-slate-900">
                {moduleItem.jpAllocation} JP · {moduleItem.meetingCount} pertemuan
              </dd>
            </div>
          </dl>
          <div className="mt-3 pt-3 border-t border-slate-200 space-y-1 text-xs text-slate-700">
            <p>
              <strong>Kurikulum:</strong> {academicYear.curriculumType}
            </p>
            <p>
              <strong>CP Sumber:</strong> {cp ? `${cp.code} (${cp.element}) — ${cp.cpText}` : '—'}
            </p>
            <p>
              <strong>TP / ATP:</strong> {tp ? `${tp.code} (Urut ${tp.atpOrder}) — ${tp.description}` : '—'}
            </p>
          </div>
        </section>

        <div className="space-y-4">
          {renderSection('A. Tujuan Pembelajaran', moduleItem.learningGoal)}
          {renderSection('B. Pemahaman Bermakna & Prasyarat', moduleItem.prerequisites)}
          {renderSection('C. Ringkasan Materi Pokok', moduleItem.materialSummary)}
          {renderSection('D. Media & Sumber Belajar', moduleItem.mediaResources)}
          {renderSection('E. Kegiatan Pendahuluan', moduleItem.openingActivity)}
          {renderSection('F. Kegiatan Inti', moduleItem.coreActivity)}
          {renderSection('G. Kegiatan Penutup', moduleItem.closingActivity)}
          {renderSection('H. Rencana Asesmen', moduleItem.assessmentPlan)}
          {renderSection('I. Diferensiasi Pembelajaran', moduleItem.differentiation)}
          {renderSection('J. Pembelajaran Mendalam (Deep Learning)', moduleItem.deepLearning)}

          <section className="print-avoid-break space-y-1.5 border-b border-slate-200 pb-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-toska-800">
              K. Kurikulum Berbasis Cinta (KBC)
            </h3>
            <p className="text-xs font-medium text-slate-700">
              Tema terintegrasi:{' '}
              {moduleItem.loveCurriculumThemes.length > 0
                ? moduleItem.loveCurriculumThemes.join(' · ')
                : 'Belum dipilih'}
            </p>
            <p className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
              {moduleItem.loveCurriculumNotes.trim() || '— Belum diisi —'}
            </p>
          </section>

          {renderSection('L. Refleksi Guru & Peserta Didik', moduleItem.reflection)}

          {(moduleItem.sourceDocument || safeUrl) && (
            <section className="print-avoid-break text-xs text-slate-600">
              <strong>Referensi Dokumen:</strong> {moduleItem.sourceDocument || '—'}
              {safeUrl && (
                <>
                  {' '}
                  ·{' '}
                  <a
                    href={safeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-toska-700 underline"
                  >
                    {safeUrl}
                  </a>
                </>
              )}
            </section>
          )}
        </div>

        {/* Official Signature Block */}
        <footer className="print-avoid-break pt-6 grid grid-cols-2 gap-8 text-xs text-slate-800">
          <div className="space-y-12">
            <div>
              <p>Mengetahui,</p>
              <p className="font-semibold">Kepala {school?.name || DEFAULT_SCHOOL_NAME}</p>
            </div>
            <div>
              <p className="font-bold underline">{school?.headmasterName || '_______________________'}</p>
              <p className="font-mono tabular-nums">
                NIP. {school?.headmasterNip || '___________________'}
              </p>
            </div>
          </div>
          <div className="space-y-12 text-left sm:pl-10">
            <div>
              <p>Genteng Wetan, {todayStr}</p>
              <p className="font-semibold">Guru PAI & Budi Pekerti</p>
            </div>
            <div>
              <p className="font-bold underline">{school?.paiTeacherName || '_______________________'}</p>
              <p className="font-mono tabular-nums">
                NIP. {school?.paiTeacherNip || '___________________'}
              </p>
            </div>
          </div>
        </footer>
      </article>
    </div>
  );
}
