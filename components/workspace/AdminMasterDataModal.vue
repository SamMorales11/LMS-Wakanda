<script setup lang="ts">
import { ref, watch } from 'vue'
import { useAcademicStore } from '~/stores/useAcademicStore'
import type { AcademicTermDto, CourseDto, TermSemester } from '~/types'

const props = defineProps<{
  isOpen: boolean
  initialTab?: 'terms' | 'courses'
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'updated'): void
}>()

const academicStore = useAcademicStore()

const activeTab = ref<'terms' | 'courses'>('terms')
const isLoading = ref(false)
const isMutating = ref(false)
const feedback = ref<string | null>(null)
const formError = ref<string | null>(null)

// Form Semester (Create / Edit)
const showTermForm = ref(false)
const editingTermId = ref<string | null>(null)
const termCode = ref('')
const termName = ref('')
const termYear = ref('2026/2027')
const termSemester = ref<TermSemester>('EVEN')
const termStartDate = ref('2027-02-01')
const termEndDate = ref('2027-06-30')
const termIsActive = ref(false)

// Form Mata Kuliah (Create / Edit)
const showCourseForm = ref(false)
const editingCourseId = ref<string | null>(null)
const courseProgramId = ref('')
const courseCode = ref('')
const courseName = ref('')
const courseCredits = ref(3)
const courseSemester = ref(3)
const courseDescription = ref('')

const loadMasterData = async () => {
  isLoading.value = true
  formError.value = null
  try {
    await Promise.all([
      academicStore.fetchAllTerms(),
      academicStore.fetchCourses(),
      academicStore.fetchPrograms()
    ])
    if (!courseProgramId.value && academicStore.programs.length > 0) {
      courseProgramId.value = academicStore.programs[0].id
    }
  } catch (err: any) {
    formError.value = err.message || 'Gagal memuat data master akademik'
  } finally {
    isLoading.value = false
  }
}

watch(
  () => props.isOpen,
  (open) => {
    if (!open) return
    activeTab.value = props.initialTab || 'terms'
    feedback.value = null
    formError.value = null
    showTermForm.value = false
    showCourseForm.value = false
    loadMasterData()
  },
  { immediate: true }
)

// --- Semester Handlers ---
const openNewTermForm = () => {
  editingTermId.value = null
  termCode.value = ''
  termName.value = ''
  termYear.value = '2026/2027'
  termSemester.value = 'EVEN'
  termStartDate.value = '2027-02-01'
  termEndDate.value = '2027-06-30'
  termIsActive.value = false
  formError.value = null
  showTermForm.value = true
}

const openEditTermForm = (t: AcademicTermDto) => {
  editingTermId.value = t.id
  termCode.value = t.code
  termName.value = t.name
  termYear.value = t.year
  termSemester.value = t.semester
  termStartDate.value = String(t.startDate).slice(0, 10)
  termEndDate.value = String(t.endDate).slice(0, 10)
  termIsActive.value = t.isActive
  formError.value = null
  showTermForm.value = true
}

const handleSaveTerm = async () => {
  formError.value = null
  feedback.value = null

  if (!termCode.value.trim() || termName.value.trim().length < 3) {
    formError.value = 'Kode semester dan nama semester (min. 3 karakter) wajib diisi.'
    return
  }

  isMutating.value = true
  try {
    if (editingTermId.value) {
      await academicStore.updateTerm(editingTermId.value, {
        code: termCode.value.trim(),
        name: termName.value.trim(),
        year: termYear.value.trim(),
        semester: termSemester.value,
        startDate: termStartDate.value,
        endDate: termEndDate.value,
        isActive: termIsActive.value
      })
      feedback.value = `Semester '${termCode.value.trim()}' berhasil diperbarui.`
    } else {
      await academicStore.createTerm({
        code: termCode.value.trim(),
        name: termName.value.trim(),
        year: termYear.value.trim(),
        semester: termSemester.value,
        startDate: termStartDate.value,
        endDate: termEndDate.value,
        isActive: termIsActive.value
      })
      feedback.value = `Semester baru '${termCode.value.trim()}' berhasil ditambahkan.`
    }
    showTermForm.value = false
    emit('updated')
  } catch (err: any) {
    formError.value = err.message || 'Gagal menyimpan data semester'
  } finally {
    isMutating.value = false
  }
}

const handleActivateTerm = async (t: AcademicTermDto) => {
  formError.value = null
  feedback.value = null
  isMutating.value = true
  try {
    await academicStore.activateTerm(t.id)
    feedback.value = `Semester '${t.name}' (${t.code}) sekarang aktif.`
    emit('updated')
  } catch (err: any) {
    formError.value = err.message || 'Gagal mengaktifkan semester'
  } finally {
    isMutating.value = false
  }
}

const handleDeleteTerm = async (t: AcademicTermDto) => {
  if (t.isActive) return
  if (!confirm(`Hapus semester '${t.name}' (${t.code})? Seluruh kelas di semester ini juga akan terhapus.`)) return

  formError.value = null
  feedback.value = null
  isMutating.value = true
  try {
    await academicStore.deleteTerm(t.id)
    feedback.value = `Semester '${t.code}' berhasil dihapus.`
    emit('updated')
  } catch (err: any) {
    formError.value = err.message || 'Gagal menghapus semester'
  } finally {
    isMutating.value = false
  }
}

// --- Mata Kuliah Handlers ---
const openNewCourseForm = () => {
  editingCourseId.value = null
  courseProgramId.value = academicStore.programs[0]?.id || ''
  courseCode.value = ''
  courseName.value = ''
  courseCredits.value = 3
  courseSemester.value = 3
  courseDescription.value = ''
  formError.value = null
  showCourseForm.value = true
}

const openEditCourseForm = (c: CourseDto) => {
  editingCourseId.value = c.id
  courseProgramId.value = c.programId
  courseCode.value = c.code
  courseName.value = c.name
  courseCredits.value = c.credits
  courseSemester.value = c.semester
  courseDescription.value = c.description || ''
  formError.value = null
  showCourseForm.value = true
}

const handleSaveCourse = async () => {
  formError.value = null
  feedback.value = null

  if (!courseProgramId.value) {
    formError.value = 'Program studi wajib dipilih.'
    return
  }
  if (courseCode.value.trim().length < 2 || courseName.value.trim().length < 2) {
    formError.value = 'Kode dan nama mata kuliah minimal 2 karakter.'
    return
  }

  isMutating.value = true
  try {
    if (editingCourseId.value) {
      await academicStore.updateCourse(editingCourseId.value, {
        programId: courseProgramId.value,
        code: courseCode.value.trim().toUpperCase(),
        name: courseName.value.trim(),
        credits: Number(courseCredits.value),
        semester: Number(courseSemester.value),
        description: courseDescription.value.trim() || undefined
      })
      feedback.value = `Mata kuliah '${courseCode.value.trim().toUpperCase()}' berhasil diperbarui.`
    } else {
      await academicStore.createCourse({
        programId: courseProgramId.value,
        code: courseCode.value.trim().toUpperCase(),
        name: courseName.value.trim(),
        credits: Number(courseCredits.value),
        semester: Number(courseSemester.value),
        description: courseDescription.value.trim() || undefined
      })
      feedback.value = `Mata kuliah baru '${courseCode.value.trim().toUpperCase()}' berhasil ditambahkan.`
    }
    showCourseForm.value = false
    emit('updated')
  } catch (err: any) {
    formError.value = err.message || 'Gagal menyimpan data mata kuliah'
  } finally {
    isMutating.value = false
  }
}

const handleDeleteCourse = async (c: CourseDto) => {
  if (!confirm(`Hapus mata kuliah '${c.code} - ${c.name}'? Seluruh kelas terkait juga akan terhapus.`)) return

  formError.value = null
  feedback.value = null
  isMutating.value = true
  try {
    await academicStore.deleteCourse(c.id)
    feedback.value = `Mata kuliah '${c.code}' berhasil dihapus.`
    emit('updated')
  } catch (err: any) {
    formError.value = err.message || 'Gagal menghapus mata kuliah'
  } finally {
    isMutating.value = false
  }
}
</script>

<template>
  <div
    v-if="isOpen"
    class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-deep-ink/60 backdrop-blur-xs transition-opacity"
    @click.self="emit('close')"
  >
    <div class="relative w-full max-w-4xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
      <!-- Header -->
      <div class="bg-academic-navy text-white px-6 py-4 flex items-center justify-between shrink-0">
        <div>
          <span class="text-[10px] font-mono uppercase tracking-widest text-teal-300 font-bold">
            Master Data Institusional
          </span>
          <h3 class="text-base font-bold font-jakarta">
            Manajemen Semester Aktif &amp; Mata Kuliah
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

      <!-- Tab Switcher -->
      <div class="px-6 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center gap-2 shrink-0">
        <button
          type="button"
          @click="activeTab = 'terms'"
          class="px-3.5 py-1.5 rounded-lg text-xs font-jakarta font-bold transition"
          :class="activeTab === 'terms'
            ? 'bg-academic-navy text-white'
            : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'"
        >
          Tahun Akademik / Semester ({{ academicStore.terms.length }})
        </button>
        <button
          type="button"
          @click="activeTab = 'courses'"
          class="px-3.5 py-1.5 rounded-lg text-xs font-jakarta font-bold transition"
          :class="activeTab === 'courses'
            ? 'bg-academic-navy text-white'
            : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'"
        >
          Mata Kuliah Kurikulum ({{ academicStore.courses.length }})
        </button>
      </div>

      <!-- Feedback / Error -->
      <div v-if="formError" class="px-6 py-2.5 bg-red-50 text-semantic-danger text-xs border-b border-red-200 font-inter">
        {{ formError }}
      </div>
      <div v-if="feedback" class="px-6 py-2.5 bg-emerald-50 text-emerald-700 text-xs border-b border-emerald-200 font-inter">
        {{ feedback }}
      </div>

      <!-- Loading -->
      <div v-if="isLoading" class="p-12 text-center space-y-3 flex-1">
        <div class="w-8 h-8 border-2 border-scholarly-teal border-t-transparent rounded-full animate-spin mx-auto"></div>
        <p class="text-xs text-slate-500 font-inter">Memuat data master semester &amp; mata kuliah...</p>
      </div>

      <!-- Body -->
      <div v-else class="flex-1 overflow-y-auto p-6 space-y-5 text-xs font-inter">
        <!-- TAB 1: SEMESTER -->
        <div v-if="activeTab === 'terms'" class="space-y-4">
          <div class="flex items-center justify-between">
            <h4 class="font-bold text-academic-navy font-jakarta">Daftar Periode Akademik</h4>
            <button
              type="button"
              @click="openNewTermForm"
              class="px-3.5 py-1.5 rounded-xl bg-scholarly-teal hover:bg-teal-700 text-white font-bold text-xs font-jakarta transition"
            >
              + Tambah Semester
            </button>
          </div>

          <!-- Form Tambah / Edit Semester -->
          <form
            v-if="showTermForm"
            @submit.prevent="handleSaveTerm"
            class="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3"
          >
            <div class="flex items-center justify-between">
              <span class="font-bold text-academic-navy font-jakarta">
                {{ editingTermId ? 'Edit Periode Semester' : 'Buat Periode Semester Baru' }}
              </span>
              <button type="button" @click="showTermForm = false" class="text-slate-400 hover:text-slate-700 text-xs">Tutup</button>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div class="space-y-1">
                <label class="font-semibold text-slate-600 block">Kode</label>
                <input v-model="termCode" type="text" required placeholder="20262" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-mono" />
              </div>
              <div class="sm:col-span-2 space-y-1">
                <label class="font-semibold text-slate-600 block">Nama Semester</label>
                <input v-model="termName" type="text" required placeholder="Semester Genap 2026/2027" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white" />
              </div>
              <div class="space-y-1">
                <label class="font-semibold text-slate-600 block">Jenis</label>
                <select v-model="termSemester" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white">
                  <option value="ODD">Ganjil (ODD)</option>
                  <option value="EVEN">Genap (EVEN)</option>
                  <option value="SHORT">Pendek (SHORT)</option>
                </select>
              </div>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div class="space-y-1">
                <label class="font-semibold text-slate-600 block">Tahun Akademik</label>
                <input v-model="termYear" type="text" required placeholder="2026/2027" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-mono" />
              </div>
              <div class="space-y-1">
                <label class="font-semibold text-slate-600 block">Tanggal Mulai</label>
                <input v-model="termStartDate" type="date" required class="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-mono" />
              </div>
              <div class="space-y-1">
                <label class="font-semibold text-slate-600 block">Tanggal Selesai</label>
                <input v-model="termEndDate" type="date" required class="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-mono" />
              </div>
            </div>
            <div class="flex items-center justify-between pt-1">
              <label class="inline-flex items-center gap-2 cursor-pointer">
                <input v-model="termIsActive" type="checkbox" class="rounded text-scholarly-teal" />
                <span class="font-semibold text-slate-700">Langsung jadikan Semester Aktif</span>
              </label>
              <button
                type="submit"
                :disabled="isMutating"
                class="px-4 py-1.5 rounded-lg bg-academic-navy hover:bg-blue-900 text-white font-bold text-xs disabled:opacity-50"
              >
                Simpan Semester
              </button>
            </div>
          </form>

          <!-- Tabel Semester -->
          <div class="overflow-x-auto border border-slate-200 rounded-2xl">
            <table class="w-full text-xs text-left">
              <thead class="bg-slate-50 text-slate-600 font-mono text-[10px] uppercase border-b border-slate-200">
                <tr>
                  <th class="py-2.5 px-4">Kode</th>
                  <th class="py-2.5 px-4">Nama Periode</th>
                  <th class="py-2.5 px-4">Rentang Tanggal</th>
                  <th class="py-2.5 px-4 text-center">Status</th>
                  <th class="py-2.5 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                <tr v-for="t in academicStore.terms" :key="t.id" class="hover:bg-slate-50/70">
                  <td class="py-2.5 px-4 font-mono font-bold text-academic-navy">{{ t.code }}</td>
                  <td class="py-2.5 px-4 font-semibold text-slate-800">{{ t.name }}</td>
                  <td class="py-2.5 px-4 font-mono text-slate-500">{{ t.startDate }} &rarr; {{ t.endDate }}</td>
                  <td class="py-2.5 px-4 text-center">
                    <span
                      class="px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase border"
                      :class="t.isActive ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-500 border-slate-200'"
                    >
                      {{ t.isActive ? 'Aktif' : 'Non-aktif' }}
                    </span>
                  </td>
                  <td class="py-2.5 px-4 text-right">
                    <div class="inline-flex items-center gap-1.5">
                      <button
                        v-if="!t.isActive"
                        type="button"
                        @click="handleActivateTerm(t)"
                        :disabled="isMutating"
                        class="px-2.5 py-1 rounded-lg bg-teal-50 text-scholarly-teal border border-teal-200 hover:bg-teal-100 font-semibold text-[11px]"
                      >
                        Aktifkan
                      </button>
                      <button
                        type="button"
                        @click="openEditTermForm(t)"
                        class="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold text-[11px]"
                      >
                        Edit
                      </button>
                      <button
                        v-if="!t.isActive"
                        type="button"
                        @click="handleDeleteTerm(t)"
                        :disabled="isMutating"
                        class="px-2.5 py-1 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 font-semibold text-[11px]"
                      >
                        Hapus
                      </button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- TAB 2: MATA KULIAH -->
        <div v-else class="space-y-4">
          <div class="flex items-center justify-between">
            <h4 class="font-bold text-academic-navy font-jakarta">Katalog Mata Kuliah</h4>
            <button
              type="button"
              @click="openNewCourseForm"
              class="px-3.5 py-1.5 rounded-xl bg-scholarly-teal hover:bg-teal-700 text-white font-bold text-xs font-jakarta transition"
            >
              + Tambah Mata Kuliah
            </button>
          </div>

          <!-- Form Tambah / Edit Mata Kuliah -->
          <form
            v-if="showCourseForm"
            @submit.prevent="handleSaveCourse"
            class="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3"
          >
            <div class="flex items-center justify-between">
              <span class="font-bold text-academic-navy font-jakarta">
                {{ editingCourseId ? 'Edit Mata Kuliah' : 'Tambah Mata Kuliah Baru' }}
              </span>
              <button type="button" @click="showCourseForm = false" class="text-slate-400 hover:text-slate-700 text-xs">Tutup</button>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div class="sm:col-span-2 space-y-1">
                <label class="font-semibold text-slate-600 block">Program Studi</label>
                <select v-model="courseProgramId" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white">
                  <option v-for="p in academicStore.programs" :key="p.id" :value="p.id">
                    {{ p.code }} — {{ p.name }} ({{ p.degree }})
                  </option>
                </select>
              </div>
              <div class="space-y-1">
                <label class="font-semibold text-slate-600 block">Kode MK</label>
                <input v-model="courseCode" type="text" required placeholder="IF305" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-mono uppercase" />
              </div>
              <div class="grid grid-cols-2 gap-2">
                <div class="space-y-1">
                  <label class="font-semibold text-slate-600 block">SKS</label>
                  <input v-model.number="courseCredits" type="number" min="1" max="6" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono" />
                </div>
                <div class="space-y-1">
                  <label class="font-semibold text-slate-600 block">Smt</label>
                  <input v-model.number="courseSemester" type="number" min="1" max="8" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono" />
                </div>
              </div>
            </div>
            <div class="space-y-1">
              <label class="font-semibold text-slate-600 block">Nama Mata Kuliah</label>
              <input v-model="courseName" type="text" required placeholder="mis. Kecerdasan Buatan Terapan" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white" />
            </div>
            <div class="flex items-end gap-3">
              <div class="flex-1 space-y-1">
                <label class="font-semibold text-slate-600 block">Deskripsi Singkat (Opsional)</label>
                <input v-model="courseDescription" type="text" placeholder="Ringkasan capaian mata kuliah..." class="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white" />
              </div>
              <button
                type="submit"
                :disabled="isMutating"
                class="px-4 py-1.5 rounded-lg bg-academic-navy hover:bg-blue-900 text-white font-bold text-xs disabled:opacity-50 shrink-0"
              >
                Simpan MK
              </button>
            </div>
          </form>

          <!-- Tabel Mata Kuliah -->
          <div class="overflow-x-auto border border-slate-200 rounded-2xl">
            <table class="w-full text-xs text-left">
              <thead class="bg-slate-50 text-slate-600 font-mono text-[10px] uppercase border-b border-slate-200">
                <tr>
                  <th class="py-2.5 px-4">Kode</th>
                  <th class="py-2.5 px-4">Nama Mata Kuliah</th>
                  <th class="py-2.5 px-4">Prodi</th>
                  <th class="py-2.5 px-3 text-center">SKS / Smt</th>
                  <th class="py-2.5 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                <tr v-for="c in academicStore.courses" :key="c.id" class="hover:bg-slate-50/70">
                  <td class="py-2.5 px-4 font-mono font-bold text-academic-navy">{{ c.code }}</td>
                  <td class="py-2.5 px-4 font-semibold text-slate-800">{{ c.name }}</td>
                  <td class="py-2.5 px-4 font-mono text-slate-500">{{ c.programCode || '—' }}</td>
                  <td class="py-2.5 px-3 text-center font-mono text-slate-700">{{ c.credits }} SKS &bull; Smt {{ c.semester }}</td>
                  <td class="py-2.5 px-4 text-right">
                    <div class="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        @click="openEditCourseForm(c)"
                        class="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold text-[11px]"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        @click="handleDeleteCourse(c)"
                        :disabled="isMutating"
                        class="px-2.5 py-1 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 font-semibold text-[11px]"
                      >
                        Hapus
                      </button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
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
