<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useAcademicStore } from '~/stores/useAcademicStore'
import { useUserStore } from '~/stores/useUserStore'
import type { CourseClassDto } from '~/types'

const props = defineProps<{
  isOpen: boolean
  editClass?: CourseClassDto | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'saved'): void
}>()

const academicStore = useAcademicStore()
const userStore = useUserStore()

const isEditMode = computed(() => Boolean(props.editClass?.id))

const courseId = ref('')
const academicTermId = ref('')
const code = ref('A')
const capacity = ref(40)
const room = ref('')
const scheduleDay = ref('MONDAY')
const scheduleStart = ref('08:00')
const scheduleEnd = ref('10:30')
const lecturerId = ref('')
const isActive = ref(true)

const isLoadingData = ref(false)
const isSubmitting = ref(false)
const formError = ref<string | null>(null)

const lecturers = computed(() => userStore.users.filter((u) => u.role === 'lecturer'))

const DAYS = [
  { value: 'MONDAY', label: 'Senin' },
  { value: 'TUESDAY', label: 'Selasa' },
  { value: 'WEDNESDAY', label: 'Rabu' },
  { value: 'THURSDAY', label: 'Kamis' },
  { value: 'FRIDAY', label: 'Jumat' },
  { value: 'SATURDAY', label: 'Sabtu' }
]

const loadDependencies = async () => {
  isLoadingData.value = true
  try {
    await Promise.all([
      academicStore.courses.length === 0 ? academicStore.fetchCourses() : Promise.resolve(),
      academicStore.terms.length === 0 ? academicStore.fetchAllTerms() : Promise.resolve(),
      userStore.users.length === 0 ? userStore.fetchUsers() : Promise.resolve()
    ])
  } finally {
    isLoadingData.value = false
  }
}

const initForm = () => {
  formError.value = null
  if (props.editClass) {
    courseId.value = props.editClass.courseId
    academicTermId.value = props.editClass.academicTermId
    code.value = props.editClass.code
    capacity.value = props.editClass.capacity
    room.value = props.editClass.room || ''
    scheduleDay.value = (props.editClass.scheduleDay || 'MONDAY').toUpperCase()
    scheduleStart.value = (props.editClass.scheduleStart || '08:00').slice(0, 5)
    scheduleEnd.value = (props.editClass.scheduleEnd || '10:30').slice(0, 5)
    lecturerId.value = props.editClass.lecturerId || ''
    isActive.value = props.editClass.isActive
  } else {
    courseId.value = academicStore.courses[0]?.id || ''
    academicTermId.value = academicStore.activeTerm?.id || academicStore.terms[0]?.id || ''
    code.value = 'A'
    capacity.value = 40
    room.value = 'Lab Wakanda 1'
    scheduleDay.value = 'MONDAY'
    scheduleStart.value = '08:00'
    scheduleEnd.value = '10:30'
    lecturerId.value = lecturers.value[0]?.id || ''
    isActive.value = true
  }
}

watch(
  () => [props.isOpen, props.editClass?.id],
  async ([open]) => {
    if (!open) return
    await loadDependencies()
    initForm()
  },
  { immediate: true }
)

const handleSubmit = async () => {
  formError.value = null

  if (!isEditMode.value) {
    if (!courseId.value) {
      formError.value = 'Mata kuliah wajib dipilih.'
      return
    }
    if (!academicTermId.value) {
      formError.value = 'Semester / tahun akademik wajib dipilih.'
      return
    }
  }

  if (!code.value.trim()) {
    formError.value = 'Kode kelas wajib diisi (mis. A, B, TI-3A).'
    return
  }

  if (Number(capacity.value) < 1 || Number(capacity.value) > 200) {
    formError.value = 'Kapasitas mahasiswa harus antara 1 hingga 200.'
    return
  }

  isSubmitting.value = true
  try {
    if (props.editClass) {
      await academicStore.updateClass(props.editClass.id, {
        code: code.value.trim().toUpperCase(),
        capacity: Number(capacity.value),
        room: room.value.trim() || undefined,
        scheduleDay: scheduleDay.value,
        scheduleStart: scheduleStart.value,
        scheduleEnd: scheduleEnd.value,
        isActive: isActive.value,
        lecturerId: lecturerId.value || null
      })
    } else {
      await academicStore.createClass({
        courseId: courseId.value,
        academicTermId: academicTermId.value,
        code: code.value.trim().toUpperCase(),
        capacity: Number(capacity.value),
        room: room.value.trim() || undefined,
        scheduleDay: scheduleDay.value,
        scheduleStart: scheduleStart.value,
        scheduleEnd: scheduleEnd.value,
        lecturerId: lecturerId.value || undefined
      })
    }

    emit('saved')
    emit('close')
  } catch (err: any) {
    formError.value = err.message || 'Gagal menyimpan data kelas perkuliahan'
  } finally {
    isSubmitting.value = false
  }
}
</script>

<template>
  <div
    v-if="isOpen"
    class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-deep-ink/60 backdrop-blur-xs transition-opacity"
    @click.self="emit('close')"
  >
    <div class="relative w-full max-w-xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
      <!-- Header -->
      <div class="bg-academic-navy text-white px-6 py-4 flex items-center justify-between shrink-0">
        <div>
          <span class="text-[10px] font-mono uppercase tracking-widest text-teal-300 font-bold">
            Manajemen Kelas Perkuliahan
          </span>
          <h3 class="text-base font-bold font-jakarta">
            {{ isEditMode ? `Edit Kelas ${editClass?.courseCode || ''} (${editClass?.code})` : 'Buka Kelas Perkuliahan Baru' }}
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

      <!-- Error Alert -->
      <div v-if="formError" class="px-6 py-3 bg-red-50 text-semantic-danger text-xs border-b border-red-200 font-inter">
        {{ formError }}
      </div>

      <div v-if="isLoadingData" class="p-10 text-center space-y-3">
        <div class="w-7 h-7 border-2 border-scholarly-teal border-t-transparent rounded-full animate-spin mx-auto"></div>
        <p class="text-xs text-slate-500 font-inter">Memuat daftar mata kuliah, semester, dan dosen...</p>
      </div>

      <form v-else @submit.prevent="handleSubmit" class="p-6 space-y-4 overflow-y-auto text-xs font-inter flex-1">
        <!-- Mata Kuliah & Semester -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div class="space-y-1.5">
            <label class="block font-semibold text-slate-700 font-jakarta">
              Mata Kuliah <span class="text-semantic-danger">*</span>
            </label>
            <select
              v-model="courseId"
              :disabled="isEditMode"
              class="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs disabled:bg-slate-100 disabled:text-slate-500 focus:outline-none focus:ring-2 focus:ring-scholarly-teal"
            >
              <option v-for="course in academicStore.courses" :key="course.id" :value="course.id">
                {{ course.code }} — {{ course.name }} ({{ course.credits }} SKS)
              </option>
            </select>
          </div>

          <div class="space-y-1.5">
            <label class="block font-semibold text-slate-700 font-jakarta">
              Semester / Tahun Akademik <span class="text-semantic-danger">*</span>
            </label>
            <select
              v-model="academicTermId"
              :disabled="isEditMode"
              class="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs disabled:bg-slate-100 disabled:text-slate-500 focus:outline-none focus:ring-2 focus:ring-scholarly-teal"
            >
              <option v-for="term in academicStore.terms" :key="term.id" :value="term.id">
                {{ term.code }} — {{ term.name }} {{ term.isActive ? '(Aktif)' : '' }}
              </option>
            </select>
          </div>
        </div>

        <!-- Kode Kelas, Kapasitas, Ruangan -->
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div class="space-y-1.5">
            <label class="block font-semibold text-slate-700 font-jakarta">
              Kode Kelas <span class="text-semantic-danger">*</span>
            </label>
            <input
              v-model="code"
              type="text"
              required
              placeholder="mis. A / IF-3A"
              class="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono font-bold uppercase focus:outline-none focus:ring-2 focus:ring-scholarly-teal text-xs"
            />
          </div>

          <div class="space-y-1.5">
            <label class="block font-semibold text-slate-700 font-jakarta">
              Daya Tampung
            </label>
            <input
              v-model.number="capacity"
              type="number"
              min="1"
              max="200"
              required
              class="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono focus:outline-none focus:ring-2 focus:ring-scholarly-teal text-xs"
            />
          </div>

          <div class="space-y-1.5">
            <label class="block font-semibold text-slate-700 font-jakarta">
              Ruangan / Lab
            </label>
            <input
              v-model="room"
              type="text"
              placeholder="mis. Lab Komputasi 1"
              class="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-scholarly-teal text-xs"
            />
          </div>
        </div>

        <!-- Dosen Pengampu -->
        <div class="space-y-1.5">
          <label class="block font-semibold text-slate-700 font-jakarta">
            Dosen Pengampu Utama
          </label>
          <select
            v-model="lecturerId"
            class="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-scholarly-teal"
          >
            <option value="">-- Belum Ditugaskan --</option>
            <option v-for="lec in lecturers" :key="lec.id" :value="lec.id">
              {{ lec.name }} {{ lec.nimNidn ? `(NIDN: ${lec.nimNidn})` : '' }}
            </option>
          </select>
        </div>

        <!-- Jadwal Hari & Jam -->
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div class="space-y-1.5">
            <label class="block font-semibold text-slate-700 font-jakarta">Hari Perkuliahan</label>
            <select
              v-model="scheduleDay"
              class="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-scholarly-teal"
            >
              <option v-for="d in DAYS" :key="d.value" :value="d.value">{{ d.label }}</option>
            </select>
          </div>

          <div class="space-y-1.5">
            <label class="block font-semibold text-slate-700 font-jakarta">Jam Mulai</label>
            <input
              v-model="scheduleStart"
              type="time"
              class="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-scholarly-teal"
            />
          </div>

          <div class="space-y-1.5">
            <label class="block font-semibold text-slate-700 font-jakarta">Jam Selesai</label>
            <input
              v-model="scheduleEnd"
              type="time"
              class="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-scholarly-teal"
            />
          </div>
        </div>

        <!-- Status Aktif (Mode Edit) -->
        <div v-if="isEditMode" class="pt-2">
          <label class="inline-flex items-center gap-2 cursor-pointer select-none">
            <input v-model="isActive" type="checkbox" class="rounded text-scholarly-teal focus:ring-scholarly-teal" />
            <span class="font-semibold text-slate-700">Kelas Aktif pada Semester Ini</span>
          </label>
        </div>

        <p v-if="!isEditMode" class="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-xl p-3">
          Membuka kelas baru otomatis menginisialisasi <strong>16 pertemuan (P-1 s/d P-16)</strong> beserta bobot nilai default <strong>100%</strong>.
        </p>
      </form>

      <!-- Footer -->
      <div class="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5 shrink-0">
        <button
          type="button"
          @click="emit('close')"
          class="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 font-semibold text-xs font-jakarta hover:bg-slate-100 transition"
        >
          Batal
        </button>
        <button
          type="button"
          @click="handleSubmit"
          :disabled="isSubmitting || isLoadingData"
          class="px-5 py-2 rounded-xl bg-academic-navy hover:bg-blue-900 text-white font-bold text-xs font-jakarta transition shadow-xs flex items-center gap-2 disabled:opacity-50"
        >
          <span v-if="isSubmitting" class="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
          <span>{{ isEditMode ? 'Simpan Perubahan' : 'Buat Kelas' }}</span>
        </button>
      </div>
    </div>
  </div>
</template>
