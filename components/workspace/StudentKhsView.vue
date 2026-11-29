<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useGradebookStore } from '~/stores/useGradebookStore'
import type { GradeStatus, StudentKhsCourseItemDto } from '~/types'

const gradebookStore = useGradebookStore()

const selectedTermId = ref<string>('')

const khs = computed(() => gradebookStore.khsSummary)
const isLoading = computed(() => gradebookStore.isLoadingKhs)
const errorMessage = computed(() => gradebookStore.error)
const courses = computed(() => khs.value?.courses ?? [])

const printKhsUrl = computed(() => {
  const termParam = selectedTermId.value || khs.value?.selectedTermId || ''
  const query = new URLSearchParams({ format: 'html' })
  if (termParam) {
    query.set('termId', termParam)
  }
  return `/api/students/khs?${query.toString()}`
})

const isAllTermsMode = computed(() => (selectedTermId.value || khs.value?.selectedTermId) === 'ALL')

const loadKhs = async (termId?: string) => {
  const result = await gradebookStore.fetchMyKhs(termId || undefined)
  if (result && !selectedTermId.value && result.selectedTermId) {
    selectedTermId.value = result.selectedTermId
  }
}

onMounted(() => {
  void loadKhs()
})

watch(selectedTermId, (nextTermId, prevTermId) => {
  if (!nextTermId || nextTermId === prevTermId) return
  if (khs.value?.selectedTermId === nextTermId) return
  void loadKhs(nextTermId)
})

const formatDecimal = (val: number | null | undefined, digits = 2): string => {
  if (val === null || val === undefined || Number.isNaN(val)) return '0.00'
  return Number(val).toFixed(digits)
}

const formatScore = (val: number | null | undefined): string => {
  if (val === null || val === undefined || Number.isNaN(val)) return '-'
  return Number(val).toFixed(1)
}

const letterBadgeClass = (letter: string): string => {
  if (letter === 'A' || letter === 'AB') {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200'
  }
  if (letter === 'B' || letter === 'BC') {
    return 'bg-blue-50 text-blue-700 border-blue-200'
  }
  if (letter === 'C') {
    return 'bg-amber-50 text-amber-700 border-amber-200'
  }
  return 'bg-red-50 text-red-700 border-red-200'
}

const gradeStatusLabel = (status: GradeStatus): string => {
  const map: Record<GradeStatus, string> = {
    DRAFT: 'Sementara',
    SUBMITTED: 'Diajukan',
    APPROVED: 'Disetujui',
    PUBLISHED: 'Final'
  }
  return map[status] ?? status
}

const gradeStatusClass = (status: GradeStatus): string => {
  if (status === 'PUBLISHED') return 'bg-emerald-50 text-emerald-700 border-emerald-200'
  if (status === 'APPROVED' || status === 'SUBMITTED') return 'bg-indigo-50 text-indigo-700 border-indigo-200'
  return 'bg-slate-100 text-slate-600 border-slate-200'
}

const passLabel = (item: StudentKhsCourseItemDto): string => {
  if (!item.isAttendanceEligible) return 'Kehadiran < 75%'
  return item.isPassed ? 'Lulus' : 'Tidak Lulus'
}
</script>

<template>
  <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
    <!-- Header & Controls -->
    <div class="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
      <div class="space-y-1.5">
        <div class="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#1E3A8A]">
          <span class="inline-block w-2 h-2 rounded-full bg-[#0D9488]" />
          Kartu Hasil Studi &amp; Transkrip Nilai
        </div>
        <h1 class="text-xl sm:text-2xl font-bold text-[#0F172A] tracking-tight">
          Rekap Hasil Studi Kamu
        </h1>
        <p v-if="khs" class="text-sm text-slate-600 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span class="font-semibold text-slate-800">{{ khs.studentName }}</span>
          <span class="text-slate-300">•</span>
          <span class="font-mono text-xs bg-slate-100 text-slate-700 px-2 py-0.5 rounded">
            NIM {{ khs.studentNim }}
          </span>
          <span class="text-slate-300">•</span>
          <span>{{ khs.programName }}</span>
        </p>
        <p v-else class="text-sm text-slate-500">
          Pantau pencapaian nilai akhir, IPS per semester, dan IPK kumulatif kamu di satu halaman.
        </p>
      </div>

      <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div class="flex flex-col">
          <label for="khs-term-filter" class="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
            Pilih Semester
          </label>
          <select
            id="khs-term-filter"
            v-model="selectedTermId"
            :disabled="isLoading || !khs?.availableTerms?.length"
            class="h-10 min-w-[230px] rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 shadow-xs focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 disabled:opacity-60"
          >
            <option
              v-for="term in khs?.availableTerms || []"
              :key="term.id"
              :value="term.id"
            >
              {{ term.name }}{{ term.isActive ? ' (Aktif)' : '' }}
            </option>
            <option value="ALL">
              Semua Semester (Transkrip Kumulatif)
            </option>
          </select>
        </div>

        <div class="flex items-end sm:pt-5 gap-2">
          <button
            type="button"
            :disabled="isLoading"
            class="h-10 px-3.5 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 transition disabled:opacity-50"
            @click="loadKhs(selectedTermId || undefined)"
          >
            Muat Ulang
          </button>
          <a
            :href="printKhsUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="h-10 px-4 rounded-lg bg-[#1E3A8A] hover:bg-[#172E6E] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-xs transition"
          >
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
            </svg>
            Cetak KHS
          </a>
        </div>
      </div>
    </div>

    <!-- Error State -->
    <div
      v-if="errorMessage && !isLoading"
      class="rounded-xl border border-red-200 bg-red-50 px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
    >
      <div>
        <h2 class="text-sm font-semibold text-red-800">Gagal memuat Kartu Hasil Studi kamu</h2>
        <p class="text-xs text-red-700 mt-0.5">{{ errorMessage }}</p>
      </div>
      <button
        type="button"
        class="px-3.5 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 self-start sm:self-auto"
        @click="loadKhs(selectedTermId || undefined)"
      >
        Coba Lagi
      </button>
    </div>

    <!-- Loading Skeleton -->
    <div v-if="isLoading && !khs" class="space-y-4 animate-pulse">
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div v-for="idx in 4" :key="idx" class="h-28 bg-white border border-slate-200 rounded-xl p-5" />
      </div>
      <div class="h-72 bg-white border border-slate-200 rounded-xl p-5" />
    </div>

    <!-- Main KHS Content -->
    <template v-else-if="khs">
      <!-- Summary KPI Cards -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <p class="text-xs font-semibold uppercase tracking-wider text-slate-500">
            {{ isAllTermsMode ? 'Indeks Prestasi Pilihan' : 'Indeks Prestasi Semester (IPS)' }}
          </p>
          <div class="mt-2 flex items-baseline gap-2">
            <span class="text-3xl font-bold text-[#1E3A8A] tabular-nums">
              {{ formatDecimal(khs.ips) }}
            </span>
            <span class="text-xs text-slate-400 font-medium">/ 4.00</span>
          </div>
          <p class="mt-2 text-xs text-slate-500 truncate">
            {{ khs.selectedTermName }}
          </p>
        </div>

        <div class="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <p class="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Indeks Prestasi Kumulatif (IPK)
          </p>
          <div class="mt-2 flex items-baseline gap-2">
            <span class="text-3xl font-bold text-[#0D9488] tabular-nums">
              {{ formatDecimal(khs.ipk) }}
            </span>
            <span class="text-xs text-slate-400 font-medium">/ 4.00</span>
          </div>
          <p class="mt-2 text-xs text-slate-500">
            Akumulasi seluruh semester yang kamu ambil
          </p>
        </div>

        <div class="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <p class="text-xs font-semibold uppercase tracking-wider text-slate-500">
            SKS Lulus / Diambil
          </p>
          <div class="mt-2 flex items-baseline gap-2">
            <span class="text-3xl font-bold text-[#0F172A] tabular-nums">
              {{ khs.semesterCreditsPassed }}
            </span>
            <span class="text-sm font-semibold text-slate-400 tabular-nums">
              / {{ khs.semesterCreditsTaken }} SKS
            </span>
          </div>
          <p class="mt-2 text-xs text-slate-500">
            Kumulatif: {{ khs.cumulativeCreditsPassed }} / {{ khs.cumulativeCreditsTaken }} SKS lulus
          </p>
        </div>

        <div class="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <p class="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Total Bobot Mutu (SKS × Nilai)
          </p>
          <div class="mt-2 flex items-baseline gap-2">
            <span class="text-3xl font-bold text-[#0F172A] tabular-nums">
              {{ formatDecimal(khs.semesterQualityPoints) }}
            </span>
          </div>
          <p class="mt-2 text-xs text-slate-500">
            Kumulatif: {{ formatDecimal(khs.cumulativeQualityPoints) }} poin mutu
          </p>
        </div>
      </div>

      <!-- Course Grades Table -->
      <div class="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div class="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 class="text-base font-bold text-[#0F172A]">
              Rincian Nilai Mata Kuliah
            </h2>
            <p class="text-xs text-slate-500 mt-0.5">
              Nilai akhir dihitung otomatis dari bobot Kehadiran, Tugas, Kuis, UTS, dan UAS pada masing-masing kelas.
            </p>
          </div>
          <span class="text-xs font-medium text-slate-600 bg-slate-100 px-2.5 py-1 rounded-md self-start sm:self-auto tabular-nums">
            {{ courses.length }} Mata Kuliah
          </span>
        </div>

        <div v-if="courses.length === 0" class="px-6 py-12 text-center">
          <p class="text-sm font-semibold text-slate-700">
            Belum ada mata kuliah pada pilihan semester ini
          </p>
          <p class="text-xs text-slate-500 mt-1">
            Coba pilih semester lain melalui dropdown di atas untuk melihat daftar nilai kamu.
          </p>
        </div>

        <div v-else class="overflow-x-auto">
          <table class="min-w-full divide-y divide-slate-200 text-sm">
            <thead class="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
              <tr>
                <th class="px-4 py-3 text-left">Kode</th>
                <th class="px-4 py-3 text-left">Mata Kuliah &amp; Dosen</th>
                <th v-if="isAllTermsMode" class="px-3 py-3 text-left">Semester</th>
                <th class="px-3 py-3 text-center">SKS</th>
                <th class="px-3 py-3 text-right">Hadir</th>
                <th class="px-3 py-3 text-right">Tugas</th>
                <th class="px-3 py-3 text-right">Kuis</th>
                <th class="px-3 py-3 text-right">UTS</th>
                <th class="px-3 py-3 text-right">UAS</th>
                <th class="px-3 py-3 text-right">Nilai Akhir</th>
                <th class="px-3 py-3 text-center">Huruf</th>
                <th class="px-3 py-3 text-right">Bobot</th>
                <th class="px-3 py-3 text-right">Mutu</th>
                <th class="px-4 py-3 text-center">Status</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 bg-white">
              <tr
                v-for="course in courses"
                :key="course.classId"
                class="hover:bg-slate-50/70 transition-colors"
              >
                <td class="px-4 py-3.5 align-top whitespace-nowrap">
                  <span class="font-mono text-xs font-semibold text-[#1E3A8A]">
                    {{ course.courseCode }}
                  </span>
                  <div class="text-[11px] text-slate-400 font-mono">
                    Kelas {{ course.classCode }}
                  </div>
                </td>
                <td class="px-4 py-3.5 align-top min-w-[220px]">
                  <div class="font-semibold text-slate-900">
                    {{ course.courseName }}
                  </div>
                  <div class="text-xs text-slate-500 mt-0.5">
                    {{ course.lecturerName }}
                  </div>
                </td>
                <td v-if="isAllTermsMode" class="px-3 py-3.5 align-top whitespace-nowrap text-xs text-slate-600">
                  {{ course.termName }}
                </td>
                <td class="px-3 py-3.5 align-top text-center font-semibold text-slate-800 tabular-nums">
                  {{ course.credits }}
                </td>
                <td class="px-3 py-3.5 align-top text-right tabular-nums">
                  <span
                    :class="course.isAttendanceEligible ? 'text-slate-700' : 'text-red-600 font-semibold'"
                  >
                    {{ formatScore(course.attendancePercentage) }}%
                  </span>
                </td>
                <td class="px-3 py-3.5 align-top text-right text-slate-700 tabular-nums">
                  {{ formatScore(course.assignmentScore) }}
                </td>
                <td class="px-3 py-3.5 align-top text-right text-slate-700 tabular-nums">
                  {{ formatScore(course.quizScore) }}
                </td>
                <td class="px-3 py-3.5 align-top text-right text-slate-700 tabular-nums">
                  {{ formatScore(course.midtermScore) }}
                </td>
                <td class="px-3 py-3.5 align-top text-right text-slate-700 tabular-nums">
                  {{ formatScore(course.finalExamScore) }}
                </td>
                <td class="px-3 py-3.5 align-top text-right font-bold text-[#0F172A] tabular-nums">
                  {{ formatDecimal(course.numericScore) }}
                </td>
                <td class="px-3 py-3.5 align-top text-center">
                  <span
                    class="inline-flex items-center justify-center min-w-[34px] px-2 py-0.5 rounded-md border text-xs font-bold"
                    :class="letterBadgeClass(course.letterGrade)"
                  >
                    {{ course.letterGrade }}
                  </span>
                </td>
                <td class="px-3 py-3.5 align-top text-right text-slate-700 tabular-nums">
                  {{ formatDecimal(course.gradePoint) }}
                </td>
                <td class="px-3 py-3.5 align-top text-right font-semibold text-slate-900 tabular-nums">
                  {{ formatDecimal(course.qualityPoints) }}
                </td>
                <td class="px-4 py-3.5 align-top text-center whitespace-nowrap">
                  <div class="flex flex-col items-center gap-1">
                    <span
                      class="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold"
                      :class="course.isPassed ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'"
                    >
                      {{ passLabel(course) }}
                    </span>
                    <span
                      class="inline-flex px-2 py-0.5 rounded border text-[10px] font-medium"
                      :class="gradeStatusClass(course.gradeStatus)"
                    >
                      {{ gradeStatusLabel(course.gradeStatus) }}
                    </span>
                  </div>
                </td>
              </tr>
            </tbody>
            <tfoot class="bg-slate-50 border-t-2 border-slate-200 font-semibold text-slate-800">
              <tr>
                <td :colspan="isAllTermsMode ? 3 : 2" class="px-4 py-3 text-right text-xs uppercase tracking-wider text-slate-600">
                  Total / Indeks Prestasi
                </td>
                <td class="px-3 py-3 text-center tabular-nums">
                  {{ khs.semesterCreditsTaken }}
                </td>
                <td colspan="6" class="px-3 py-3 text-right text-xs text-slate-500">
                  {{ isAllTermsMode ? 'IPK Kumulatif' : 'IPS Semester Ini' }}:
                  <span class="font-bold text-[#1E3A8A] text-sm ml-1 tabular-nums">
                    {{ formatDecimal(khs.ips) }}
                  </span>
                </td>
                <td colspan="2" class="px-3 py-3 text-right text-xs text-slate-500">
                  Total Mutu
                </td>
                <td class="px-3 py-3 text-right text-[#0F172A] tabular-nums">
                  {{ formatDecimal(khs.semesterQualityPoints) }}
                </td>
                <td class="px-4 py-3 text-center text-xs text-emerald-700 tabular-nums">
                  {{ khs.semesterCreditsPassed }} SKS Lulus
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      <!-- Grading Scale Info -->
      <div class="bg-slate-50 border border-slate-200 rounded-xl px-5 py-4 text-xs text-slate-600 flex flex-col md:flex-row md:items-center md:justify-between gap-2">
        <div>
          <span class="font-semibold text-slate-800">Skala Konversi Nilai ITW:</span>
          A (≥ 85 / 4.00) • AB (80–84.9 / 3.50) • B (70–79.9 / 3.00) • BC (65–69.9 / 2.50) • C (55–64.9 / 2.00) • D (45–54.9 / 1.00) • E (&lt; 45 / 0.00)
        </div>
        <div class="text-slate-500">
          Catatan: Kehadiran di bawah 75% otomatis memengaruhi kelulusan mata kuliah sesuai aturan akademik.
        </div>
      </div>
    </template>
  </div>
</template>
