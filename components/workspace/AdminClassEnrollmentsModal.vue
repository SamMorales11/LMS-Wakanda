<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useAcademicStore } from '~/stores/useAcademicStore'
import { useUserStore } from '~/stores/useUserStore'
import type { CourseClassDto, ClassEnrollmentStudentDto } from '~/types'

const props = defineProps<{
  isOpen: boolean
  courseClass: CourseClassDto | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'updated'): void
}>()

const academicStore = useAcademicStore()
const userStore = useUserStore()

const enrolledList = ref<ClassEnrollmentStudentDto[]>([])
const selectedStudentIds = ref<string[]>([])
const enrolledSearch = ref('')
const candidateSearch = ref('')

const isLoading = ref(false)
const isMutating = ref(false)
const actionError = ref<string | null>(null)
const actionFeedback = ref<string | null>(null)

const enrolledIdSet = computed(() => new Set(enrolledList.value.map((e) => e.studentId)))

const filteredEnrolled = computed(() => {
  const q = enrolledSearch.value.trim().toLowerCase()
  if (!q) return enrolledList.value
  return enrolledList.value.filter(
    (e) =>
      e.studentName.toLowerCase().includes(q) ||
      e.studentEmail.toLowerCase().includes(q) ||
      (e.studentNim && e.studentNim.toLowerCase().includes(q))
  )
})

const candidateStudents = computed(() => {
  const q = candidateSearch.value.trim().toLowerCase()
  return userStore.users
    .filter((u) => u.role === 'student' && u.isActive && !enrolledIdSet.value.has(u.id))
    .filter((u) => {
      if (!q) return true
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.nimNidn && u.nimNidn.toLowerCase().includes(q))
      )
    })
})

const loadEnrollmentData = async () => {
  if (!props.courseClass?.id) return
  isLoading.value = true
  actionError.value = null
  actionFeedback.value = null
  selectedStudentIds.value = []

  try {
    const [enrolled] = await Promise.all([
      academicStore.fetchClassEnrollments(props.courseClass.id),
      userStore.users.length === 0 ? userStore.fetchUsers() : Promise.resolve()
    ])
    enrolledList.value = enrolled
  } catch (err: any) {
    actionError.value = err.message || 'Gagal memuat daftar peserta kelas'
  } finally {
    isLoading.value = false
  }
}

watch(
  () => [props.isOpen, props.courseClass?.id],
  ([open]) => {
    if (open && props.courseClass?.id) {
      loadEnrollmentData()
    }
  },
  { immediate: true }
)

const toggleCandidate = (studentId: string) => {
  const idx = selectedStudentIds.value.indexOf(studentId)
  if (idx === -1) {
    selectedStudentIds.value.push(studentId)
  } else {
    selectedStudentIds.value.splice(idx, 1)
  }
}

const handleEnrollSelected = async () => {
  if (!props.courseClass?.id || selectedStudentIds.value.length === 0) return
  isMutating.value = true
  actionError.value = null
  actionFeedback.value = null

  try {
    const count = selectedStudentIds.value.length
    await academicStore.enrollStudents(props.courseClass.id, [...selectedStudentIds.value])
    enrolledList.value = await academicStore.fetchClassEnrollments(props.courseClass.id)
    selectedStudentIds.value = []
    actionFeedback.value = `${count} mahasiswa berhasil didaftarkan ke kelas.`
    emit('updated')
  } catch (err: any) {
    actionError.value = err.message || 'Gagal mendaftarkan mahasiswa'
  } finally {
    isMutating.value = false
  }
}

const handleQuickEnrollOne = async (studentId: string) => {
  if (!props.courseClass?.id) return
  isMutating.value = true
  actionError.value = null
  actionFeedback.value = null

  try {
    await academicStore.enrollStudents(props.courseClass.id, [studentId])
    enrolledList.value = await academicStore.fetchClassEnrollments(props.courseClass.id)
    selectedStudentIds.value = selectedStudentIds.value.filter((id) => id !== studentId)
    actionFeedback.value = 'Mahasiswa berhasil ditambahkan ke kelas.'
    emit('updated')
  } catch (err: any) {
    actionError.value = err.message || 'Gagal mendaftarkan mahasiswa'
  } finally {
    isMutating.value = false
  }
}

const handleUnenroll = async (student: ClassEnrollmentStudentDto) => {
  if (!props.courseClass?.id) return
  if (!confirm(`Keluarkan '${student.studentName}' dari kelas ${props.courseClass.courseCode} ${props.courseClass.code}?`)) {
    return
  }

  isMutating.value = true
  actionError.value = null
  actionFeedback.value = null

  try {
    await academicStore.unenrollStudent(props.courseClass.id, student.studentId)
    enrolledList.value = enrolledList.value.filter((e) => e.studentId !== student.studentId)
    actionFeedback.value = `'${student.studentName}' telah dikeluarkan dari kelas.`
    emit('updated')
  } catch (err: any) {
    actionError.value = err.message || 'Gagal mengeluarkan mahasiswa'
  } finally {
    isMutating.value = false
  }
}
</script>

<template>
  <div
    v-if="isOpen && courseClass"
    class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-deep-ink/60 backdrop-blur-xs transition-opacity"
    @click.self="emit('close')"
  >
    <div class="relative w-full max-w-4xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
      <!-- Header -->
      <div class="bg-academic-navy text-white px-6 py-4 flex items-center justify-between shrink-0">
        <div>
          <span class="text-[10px] font-mono uppercase tracking-widest text-teal-300 font-bold">
            Kelola Peserta Kelas &bull; Kuota {{ enrolledList.length }} / {{ courseClass.capacity }} Mahasiswa
          </span>
          <h3 class="text-base font-bold font-jakarta">
            {{ courseClass.courseCode }} &middot; {{ courseClass.courseName }} (Kelas {{ courseClass.code }})
          </h3>
        </div>
        <button
          type="button"
          @click="emit('close')"
          class="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition"
        >
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      <!-- Feedback & Error Alerts -->
      <div v-if="actionError" class="px-6 py-2.5 bg-red-50 text-semantic-danger text-xs border-b border-red-200 font-inter">
        {{ actionError }}
      </div>
      <div v-if="actionFeedback" class="px-6 py-2.5 bg-emerald-50 text-emerald-700 text-xs border-b border-emerald-200 font-inter">
        {{ actionFeedback }}
      </div>

      <!-- Loading -->
      <div v-if="isLoading" class="p-12 text-center space-y-3 flex-1">
        <div class="w-8 h-8 border-2 border-scholarly-teal border-t-transparent rounded-full animate-spin mx-auto"></div>
        <p class="text-xs text-slate-500 font-inter">Memuat daftar mahasiswa terdaftar...</p>
      </div>

      <!-- Split 2-Column Body -->
      <div v-else class="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs font-inter">
        <!-- Kolom Kiri: Peserta Terdaftar -->
        <div class="flex flex-col border border-slate-200 rounded-2xl overflow-hidden bg-slate-50/40 max-h-[520px]">
          <div class="p-3.5 bg-white border-b border-slate-200 space-y-2 shrink-0">
            <div class="flex items-center justify-between">
              <h4 class="font-bold text-academic-navy font-jakarta text-xs">
                Mahasiswa Terdaftar ({{ enrolledList.length }})
              </h4>
              <span class="font-mono text-[10px] px-2 py-0.5 rounded bg-teal-50 text-scholarly-teal border border-teal-200 font-bold">
                Sisa Kuota: {{ Math.max(0, courseClass.capacity - enrolledList.length) }}
              </span>
            </div>
            <input
              v-model="enrolledSearch"
              type="text"
              placeholder="Cari peserta terdaftar..."
              class="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:ring-1 focus:ring-scholarly-teal"
            />
          </div>

          <div class="flex-1 overflow-y-auto divide-y divide-slate-100 bg-white">
            <div v-if="filteredEnrolled.length === 0" class="p-8 text-center text-slate-400">
              Belum ada mahasiswa terdaftar sesuai pencarian.
            </div>
            <div
              v-for="st in filteredEnrolled"
              :key="st.id"
              class="px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-slate-50"
            >
              <div class="min-w-0">
                <p class="font-bold text-slate-800 font-jakarta truncate">{{ st.studentName }}</p>
                <p class="text-[10px] font-mono text-slate-500 truncate">
                  {{ st.studentNim || '—' }} &bull; {{ st.studentEmail }}
                </p>
              </div>
              <button
                type="button"
                @click="handleUnenroll(st)"
                :disabled="isMutating"
                class="px-2.5 py-1 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-[11px] font-semibold transition shrink-0 disabled:opacity-50"
              >
                Keluarkan
              </button>
            </div>
          </div>
        </div>

        <!-- Kolom Kanan: Tambah Mahasiswa Baru -->
        <div class="flex flex-col border border-slate-200 rounded-2xl overflow-hidden bg-slate-50/40 max-h-[520px]">
          <div class="p-3.5 bg-white border-b border-slate-200 space-y-2 shrink-0">
            <div class="flex items-center justify-between gap-2">
              <h4 class="font-bold text-academic-navy font-jakarta text-xs">
                Tambahkan Mahasiswa ({{ candidateStudents.length }} Tersedia)
              </h4>
              <button
                v-if="selectedStudentIds.length > 0"
                type="button"
                @click="handleEnrollSelected"
                :disabled="isMutating"
                class="px-3 py-1 rounded-lg bg-scholarly-teal hover:bg-teal-700 text-white font-bold text-[11px] transition shrink-0 disabled:opacity-50"
              >
                Daftarkan ({{ selectedStudentIds.length }})
              </button>
            </div>
            <input
              v-model="candidateSearch"
              type="text"
              placeholder="Cari nama, NIM, atau email mahasiswa..."
              class="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:ring-1 focus:ring-scholarly-teal"
            />
          </div>

          <div class="flex-1 overflow-y-auto divide-y divide-slate-100 bg-white">
            <div v-if="candidateStudents.length === 0" class="p-8 text-center text-slate-400">
              Seluruh mahasiswa aktif sudah terdaftar di kelas ini atau tidak ditemukan.
            </div>
            <div
              v-for="cand in candidateStudents"
              :key="cand.id"
              class="px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-slate-50"
            >
              <label class="flex items-center gap-2.5 min-w-0 cursor-pointer flex-1">
                <input
                  type="checkbox"
                  :checked="selectedStudentIds.includes(cand.id)"
                  @change="toggleCandidate(cand.id)"
                  class="rounded text-scholarly-teal focus:ring-scholarly-teal shrink-0"
                />
                <div class="min-w-0">
                  <p class="font-bold text-slate-800 font-jakarta truncate">{{ cand.name }}</p>
                  <p class="text-[10px] font-mono text-slate-500 truncate">
                    {{ cand.nimNidn || '—' }} &bull; {{ cand.email }}
                  </p>
                </div>
              </label>

              <button
                type="button"
                @click="handleQuickEnrollOne(cand.id)"
                :disabled="isMutating"
                class="px-2.5 py-1 rounded-lg bg-academic-navy hover:bg-blue-900 text-white text-[11px] font-semibold transition shrink-0 disabled:opacity-50"
              >
                + Tambah
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Footer -->
      <div class="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end shrink-0">
        <button
          type="button"
          @click="emit('close')"
          class="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 font-semibold text-xs font-jakarta hover:bg-slate-100 transition"
        >
          Tutup
        </button>
      </div>
    </div>
  </div>
</template>
