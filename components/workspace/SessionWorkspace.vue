<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import { useAcademicStore } from '~/stores/useAcademicStore'
import { useAuthStore } from '~/stores/useAuthStore'
import { useAssignmentStore } from '~/stores/useAssignmentStore'
import { useQuizStore } from '~/stores/useQuizStore'
import { useGradebookStore } from '~/stores/useGradebookStore'
import {
  getMaterialTypeLabel,
  getMaterialActionKind,
  getMaterialExternalHref,
  getMaterialPreviewUrl,
  getMaterialDownloadUrl
} from '~/utils/materialFormat'
import type { SessionMaterialDto, AssignmentDto, SubmissionDto, QuizDto, SessionStatus, ApiResponse } from '~/types'
import PdfViewerModal from './PdfViewerModal.vue'
import AddMaterialModal from './AddMaterialModal.vue'
import AddAssignmentModal from './AddAssignmentModal.vue'
import AddQuizModal from './AddQuizModal.vue'
import SubmitAssignmentModal from './SubmitAssignmentModal.vue'
import AssignmentSubmissionsModal from './AssignmentSubmissionsModal.vue'
import GradingSubmissionsModal from './GradingSubmissionsModal.vue'
import GradingQuizAttemptsModal from './GradingQuizAttemptsModal.vue'
import EwsAlertBanner from './EwsAlertBanner.vue'
import LecturerName from './shared/LecturerName.vue'

const academicStore = useAcademicStore()
const authStore = useAuthStore()
const assignmentStore = useAssignmentStore()
const quizStore = useQuizStore()
const gradebookStore = useGradebookStore()

const currentClass = computed(() => academicStore.selectedClassDetail || academicStore.selectedClass)
const sessions = computed(() => academicStore.sessions)
const selectedSession = computed(() => academicStore.selectedSession)
const selectedSessionNum = computed(() => academicStore.selectedSessionNumber)

const WEIGHT_COMPONENTS: Array<{ key: string; label: string; defaultPct: number }> = [
  { key: 'ATTENDANCE', label: 'Kehadiran', defaultPct: 10 },
  { key: 'ASSIGNMENT', label: 'Tugas', defaultPct: 20 },
  { key: 'QUIZ', label: 'Kuis', defaultPct: 15 },
  { key: 'MIDTERM_EXAM', label: 'UTS', defaultPct: 25 },
  { key: 'FINAL_EXAM', label: 'UAS', defaultPct: 30 }
]

const dynamicGradeWeights = computed(() => {
  const classId = currentClass.value?.id
  const fromGradebook =
    classId && gradebookStore.gradebook?.classId === classId && gradebookStore.weights.length > 0
      ? gradebookStore.weights
      : null

  const weightMap = new Map<string, number>()
  if (fromGradebook) {
    fromGradebook.forEach((w) => weightMap.set(w.componentName, Number(w.weightPercentage)))
  } else {
    academicStore.gradeWeights.forEach((w) => weightMap.set(w.componentName, Number(w.weightPercentage)))
  }

  return WEIGHT_COMPONENTS.map((comp) => ({
    key: comp.key,
    label: comp.label,
    percentage: weightMap.has(comp.key) ? weightMap.get(comp.key)! : comp.defaultPct
  }))
})

const totalWeightPercentage = computed(() =>
  Math.round(dynamicGradeWeights.value.reduce((sum, item) => sum + item.percentage, 0) * 10) / 10
)

// State Materi Perkuliahan
const materials = ref<SessionMaterialDto[]>([])
const isLoadingMaterials = ref(false)
const isAddModalOpen = ref(false)

// State Modal In-App PDF Previewer
const isPdfModalOpen = ref(false)
const previewPdfTitle = ref('')
const previewPdfUrl = ref('')

// State Tugas & Pengumpulan (Assignments & Submissions)
const isAddAssignmentOpen = ref(false)
const isSubmitAssignmentOpen = ref(false)
const selectedAssignmentForSubmit = ref<AssignmentDto | null>(null)
const isOverviewModalOpen = ref(false)

// State Ujian & Grading (Fase 3 + Quiz Builder)
const isAddQuizOpen = ref(false)
const selectedQuizForEdit = ref<QuizDto | null>(null)
const isGradingSubmissionsOpen = ref(false)
const selectedAssignmentIdForGrading = ref<string | null>(null)
const isGradingQuizAttemptsOpen = ref(false)
const selectedQuizIdForGrading = ref<string | null>(null)

// State Editor Pertemuan & Status Sesi (P-1 s/d P-16)
const isEditSessionOpen = ref(false)
const editSessionTitle = ref('')
const editSessionTopic = ref('')
const editSessionDate = ref('')
const editSessionStatus = ref<'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED'>('SCHEDULED')
const editSessionError = ref<string | null>(null)
const isSavingSession = ref(false)

const sessionStatusMeta = (status?: SessionStatus) => {
  switch (status) {
    case 'IN_PROGRESS':
      return {
        label: 'Sedang Berlangsung',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-300'
      }
    case 'COMPLETED':
      return {
        label: 'Selesai',
        badgeClass: 'bg-slate-100 text-slate-600 border-slate-300'
      }
    default:
      return {
        label: 'Terjadwal',
        badgeClass: 'bg-blue-50 text-blue-700 border-blue-200'
      }
  }
}

const handleOpenEditSession = () => {
  if (!selectedSession.value) return
  editSessionTitle.value = selectedSession.value.title
  editSessionTopic.value = selectedSession.value.topicDescription || ''
  editSessionDate.value = selectedSession.value.sessionDate
  editSessionStatus.value =
    selectedSession.value.status === 'IN_PROGRESS' || selectedSession.value.status === 'COMPLETED'
      ? selectedSession.value.status
      : 'SCHEDULED'
  editSessionError.value = null
  isEditSessionOpen.value = true
}

const handleSaveSession = async () => {
  if (!selectedSession.value) return
  editSessionError.value = null

  if (editSessionTitle.value.trim().length < 3) {
    editSessionError.value = 'Judul pertemuan minimal 3 karakter.'
    return
  }

  isSavingSession.value = true
  try {
    await academicStore.updateSession(selectedSession.value.id, {
      title: editSessionTitle.value.trim(),
      topicDescription: editSessionTopic.value.trim() || null,
      sessionDate: editSessionDate.value,
      status: editSessionStatus.value
    })
    isEditSessionOpen.value = false
  } catch (err: any) {
    editSessionError.value = err?.data?.statusMessage || err?.data?.message || err?.message || 'Gagal memperbarui pertemuan'
  } finally {
    isSavingSession.value = false
  }
}

const handleOpenCreateQuiz = () => {
  selectedQuizForEdit.value = null
  isAddQuizOpen.value = true
}

const handleOpenEditQuiz = (q: QuizDto) => {
  selectedQuizForEdit.value = q
  isAddQuizOpen.value = true
}

const handleDeleteQuiz = async (q: QuizDto) => {
  if (!confirm(`Hapus kuis/ujian '${q.title}'? Seluruh data pengerjaan mahasiswa juga akan terhapus.`)) return
  try {
    await quizStore.deleteQuiz(q.id, selectedSession.value?.id)
  } catch (err: any) {
    alert(err.message || 'Gagal menghapus kuis/ujian')
  }
}

// Load Materi & Tugas per Sesi
const fetchMaterials = async (sessionId?: string) => {
  if (!sessionId) {
    materials.value = []
    return
  }

  isLoadingMaterials.value = true
  try {
    const res = await $fetch<ApiResponse<SessionMaterialDto[]>>(`/api/sessions/${sessionId}/materials`)
    if (res.success && res.data) {
      materials.value = res.data
    } else {
      materials.value = []
    }
  } catch (err) {
    console.warn('[SessionWorkspace] Gagal memuat materi sesi:', err)
    materials.value = []
  } finally {
    isLoadingMaterials.value = false
  }
}

const fetchAssignments = async (sessionId?: string) => {
  if (sessionId) {
    await assignmentStore.fetchSessionAssignments(sessionId)
  }
}

const fetchQuizzes = async (sessionId?: string) => {
  if (sessionId) {
    await quizStore.fetchSessionQuizzes(sessionId)
  }
}

// Watch perubahan sesi aktif
watch(
  () => selectedSession.value?.id,
  (newSessionId) => {
    if (newSessionId) {
      fetchMaterials(newSessionId)
      fetchAssignments(newSessionId)
      fetchQuizzes(newSessionId)
    }
  },
  { immediate: true }
)

onMounted(() => {
  if (selectedSession.value?.id) {
    fetchMaterials(selectedSession.value.id)
    fetchAssignments(selectedSession.value.id)
    fetchQuizzes(selectedSession.value.id)
  }
})

// Modal Actions for Assignments & Grading
const handleOpenGradingSubmissions = (assignmentId: string) => {
  selectedAssignmentIdForGrading.value = assignmentId
  isGradingSubmissionsOpen.value = true
}

const handleOpenGradingQuizAttempts = (quizId: string) => {
  selectedQuizIdForGrading.value = quizId
  isGradingQuizAttemptsOpen.value = true
}

const handleStartExam = async (quizId: string) => {
  try {
    await quizStore.initiateExam(quizId)
  } catch (err: any) {
    alert(err.message || 'Gagal memulai ujian')
  }
}

// Modal Actions for Assignments
const handleOpenSubmitModal = (a: AssignmentDto) => {
  selectedAssignmentForSubmit.value = a
  isSubmitAssignmentOpen.value = true
}

const handleOpenOverviewModal = async (a: AssignmentDto) => {
  await assignmentStore.fetchAssignmentOverview(a.id)
  isOverviewModalOpen.value = true
}

const handleDeleteAssignment = async (a: AssignmentDto) => {
  if (!confirm(`Hapus tugas '${a.title}'? Tindakan ini tidak dapat dibatalkan.`)) return
  try {
    await assignmentStore.deleteAssignment(a.id, selectedSession.value?.id)
  } catch (err: any) {
    alert(err.message || 'Gagal menghapus tugas')
  }
}

// Format tanggal sesi perkuliahan
const DAY_TRANSLATIONS: Record<string, string> = {
  monday: 'SENIN',
  tuesday: 'SELASA',
  wednesday: 'RABU',
  thursday: 'KAMIS',
  friday: 'JUMAT',
  saturday: 'SABTU',
  sunday: 'MINGGU'
}

const formatDay = (day?: string | null) => {
  if (!day) return 'SENIN'
  const clean = day.trim().toLowerCase()
  return DAY_TRANSLATIONS[clean] || day.toUpperCase()
}

const formatTime = (time?: string | null, fallback = '08:00') => {
  if (!time) return fallback
  return time.trim().slice(0, 5)
}

const formatSessionDate = (dateStr?: string) => {
  if (!dateStr) return '-'
  try {
    const d = new Date(dateStr)
    return d.toLocaleDateString('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    })
  } catch {
    return dateStr
  }
}

// Handler Pratinjau Dokumen PDF In-App
const handleOpenPdfPreview = (m: SessionMaterialDto) => {
  previewPdfTitle.value = m.title
  previewPdfUrl.value = getMaterialPreviewUrl(m)
  isPdfModalOpen.value = true
}

// Handler Tandai Status Bacaan Mahasiswa
const handleToggleReadStatus = async (m: SessionMaterialDto) => {
  const newStatus = !m.isCompleted
  // Update optimistik di UI
  m.isCompleted = newStatus
  m.completedAt = newStatus ? new Date().toISOString() : null

  try {
    await $fetch(`/api/materials/${m.id}/read-status`, {
      method: 'POST',
      body: {
        isCompleted: newStatus
      }
    })
  } catch (err) {
    console.error('[SessionWorkspace] Gagal memperbarui status bacaan:', err)
    // Revert jika gagal
    m.isCompleted = !newStatus
  }
}

// Handler Hapus Materi (Dosen / Admin)
const handleDeleteMaterial = async (m: SessionMaterialDto) => {
  if (!confirm(`Hapus materi '${m.title}' dari sesi ini?`)) return

  try {
    await $fetch(`/api/materials/${m.id}`, {
      method: 'DELETE'
    })
    if (selectedSession.value?.id) {
      await fetchMaterials(selectedSession.value.id)
    }
  } catch (err) {
    console.error('[SessionWorkspace] Gagal menghapus materi:', err)
    alert('Gagal menghapus materi.')
  }
}

// Ringkasan Progres Belajar Mahasiswa di Sesi ini
const completedMaterialsCount = computed(() => materials.value.filter((m) => m.isCompleted).length)
const materialsProgressPercentage = computed(() => {
  if (materials.value.length === 0) return 0
  return Math.round((completedMaterialsCount.value / materials.value.length) * 100)
})

// Format ukuran file
const formatFileSize = (bytes?: number | null) => {
  if (!bytes) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
</script>

<template>
  <div class="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 space-y-6">
    <!-- State Loading Kelas -->
    <div v-if="academicStore.isDetailLoading" class="bg-white rounded-sm p-12 text-center border border-slate-200 shadow-none space-y-3">
      <div class="w-8 h-8 border-2 border-[#0D9488] border-t-transparent rounded-full animate-spin mx-auto"></div>
      <p class="text-sm text-slate-500 font-inter">Memuat detail struktur 16 pertemuan kelas...</p>
    </div>

    <!-- State Kosong / Belum ada kelas dipilih -->
    <div v-else-if="!currentClass" class="bg-white rounded-sm p-12 text-center border border-slate-200 shadow-none space-y-4">
      <div class="w-14 h-14 rounded-sm bg-[#F8FAFC] border border-slate-200 text-[#0D9488] flex items-center justify-center mx-auto">
        <svg class="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
        </svg>
      </div>
      <h3 class="text-base font-extrabold text-[#0F172A] font-jakarta">Pilih Kelas Perkuliahan</h3>
      <p class="text-xs text-slate-500 font-inter max-w-md mx-auto">
        Silakan pilih salah satu kelas paralel dari daftar sidebar di sebelah kiri untuk melihat struktur 16 pertemuan perkuliahan.
      </p>
    </div>

    <div v-else class="space-y-5">
      <!-- Banner Peringatan Dini EWS Otomatis Mahasiswa -->
      <EwsAlertBanner />

      <!-- Micro-Meta Bar Kelas Aktif (Tanpa Redundansi Judul Mata Kuliah terhadap Top Bar) -->
      <section class="bg-white rounded-sm px-4 py-2.5 border border-slate-200 border-t-2 border-t-[#1E3A8A]">
        <div class="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 font-inter">
          <div class="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span class="flex items-center gap-1.5">
              <svg class="w-3.5 h-3.5 text-slate-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
              </svg>
              <span>Dosen: <LecturerName /></span>
            </span>

            <span class="text-slate-300 hidden sm:inline">&middot;</span>

            <span class="flex items-center gap-1.5">
              <svg class="w-3.5 h-3.5 text-slate-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" />
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" />
              </svg>
              <span>{{ currentClass.room || 'Ruang Belum Ditentukan' }}</span>
            </span>

            <span class="text-slate-300 hidden sm:inline">&middot;</span>

            <span class="flex items-center gap-1.5 font-mono whitespace-nowrap">
              <svg class="w-3.5 h-3.5 text-slate-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>{{ formatDay(currentClass.scheduleDay) }}, {{ formatTime(currentClass.scheduleStart, '08:00') }} - {{ formatTime(currentClass.scheduleEnd, '11:30') }} WIB</span>
            </span>
          </div>

          <div class="flex items-center gap-2 font-mono text-[10px] text-slate-500">
            <span class="px-2 py-0.5 rounded-sm bg-slate-100 border border-slate-200">
              Kapasitas {{ currentClass.capacity || 0 }} mhs
            </span>
            <span class="px-2 py-0.5 rounded-sm bg-slate-100 border border-slate-200 font-bold text-[#1E3A8A]">
              16 Pertemuan
            </span>
          </div>
        </div>
      </section>

      <!-- Strip Pemilih 16 Pertemuan Kompak (grid-cols-8) -->
      <section class="bg-white rounded-sm p-3 border border-slate-200 space-y-2">
        <div class="flex items-center justify-between text-xs font-inter px-1">
          <div class="flex items-center gap-2">
            <span class="text-xs font-mono font-bold uppercase tracking-wider text-slate-500">
              Struktur 16 Pertemuan
            </span>
            <span class="font-mono text-[10px] px-1.5 py-0.2 rounded-xs bg-[#1E3A8A] text-white font-bold">
              P-{{ selectedSessionNum }} Aktif
            </span>
          </div>
          <div class="flex items-center gap-2.5 text-[10px] font-mono text-slate-400">
            <span class="flex items-center gap-1">
              <span class="w-2 h-2 rounded-xs bg-amber-400"></span> P-8: UTS
            </span>
            <span class="flex items-center gap-1">
              <span class="w-2 h-2 rounded-xs bg-blue-500"></span> P-16: UAS
            </span>
          </div>
        </div>

        <!-- Grid 8 Kolom (2 Baris x 8 Pertemuan) Kompak & Nyaman di Layar Laptop -->
        <div class="grid grid-cols-8 gap-1.5">
          <button
            v-for="s in sessions"
            :key="s.id"
            type="button"
            @click="academicStore.selectSession(s.sessionNumber)"
            class="flex items-center justify-center gap-1 py-1.5 px-2 rounded-sm border transition text-xs font-inter focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488]"
            :class="selectedSessionNum === s.sessionNumber
              ? 'bg-[#1E3A8A] text-white border-[#1E3A8A] font-bold shadow-xs'
              : (s.sessionType === 'MIDTERM_EXAM'
                  ? 'bg-amber-50/70 border-amber-300 text-amber-900 hover:bg-amber-100'
                  : (s.sessionType === 'FINAL_EXAM'
                      ? 'bg-blue-50/70 border-blue-300 text-[#1E3A8A] hover:bg-blue-100'
                      : 'bg-slate-50/60 text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-100'))"
            :title="`Pertemuan ${s.sessionNumber}: ${s.title}`"
          >
            <span class="font-mono font-bold">P-{{ s.sessionNumber }}</span>
            <span
              v-if="s.status === 'IN_PROGRESS'"
              class="w-1.5 h-1.5 rounded-full shrink-0"
              :class="selectedSessionNum === s.sessionNumber ? 'bg-teal-300' : 'bg-emerald-500'"
              title="Sedang Berlangsung"
            ></span>
            <span
              v-if="s.sessionType === 'MIDTERM_EXAM' || s.sessionType === 'FINAL_EXAM'"
              class="text-[9px] font-mono font-bold uppercase ml-0.5"
              :class="selectedSessionNum === s.sessionNumber ? 'text-teal-200' : (s.sessionType === 'MIDTERM_EXAM' ? 'text-[#D97706]' : 'text-[#1E3A8A]')"
            >
              {{ s.sessionType === 'MIDTERM_EXAM' ? 'UTS' : 'UAS' }}
            </span>
          </button>
        </div>
      </section>

      <!-- Detail Pertemuan Terpilih (Active Session View) -->
      <section v-if="selectedSession" class="bg-white rounded-sm p-5 sm:p-7 shadow-none border border-slate-200 border-t-2 border-t-[#0D9488] space-y-6">
        <!-- Top Session Meta Bar -->
        <div class="flex flex-col sm:flex-row sm:items-center justify-between pb-5 border-b border-slate-100 gap-4">
          <div class="space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <span
                class="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold uppercase"
                :class="{
                  'bg-amber-100 text-amber-800 border border-amber-300': selectedSession.sessionType === 'MIDTERM_EXAM',
                  'bg-blue-100 text-academic-navy border border-blue-300': selectedSession.sessionType === 'FINAL_EXAM',
                  'bg-teal-50 text-scholarly-teal border border-teal-200': selectedSession.sessionType === 'REGULAR'
                }"
              >
                {{ selectedSession.sessionType === 'MIDTERM_EXAM' ? 'Ujian Tengah Semester (UTS)' : (selectedSession.sessionType === 'FINAL_EXAM' ? 'Ujian Akhir Semester (UAS)' : 'Sesi Perkuliahan Tatap Muka') }}
              </span>
              <span
                class="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold uppercase border"
                :class="sessionStatusMeta(selectedSession.status).badgeClass"
              >
                {{ sessionStatusMeta(selectedSession.status).label }}
              </span>
              <span class="text-xs text-slate-400 font-mono">Pertemuan Ke-{{ selectedSession.sessionNumber }} dari 16</span>
            </div>

            <h3 class="text-xl sm:text-2xl font-bold text-academic-navy font-jakarta">
              {{ selectedSession.title }}
            </h3>
          </div>

          <div class="flex flex-col sm:items-end gap-2">
            <div class="text-left sm:text-right font-inter text-xs space-y-0.5">
              <span class="text-slate-500 block">Jadwal Pelaksanaan</span>
              <span class="font-bold text-slate-800 block font-jakarta">
                {{ formatSessionDate(selectedSession.sessionDate) }}
              </span>
              <span class="font-mono text-scholarly-teal block">
                {{ formatTime(selectedSession.startTime, '08:00') }} - {{ formatTime(selectedSession.endTime, '10:30') }} WIB
              </span>
            </div>

            <button
              v-if="authStore.isLecturer || authStore.isAdmin"
              type="button"
              @click="handleOpenEditSession"
              class="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-academic-navy font-semibold text-[11px] font-jakarta transition inline-flex items-center gap-1.5 self-start sm:self-end"
            >
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
              </svg>
              <span>Edit Pertemuan / Ubah Status</span>
            </button>
          </div>
        </div>

        <!-- Silabus & Topik Perkuliahan -->
        <div class="space-y-3">
          <h4 class="text-xs font-mono font-bold text-slate-400 uppercase tracking-wider">
            Topik Bahasan & Rencana Pembelajaran Semester
          </h4>
          <div class="p-4 rounded-sm bg-[#F8FAFC] border border-slate-200 text-slate-700 text-sm font-inter leading-relaxed">
            <p v-if="selectedSession.topicDescription">
              {{ selectedSession.topicDescription }}
            </p>
            <p v-else-if="selectedSession.sessionType === 'MIDTERM_EXAM'">
              Evaluasi Ujian Tengah Semester (UTS) mencakup seluruh kompetensi dan capaian pembelajaran materi Pertemuan 1 hingga 7. Mahasiswa wajib hadir tepat waktu dengan token presensi ujian terverifikasi.
            </p>
            <p v-else-if="selectedSession.sessionType === 'FINAL_EXAM'">
              Evaluasi Ujian Akhir Semester (UAS) / Sidang Proyek Akhir mencakup seluruh implementasi arsitektur sistem, kode sumber, dan dokumentasi teknis yang dikembangkan sepanjang semester.
            </p>
            <p v-else>
              Sesi perkuliahan ke-{{ selectedSession.sessionNumber }} berfokus pada pendalaman teori, studi kasus rekayasa perangkat lunak, demonstrasi praktikum lab komputasi, serta latihan mandiri terstruktur.
            </p>
          </div>
        </div>

        <!-- Modul & Materi Ajar Pembelajaran (Distribusi Materi Mingguan) -->
        <div class="space-y-4">
          <div class="flex items-center justify-between flex-wrap gap-2">
            <div>
              <div class="flex items-center gap-2">
                <h4 class="text-xs font-bold text-slate-400 uppercase tracking-wider font-mono">
                  Distribusi Materi Pembelajaran Sesi {{ selectedSession.sessionNumber }}
                </h4>
                <span class="text-[10px] font-mono px-2 py-0.5 rounded bg-teal-50 text-scholarly-teal font-bold border border-teal-200">
                  {{ materials.length }} Materi
                </span>
              </div>
              <p class="text-[11px] text-slate-500 font-inter mt-0.5">
                Slide PDF, kode sumber, dan video pembelajaran resmi sesi ini.
              </p>
            </div>

            <div class="flex items-center gap-3">
              <!-- Indikator Progres Belajar Mahasiswa -->
              <div v-if="materials.length > 0" class="hidden sm:flex items-center gap-2 bg-slate-50 px-3 py-1.5 rounded-full border border-slate-200 text-xs font-inter">
                <span class="text-slate-500 text-[11px]">Progres Bacaan:</span>
                <span class="font-mono font-bold" :class="materialsProgressPercentage === 100 ? 'text-semantic-success' : 'text-academic-navy'">
                  {{ completedMaterialsCount }}/{{ materials.length }} ({{ materialsProgressPercentage }}%)
                </span>
              </div>

              <!-- Tombol Tambah Materi untuk Dosen / Admin -->
              <button
                v-if="authStore.isLecturer || authStore.isAdmin"
                type="button"
                @click="isAddModalOpen = true"
                class="px-3.5 py-1.5 rounded-xl bg-scholarly-teal hover:bg-teal-700 text-white font-semibold text-xs transition shadow-xs flex items-center gap-1.5 font-jakarta"
              >
                <span>+ Tambah Materi</span>
              </button>
            </div>
          </div>

          <!-- Loading State Materi -->
          <div v-if="isLoadingMaterials" class="p-6 text-center space-y-2">
            <div class="w-6 h-6 border-2 border-scholarly-teal border-t-transparent rounded-full animate-spin mx-auto"></div>
            <span class="text-xs text-slate-400 font-inter">Memuat materi perkuliahan...</span>
          </div>

          <!-- Empty State Materi -->
          <div v-else-if="materials.length === 0" class="p-8 text-center rounded-sm bg-[#F8FAFC] border border-slate-200 space-y-3">
            <div class="w-12 h-12 rounded-sm bg-white border border-slate-200 flex items-center justify-center mx-auto text-slate-400">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M2.25 13.5h3.86a2.25 2.25 0 012.012 1.244l.256.512a2.25 2.25 0 002.013 1.244h3.218a2.25 2.25 0 002.013-1.244l.256-.512a2.25 2.25 0 012.013-1.244h3.859m-19.5.338V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18v-4.162c0-.224-.034-.447-.1-.661L19.24 5.338a2.25 2.25 0 00-2.15-1.588H6.911a2.25 2.25 0 00-2.15 1.588L2.35 13.177a2.25 2.25 0 00-.1.661z" />
              </svg>
            </div>
            <div class="space-y-1">
              <h5 class="text-xs font-bold text-[#0F172A] font-jakarta">Belum Ada Materi Pembelajaran</h5>
              <p class="text-[11px] text-slate-500 font-inter max-w-sm mx-auto">
                {{ authStore.isLecturer || authStore.isAdmin ? 'Klik tombol "+ Tambah Materi" di atas untuk mengunggah slide PDF, kode sumber, atau tautan video.' : 'Dosen pengampu belum mengunggah materi untuk sesi perkuliahan ini.' }}
              </p>
            </div>
          </div>

          <!-- Grid Materi Perkuliahan -->
          <div v-else class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <div
              v-for="m in materials"
              :key="m.id"
              class="p-4 rounded-sm border transition space-y-3 font-inter flex flex-col justify-between"
              :class="m.isCompleted ? 'bg-emerald-50/40 border-emerald-300' : 'bg-white border-slate-200 hover:border-[#0D9488]'"
            >
              <div class="space-y-2">
                <!-- Top Badge Row -->
                <div class="flex items-center justify-between">
                  <span class="text-[10px] font-mono font-bold px-2 py-0.5 rounded uppercase bg-alabaster-slate text-slate-600 border border-slate-200">
                    {{ getMaterialTypeLabel(m.materialType) }}
                  </span>

                  <span v-if="m.fileSize" class="text-[10px] font-mono text-slate-400">
                    {{ formatFileSize(m.fileSize) }}
                  </span>
                </div>

                <!-- Judul & Deskripsi -->
                <div>
                  <h5 class="text-xs font-bold text-academic-navy font-jakarta line-clamp-2 leading-snug">
                    {{ m.title }}
                  </h5>
                  <p v-if="m.description" class="text-[11px] text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                    {{ m.description }}
                  </p>
                </div>
              </div>

              <!-- Action Buttons & Read Status -->
              <div class="pt-3 border-t border-slate-100 space-y-2">
                <div class="flex items-center gap-2">
                  <!-- Aksi 1: Video / Tautan Eksternal -> Buka Tautan di Tab Baru -->
                  <a
                    v-if="getMaterialActionKind(m) === 'link'"
                    :href="getMaterialExternalHref(m)"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="flex-1 py-1.5 px-2.5 rounded-xl bg-academic-navy/10 hover:bg-academic-navy/20 text-academic-navy font-bold text-[11px] transition text-center flex items-center justify-center gap-1.5 font-jakarta"
                  >
                    <span>Buka Tautan</span>
                    <svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25" />
                    </svg>
                  </a>

                  <!-- Aksi 2: Kode Sumber (.zip) -> Unduh Kode Tanpa PDF Viewer -->
                  <a
                    v-else-if="getMaterialActionKind(m) === 'code'"
                    :href="getMaterialDownloadUrl(m)"
                    download
                    class="flex-1 py-1.5 px-2.5 rounded-xl bg-academic-navy/10 hover:bg-academic-navy/20 text-academic-navy font-bold text-[11px] transition text-center flex items-center justify-center gap-1.5 font-jakarta"
                  >
                    <svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                    </svg>
                    <span>Unduh Kode</span>
                  </a>

                  <!-- Aksi 3: Slide / Dokumen -> Pratinjau PDF In-App & Unduh -->
                  <template v-else>
                    <button
                      type="button"
                      @click="handleOpenPdfPreview(m)"
                      class="flex-1 py-1.5 px-2.5 rounded-xl bg-scholarly-teal/10 hover:bg-scholarly-teal/20 text-scholarly-teal font-bold text-[11px] transition text-center flex items-center justify-center gap-1.5 font-jakarta"
                    >
                      <svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.964-7.178z" />
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      </svg>
                      <span>Pratinjau PDF</span>
                    </button>

                    <a
                      :href="getMaterialDownloadUrl(m)"
                      download
                      title="Unduh Berkas"
                      class="p-1.5 rounded-xl border border-slate-200 text-slate-500 hover:text-academic-navy hover:bg-slate-50 transition"
                    >
                      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                      </svg>
                    </a>
                  </template>

                  <!-- Tombol Hapus untuk Dosen / Admin -->
                  <button
                    v-if="authStore.isLecturer || authStore.isAdmin"
                    type="button"
                    @click="handleDeleteMaterial(m)"
                    title="Hapus Materi"
                    class="p-1.5 rounded-xl text-slate-400 hover:text-semantic-danger hover:bg-red-50 transition"
                  >
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>

                <!-- Tombol Status Bacaan Mahasiswa -->
                <button
                  type="button"
                  @click="handleToggleReadStatus(m)"
                  class="w-full py-1.5 px-2 rounded-xl text-[11px] font-medium transition flex items-center justify-center gap-1.5"
                  :class="m.isCompleted ? 'bg-emerald-100 text-emerald-800 font-bold' : 'bg-slate-100 hover:bg-slate-200 text-slate-600'"
                >
                  <span v-if="m.isCompleted">Selesai Dipelajari</span>
                  <span v-else>Tandai Selesai Dibaca</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- MANAJEMEN TUGAS & PENGUMPULAN BERKAS (Strict Server-Side Timestamp Validation) -->
        <div class="space-y-4 pt-4 border-t border-slate-100">
          <div class="flex items-center justify-between flex-wrap gap-2">
            <div>
              <div class="flex items-center gap-2">
                <h4 class="text-xs font-bold text-slate-400 uppercase tracking-wider font-mono">
                  Tugas Perkuliahan Sesi {{ selectedSession.sessionNumber }}
                </h4>
                <span class="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-50 text-amber-800 font-bold border border-amber-200">
                  {{ assignmentStore.assignments.length }} Tugas
                </span>
              </div>
              <p class="text-[11px] text-slate-500 font-inter mt-0.5">
                Pengumpulan berkas PDF/ZIP dengan validasi ketat batas normal (due_date) dan penutupan (cutoff_date).
              </p>
            </div>

            <!-- Tombol Buat Tugas untuk Dosen / Admin -->
            <button
              v-if="authStore.isLecturer || authStore.isAdmin"
              type="button"
              @click="isAddAssignmentOpen = true"
              class="px-3.5 py-1.5 rounded-xl bg-academic-navy hover:bg-blue-900 text-white font-semibold text-xs transition shadow-xs flex items-center gap-1.5 font-jakarta"
            >
              <span>+ Buat Tugas Baru</span>
            </button>
          </div>

          <!-- Loading State Tugas -->
          <div v-if="assignmentStore.isLoading" class="p-6 text-center space-y-2">
            <div class="w-6 h-6 border-2 border-academic-navy border-t-transparent rounded-full animate-spin mx-auto"></div>
            <span class="text-xs text-slate-400 font-inter">Memuat data tugas...</span>
          </div>

          <!-- Empty State Tugas -->
          <div v-else-if="assignmentStore.assignments.length === 0" class="p-8 text-center rounded-sm bg-[#F8FAFC] border border-slate-200 space-y-3">
            <div class="w-12 h-12 rounded-sm bg-white border border-slate-200 flex items-center justify-center mx-auto text-slate-400">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 12h6m-6 4h3m-3 4h6M7.5 4.5h9A2.25 2.25 0 0118.75 6.75v12a.75.75 0 01-.75.75h-12a.75.75 0 01-.75-.75v-12A2.25 2.25 0 017.5 4.5z" />
              </svg>
            </div>
            <div class="space-y-1">
              <h5 class="text-xs font-bold text-[#0F172A] font-jakarta">Belum Ada Tugas Pada Sesi Ini</h5>
              <p class="text-[11px] text-slate-500 font-inter max-w-sm mx-auto">
                {{ authStore.isLecturer || authStore.isAdmin ? 'Klik tombol "+ Buat Tugas Baru" untuk menambahkan penugasan dengan parameter due_date dan cutoff_date.' : 'Tidak ada tugas yang dijadwalkan untuk pertemuan ini.' }}
              </p>
            </div>
          </div>

          <!-- Grid Daftar Tugas Perkuliahan -->
          <div v-else class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div
              v-for="a in assignmentStore.assignments"
              :key="a.id"
              class="p-4 rounded-sm border transition space-y-4 font-inter flex flex-col justify-between"
              :class="a.isClosed ? 'bg-slate-50 border-slate-200' : 'bg-white border-slate-200 hover:border-[#1E3A8A] shadow-none'"
            >
              <div class="space-y-3">
                <!-- Top Row: Badge & Max Score -->
                <div class="flex items-center justify-between">
                  <div class="flex items-center gap-2">
                    <span class="px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase tracking-wider bg-blue-50 text-academic-navy border border-blue-200">
                      Tugas Sesi
                    </span>
                    <span class="text-[10px] font-mono text-slate-400">
                      Maks: {{ a.maxScore }} Poin
                    </span>
                  </div>

                  <!-- Status Tutup / Kadaluarsa -->
                  <span
                    v-if="a.isClosed"
                    class="px-2 py-0.5 rounded font-mono text-[10px] font-bold bg-red-100 text-semantic-danger border border-red-200 uppercase"
                  >
                    Penutupan Berakhir
                  </span>
                  <span
                    v-else-if="a.isExpired"
                    class="px-2 py-0.5 rounded font-mono text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200 uppercase"
                  >
                    Batas Normal Lewat
                  </span>
                  <span
                    v-else
                    class="px-2 py-0.5 rounded font-mono text-[10px] font-bold bg-emerald-100 text-semantic-success border border-emerald-200 uppercase"
                  >
                    Pengumpulan Aktif
                  </span>
                </div>

                <!-- Judul & Deskripsi -->
                <div>
                  <h5 class="text-sm font-bold text-academic-navy font-jakarta leading-snug">
                    {{ a.title }}
                  </h5>
                  <p v-if="a.description" class="text-xs text-slate-600 mt-1 line-clamp-2 leading-relaxed">
                    {{ a.description }}
                  </p>
                </div>

                <!-- Jadwal Batas Waktu Normal vs Cutoff Date -->
                <div class="p-3 rounded-xl bg-alabaster-slate border border-slate-200 text-xs space-y-1.5 font-mono">
                  <div class="flex items-center justify-between">
                    <span class="text-slate-500">Batas Normal (due_date):</span>
                    <span class="font-bold text-academic-navy">
                      {{ new Date(a.dueDate).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) }} WIB
                    </span>
                  </div>

                  <div v-if="a.cutoffDate" class="flex items-center justify-between text-slate-600">
                    <span class="text-slate-500">Batas Akhir Susulan:</span>
                    <span class="font-bold text-amber-800">
                      {{ new Date(a.cutoffDate).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) }} WIB
                    </span>
                  </div>

                  <div class="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-200/60">
                    <span>Format: {{ a.allowedFileTypes.toUpperCase() }}</span>
                    <span>Maks: {{ a.maxFileSizeMb }} MB</span>
                  </div>
                </div>

                <!-- Bagian Status Mahasiswa -->
                <div v-if="authStore.isStudent" class="pt-2 border-t border-slate-100">
                  <!-- State Sudah Dikumpulkan -->
                  <div v-if="a.mySubmission" class="p-3 rounded-xl bg-emerald-50/50 border border-emerald-200 space-y-2">
                    <div class="flex items-center justify-between">
                      <span class="text-[11px] font-bold text-slate-700 font-jakarta">Pengumpulanmu:</span>
                      <!-- Status Ketepatan Waktu: Tepat Waktu vs Terlambat -->
                      <span
                        class="px-2 py-0.5 rounded font-mono text-[10px] font-bold text-white uppercase"
                        :style="{ backgroundColor: a.mySubmission.timingColor }"
                      >
                        ● {{ a.mySubmission.timingLabel }}
                      </span>
                    </div>

                    <div class="text-[11px] text-slate-500 font-mono">
                      <span>Terkirim: {{ new Date(a.mySubmission.submittedAt).toLocaleTimeString('id-ID') }} WIB</span>
                      <span v-if="a.mySubmission.fileName" class="block truncate">Berkas: {{ a.mySubmission.fileName }}</span>
                    </div>

                    <!-- Nilai Mahasiswa jika sudah dinilai -->
                    <div v-if="a.mySubmission.status === 'GRADED'" class="pt-1.5 border-t border-emerald-200/60 flex items-center justify-between">
                      <span class="text-[11px] text-slate-600">Nilai Tugas:</span>
                      <span class="font-bold font-mono text-scholarly-teal text-xs">
                        {{ a.mySubmission.score }} / {{ a.maxScore }}
                      </span>
                    </div>
                  </div>

                  <!-- State Belum Mengumpulkan -->
                  <div v-else class="text-center py-2 text-xs text-slate-500 font-inter">
                    Kamu belum mengumpulkan tugas ini.
                  </div>
                </div>
              </div>

              <!-- Action Row Buttons -->
              <div class="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <!-- Dosen Controls -->
                <template v-if="authStore.isLecturer || authStore.isAdmin">
                  <button
                    type="button"
                    @click="handleOpenGradingSubmissions(a.id)"
                    class="flex-1 py-2 px-3 rounded-xl bg-scholarly-teal hover:bg-teal-700 text-white font-semibold text-xs font-jakarta transition flex items-center justify-center gap-1.5 shadow-2xs"
                  >
                    <span>Nilai Berkas ({{ a.submissionCount || 0 }})</span>
                  </button>

                  <button
                    type="button"
                    @click="handleOpenOverviewModal(a)"
                    class="py-2 px-3 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold text-xs font-jakarta transition flex items-center justify-center gap-1.5"
                    title="Ikhtisar Pengumpulan"
                  >
                    <span>Ikhtisar</span>
                  </button>

                  <button
                    type="button"
                    @click="handleDeleteAssignment(a)"
                    title="Hapus Tugas"
                    class="p-2 rounded-xl text-slate-400 hover:text-semantic-danger hover:bg-red-50 transition"
                  >
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </template>

                <!-- Mahasiswa Controls -->
                <template v-else>
                  <button
                    v-if="a.isClosed"
                    type="button"
                    disabled
                    class="w-full py-2 px-3 rounded-xl bg-slate-100 text-slate-400 font-semibold text-xs font-jakarta cursor-not-allowed"
                  >
                    Pengumpulan Ditutup (Batas Akhir Telah Lewat)
                  </button>

                  <button
                    v-else
                    type="button"
                    @click="handleOpenSubmitModal(a)"
                    class="w-full py-2 px-3 rounded-xl text-white font-semibold text-xs font-jakarta transition shadow-xs flex items-center justify-center gap-1.5"
                    :class="a.isExpired ? 'bg-semantic-danger hover:bg-red-700' : 'bg-scholarly-teal hover:bg-teal-700'"
                  >
                    <span v-if="a.mySubmission">Unggah Ulang Berkas Tugas</span>
                    <span v-else-if="a.isExpired">Kumpulkan Tugas (Terlambat)</span>
                    <span v-else>Kumpulkan Tugas</span>
                  </button>
                </template>
              </div>
            </div>
          </div>
        </div>

        <!-- ============================================== -->
        <!-- BAGIAN 3: UJIAN & KUIS PERKULIAHAN (FASE 3)    -->
        <!-- ============================================== -->
        <div class="space-y-4 pt-2">
          <div class="flex items-center justify-between flex-wrap gap-2">
            <div class="flex items-center space-x-2">
              <span class="w-2 h-4 rounded-full bg-academic-navy"></span>
              <h4 class="text-sm font-bold text-academic-navy font-jakarta tracking-tight">
                Ujian &amp; Evaluasi Sesi (Kuis / UTS / UAS)
              </h4>
              <span class="text-xs font-mono font-semibold text-slate-500">
                ({{ quizStore.sessionQuizzes.length }})
              </span>
            </div>

            <button
              v-if="authStore.isLecturer || authStore.isAdmin"
              type="button"
              @click="handleOpenCreateQuiz"
              class="px-3.5 py-1.5 rounded-xl bg-academic-navy hover:bg-blue-900 text-white font-semibold text-xs transition shadow-xs flex items-center gap-1.5 font-jakarta"
            >
              <span>+ Buat Kuis / Ujian</span>
            </button>
          </div>

          <!-- Empty State Ujian -->
          <div
            v-if="quizStore.sessionQuizzes.length === 0"
            class="p-8 rounded-sm border border-dashed border-slate-300 bg-slate-50/50 text-center space-y-2"
          >
            <svg class="w-6 h-6 mx-auto text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 12h6m-6 4h3m-3 4h6M7.5 4.5h9A2.25 2.25 0 0118.75 6.75v12a.75.75 0 01-.75.75h-12a.75.75 0 01-.75-.75v-12A2.25 2.25 0 017.5 4.5z" />
            </svg>
            <p class="text-xs font-bold text-slate-700 font-jakarta">
              Tidak Ada Ujian Aktif pada Sesi Ini
            </p>
            <p class="text-[11px] text-slate-500 font-inter max-w-md mx-auto">
              {{ selectedSession?.sessionType === 'MIDTERM_EXAM' ? 'Sesi ini dijadwalkan untuk Evaluasi Ujian Tengah Semester (UTS).' : (selectedSession?.sessionType === 'FINAL_EXAM' ? 'Sesi ini dijadwalkan untuk Evaluasi Ujian Akhir Semester (UAS).' : 'Kuis mingguan dapat diselenggarakan pada pertemuan reguler sesuai silabus.') }}
            </p>
          </div>

          <!-- Grid Daftar Kuis & Ujian -->
          <div v-else class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div
              v-for="q in quizStore.sessionQuizzes"
              :key="q.id"
              class="p-4 rounded-sm border border-slate-200 bg-white hover:border-[#1E3A8A] transition space-y-4 font-inter shadow-none flex flex-col justify-between"
            >
              <div class="space-y-3">
                <div class="flex items-center justify-between">
                  <div class="flex items-center gap-2">
                    <span
                      class="px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase tracking-wider bg-alabaster-slate text-slate-600 border border-slate-200"
                    >
                      {{ q.quizType }}
                    </span>
                    <span class="text-[10px] font-mono text-slate-400">
                      {{ q.durationMinutes }} Menit • {{ q.questionsCount }} Soal
                    </span>
                  </div>

                  <div class="flex items-center gap-1.5">
                    <span
                      v-if="authStore.isLecturer || authStore.isAdmin"
                      class="px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase border"
                      :class="q.isPublished ? 'bg-teal-50 text-scholarly-teal border-teal-200' : 'bg-amber-50 text-amber-800 border-amber-200'"
                    >
                      {{ q.isPublished ? 'Terpublikasi' : 'Draft' }}
                    </span>
                    <span
                      class="px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase"
                      :class="q.accessStatus === 'ACTIVE' ? 'bg-emerald-100 text-semantic-success' : (q.accessStatus === 'UPCOMING' ? 'bg-blue-100 text-blue-800' : 'bg-slate-100 text-slate-500')"
                    >
                      {{ q.accessStatus === 'ACTIVE' ? 'Sedang Berlangsung' : (q.accessStatus === 'UPCOMING' ? 'Belum Dimulai' : 'Ujian Ditutup') }}
                    </span>
                  </div>
                </div>

                <div>
                  <h5 class="text-sm font-bold text-academic-navy font-jakarta leading-snug">
                    {{ q.title }}
                  </h5>
                  <p v-if="q.description" class="text-xs text-slate-600 mt-1 line-clamp-2 leading-relaxed">
                    {{ q.description }}
                  </p>
                </div>

                <!-- Info Jadwal & Passing Score -->
                <div class="p-3 rounded-xl bg-alabaster-slate border border-slate-200 text-xs space-y-1.5 font-mono">
                  <div class="flex items-center justify-between">
                    <span class="text-slate-500">Mulai:</span>
                    <span class="font-bold text-slate-700">
                      {{ new Date(q.startTime).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) }}
                    </span>
                  </div>
                  <div class="flex items-center justify-between">
                    <span class="text-slate-500">Selesai:</span>
                    <span class="font-bold text-slate-700">
                      {{ new Date(q.endTime).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) }}
                    </span>
                  </div>
                  <div class="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-200/60">
                    <span>Maks: {{ q.maxScore }} Poin</span>
                    <span>Kelulusan: {{ q.passingScore }} Poin</span>
                  </div>
                </div>

                <!-- Hasil Mahasiswa jika sudah pernah mencoba -->
                <div v-if="authStore.isStudent && q.myLatestAttempt" class="p-3 rounded-xl bg-emerald-50/50 border border-emerald-200 space-y-1 text-xs">
                  <div class="flex items-center justify-between">
                    <span class="font-bold text-slate-700 font-jakarta">Status Ujianmu:</span>
                    <span class="font-mono font-bold text-[10px] px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                      {{ q.myLatestAttempt.status }}
                    </span>
                  </div>
                  <div class="flex items-center justify-between font-mono pt-1">
                    <span class="text-slate-500">Nilai Akhir:</span>
                    <span class="font-bold text-academic-navy text-sm">
                      {{ q.myLatestAttempt.score || q.myLatestAttempt.autoScore || '0.00' }} / {{ q.maxScore }}
                    </span>
                  </div>
                </div>
              </div>

              <!-- Action Row Buttons -->
              <div class="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <!-- Dosen Controls -->
                <template v-if="authStore.isLecturer || authStore.isAdmin">
                  <button
                    type="button"
                    @click="handleOpenGradingQuizAttempts(q.id)"
                    class="flex-1 py-2 px-3 rounded-xl bg-academic-navy hover:bg-blue-900 text-white font-semibold text-xs font-jakarta transition flex items-center justify-center gap-1.5 shadow-xs"
                  >
                    <span>Koreksi Jawaban</span>
                  </button>

                  <button
                    type="button"
                    @click="handleOpenEditQuiz(q)"
                    title="Edit Kuis / Ujian"
                    class="py-2 px-3 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold text-xs font-jakarta transition"
                  >
                    Edit
                  </button>

                  <button
                    type="button"
                    @click="handleDeleteQuiz(q)"
                    title="Hapus Kuis / Ujian"
                    class="p-2 rounded-xl text-slate-400 hover:text-semantic-danger hover:bg-red-50 transition"
                  >
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </template>

                <!-- Mahasiswa Controls -->
                <template v-else>
                  <button
                    type="button"
                    @click="handleStartExam(q.id)"
                    :disabled="q.accessStatus !== 'ACTIVE'"
                    class="w-full py-2.5 px-3 rounded-xl text-white font-bold text-xs font-jakarta transition shadow-xs flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:pointer-events-none"
                    :class="q.accessStatus === 'ACTIVE' ? 'bg-scholarly-teal hover:bg-teal-700' : 'bg-slate-300 text-slate-500'"
                  >
                    <span v-if="q.myLatestAttempt && q.myLatestAttempt.status === 'IN_PROGRESS'">Lanjutkan Ujian Daring</span>
                    <span v-else-if="q.accessStatus === 'ACTIVE'">Mulai Kerjakan Ujian Daring</span>
                    <span v-else>Ujian Belum Dibuka / Selesai</span>
                  </button>
                </template>
              </div>
            </div>
          </div>
        </div>

        <!-- Bobot Komponen Penilaian Sesi Terkait -->
        <div class="p-4 rounded-sm bg-[#F8FAFC] border border-slate-200 flex items-center justify-between flex-wrap gap-3">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-sm bg-white text-[#0D9488] border border-slate-200 flex items-center justify-center shrink-0">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            </div>
            <div>
              <h5 class="text-xs font-bold text-academic-navy font-jakarta">
                Bobot Evaluasi Kelas (Total {{ totalWeightPercentage }}%)
              </h5>
              <p class="text-[11px] text-slate-600 font-inter">
                Komponen penilaian yang berlaku seragam untuk seluruh sesi kelas ini.
              </p>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <span
              v-for="w in dynamicGradeWeights"
              :key="w.key"
              class="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-white text-slate-700 border border-slate-200"
            >
              {{ w.label }}: {{ w.percentage }}%
            </span>
          </div>
        </div>
      </section>
    </div>

    <!-- Modal Pratinjau PDF In-App -->
    <PdfViewerModal
      :is-open="isPdfModalOpen"
      :title="previewPdfTitle"
      :pdf-url="previewPdfUrl"
      @close="isPdfModalOpen = false"
    />

    <!-- Modal Tambah Materi (Dosen / Admin) -->
    <AddMaterialModal
      v-if="selectedSession"
      :is-open="isAddModalOpen"
      :session-id="selectedSession.id"
      :session-number="selectedSession.sessionNumber"
      @close="isAddModalOpen = false"
      @created="fetchMaterials(selectedSession?.id)"
    />

    <!-- Modal Buat Tugas Baru (Dosen / Admin) -->
    <AddAssignmentModal
      v-if="currentClass && selectedSession"
      :is-open="isAddAssignmentOpen"
      :class-id="currentClass.id"
      :session-id="selectedSession.id"
      :session-number="selectedSession.sessionNumber"
      @close="isAddAssignmentOpen = false"
      @created="fetchAssignments(selectedSession?.id)"
    />

    <!-- Modal Kumpulkan Tugas Berkas PDF/ZIP (Mahasiswa) -->
    <SubmitAssignmentModal
      :is-open="isSubmitAssignmentOpen"
      :assignment="selectedAssignmentForSubmit"
      @close="isSubmitAssignmentOpen = false"
      @submitted="fetchAssignments(selectedSession?.id)"
    />

    <!-- Modal Ikhtisar & Penilaian Pengumpulan Mahasiswa (Dosen / Admin) -->
    <AssignmentSubmissionsModal
      :is-open="isOverviewModalOpen"
      :overview="assignmentStore.currentOverview"
      @close="isOverviewModalOpen = false"
      @graded="fetchAssignments(selectedSession?.id)"
    />

    <!-- Modal Penilaian Berkas Tugas & Rubrik (Dosen / Admin - Fase 3) -->
    <GradingSubmissionsModal
      :is-open="isGradingSubmissionsOpen"
      :assignment-id="selectedAssignmentIdForGrading"
      @close="isGradingSubmissionsOpen = false"
    />

    <!-- Modal Penilaian Ujian Daring & Esai (Dosen / Admin - Fase 3) -->
    <GradingQuizAttemptsModal
      :is-open="isGradingQuizAttemptsOpen"
      :quiz-id="selectedQuizIdForGrading"
      @close="isGradingQuizAttemptsOpen = false"
    />

    <!-- Modal Buat & Edit Kuis / Ujian (Dosen / Admin - Phase 2) -->
    <AddQuizModal
      v-if="currentClass && selectedSession"
      :is-open="isAddQuizOpen"
      :class-id="currentClass.id"
      :session-id="selectedSession.id"
      :session-number="selectedSession.sessionNumber"
      :edit-quiz="selectedQuizForEdit"
      @close="isAddQuizOpen = false"
    />

    <!-- Modal Edit Pertemuan & Ubah Status Sesi (Dosen / Admin - Phase 2) -->
    <div
      v-if="isEditSessionOpen && selectedSession"
      class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-deep-ink/60 backdrop-blur-xs transition-opacity"
      @click.self="isEditSessionOpen = false"
    >
      <div class="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
        <div class="bg-academic-navy text-white px-6 py-4 flex items-center justify-between shrink-0">
          <div>
            <span class="text-[10px] font-mono uppercase tracking-widest text-teal-300 font-bold">
              Manajemen Pertemuan &bull; P-{{ selectedSession.sessionNumber }}
            </span>
            <h3 class="text-base font-bold font-jakarta">
              Edit Topik &amp; Status Pertemuan
            </h3>
          </div>
          <button
            type="button"
            @click="isEditSessionOpen = false"
            class="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition"
          >
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div v-if="editSessionError" class="px-6 py-3 bg-red-50 text-semantic-danger text-xs border-b border-red-200 font-inter">
          {{ editSessionError }}
        </div>

        <form @submit.prevent="handleSaveSession" class="p-6 space-y-4 overflow-y-auto text-xs font-inter">
          <!-- Status Pertemuan -->
          <div class="space-y-1.5">
            <label class="block font-semibold text-slate-700 font-jakarta">Status Pertemuan</label>
            <div class="grid grid-cols-3 gap-2">
              <button
                type="button"
                @click="editSessionStatus = 'SCHEDULED'"
                class="py-2 px-3 rounded-xl border font-semibold text-[11px] font-jakarta transition"
                :class="editSessionStatus === 'SCHEDULED'
                  ? 'bg-blue-50 border-blue-400 text-blue-800 ring-1 ring-blue-300'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'"
              >
                Terjadwal
              </button>
              <button
                type="button"
                @click="editSessionStatus = 'IN_PROGRESS'"
                class="py-2 px-3 rounded-xl border font-semibold text-[11px] font-jakarta transition"
                :class="editSessionStatus === 'IN_PROGRESS'
                  ? 'bg-emerald-50 border-emerald-400 text-emerald-800 ring-1 ring-emerald-300'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'"
              >
                Berlangsung
              </button>
              <button
                type="button"
                @click="editSessionStatus = 'COMPLETED'"
                class="py-2 px-3 rounded-xl border font-semibold text-[11px] font-jakarta transition"
                :class="editSessionStatus === 'COMPLETED'
                  ? 'bg-slate-100 border-slate-400 text-slate-800 ring-1 ring-slate-300'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'"
              >
                Selesai
              </button>
            </div>
          </div>

          <!-- Judul Pertemuan -->
          <div class="space-y-1.5">
            <label class="block font-semibold text-slate-700 font-jakarta">
              Judul Pertemuan <span class="text-semantic-danger">*</span>
            </label>
            <input
              v-model="editSessionTitle"
              type="text"
              required
              class="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-scholarly-teal text-xs"
            />
          </div>

          <!-- Tanggal Pertemuan -->
          <div class="space-y-1.5">
            <label class="block font-semibold text-slate-700 font-jakarta">
              Tanggal Pelaksanaan
            </label>
            <input
              v-model="editSessionDate"
              type="date"
              required
              class="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-scholarly-teal font-mono text-xs"
            />
          </div>

          <!-- Deskripsi Topik -->
          <div class="space-y-1.5">
            <label class="block font-semibold text-slate-700 font-jakarta">
              Deskripsi Topik &amp; Rencana Pembelajaran
            </label>
            <textarea
              v-model="editSessionTopic"
              rows="4"
              placeholder="Ringkasan materi dan capaian pembelajaran pada pertemuan ini..."
              class="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-scholarly-teal text-xs"
            ></textarea>
          </div>
        </form>

        <div class="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            @click="isEditSessionOpen = false"
            class="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 font-semibold text-xs font-jakarta hover:bg-slate-100 transition"
          >
            Batal
          </button>
          <button
            type="button"
            @click="handleSaveSession"
            :disabled="isSavingSession"
            class="px-5 py-2 rounded-xl bg-academic-navy hover:bg-blue-900 text-white font-bold text-xs font-jakarta transition shadow-xs flex items-center gap-2 disabled:opacity-50"
          >
            <span v-if="isSavingSession" class="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
            <span>Simpan Perubahan</span>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
