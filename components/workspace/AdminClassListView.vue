<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useAcademicStore } from '~/stores/useAcademicStore'
import type { CourseClassDto } from '~/types'
import AdminClassFormModal from './AdminClassFormModal.vue'
import AdminClassEnrollmentsModal from './AdminClassEnrollmentsModal.vue'
import AdminMasterDataModal from './AdminMasterDataModal.vue'

const academicStore = useAcademicStore()

const searchQuery = ref('')
const selectedTermFilter = ref<string>('ACTIVE')

// Modals State
const isClassFormOpen = ref(false)
const editingClass = ref<CourseClassDto | null>(null)
const isEnrollmentsOpen = ref(false)
const selectedClassForEnrollments = ref<CourseClassDto | null>(null)
const isMasterDataOpen = ref(false)
const masterDataInitialTab = ref<'terms' | 'courses'>('terms')

const feedbackMessage = ref<string | null>(null)
const errorMessage = ref<string | null>(null)

const showFeedback = (msg: string) => {
  errorMessage.value = null
  feedbackMessage.value = msg
  setTimeout(() => {
    feedbackMessage.value = null
  }, 4000)
}

onMounted(async () => {
  if (academicStore.terms.length === 0) {
    await academicStore.fetchAllTerms()
  }
})

const handleTermFilterChange = async () => {
  if (selectedTermFilter.value === 'ALL') {
    await academicStore.fetchClasses('')
  } else if (selectedTermFilter.value === 'ACTIVE') {
    await academicStore.fetchClasses(academicStore.activeTerm?.id)
  } else {
    await academicStore.fetchClasses(selectedTermFilter.value)
  }
}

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

const filteredClasses = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return academicStore.classes

  return academicStore.classes.filter((item) => {
    const courseCode = (item.courseCode || '').toLowerCase()
    const courseName = (item.courseName || '').toLowerCase()
    const classCode = item.code.toLowerCase()
    const lecturer = (item.lecturerName || '').toLowerCase()
    const room = (item.room || '').toLowerCase()
    const day = (item.scheduleDay || '').toLowerCase()
    const translatedDay = formatDay(item.scheduleDay).toLowerCase()

    return (
      courseCode.includes(q) ||
      courseName.includes(q) ||
      classCode.includes(q) ||
      lecturer.includes(q) ||
      room.includes(q) ||
      day.includes(q) ||
      translatedDay.includes(q)
    )
  })
})

const totalCapacity = computed(() =>
  academicStore.classes.reduce((sum, item) => sum + (item.capacity || 0), 0)
)

const openCreateClassModal = () => {
  editingClass.value = null
  isClassFormOpen.value = true
}

const openEditClassModal = (cls: CourseClassDto) => {
  editingClass.value = cls
  isClassFormOpen.value = true
}

const openEnrollmentsModal = (cls: CourseClassDto) => {
  selectedClassForEnrollments.value = cls
  isEnrollmentsOpen.value = true
}

const openMasterDataModal = (tab: 'terms' | 'courses' = 'terms') => {
  masterDataInitialTab.value = tab
  isMasterDataOpen.value = true
}

const handleDeleteClass = async (cls: CourseClassDto) => {
  if (!confirm(`Hapus kelas '${cls.courseCode || ''} ${cls.courseName || ''} (${cls.code})'? Seluruh sesi, materi, tugas, dan data nilai di kelas ini akan terhapus.`)) {
    return
  }

  errorMessage.value = null
  try {
    await academicStore.deleteClass(cls.id)
    showFeedback(`Kelas '${cls.courseCode || ''} (${cls.code})' berhasil dihapus.`)
  } catch (err: any) {
    errorMessage.value = err.message || 'Gagal menghapus kelas perkuliahan'
  }
}

const handleClassSaved = async () => {
  await handleTermFilterChange()
  showFeedback('Data kelas perkuliahan berhasil disimpan.')
}
</script>

<template>
  <div class="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 space-y-6 font-inter">
    <!-- Alerts -->
    <div v-if="feedbackMessage" class="p-3 rounded-sm bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-medium">
      {{ feedbackMessage }}
    </div>
    <div v-if="errorMessage" class="p-3 rounded-sm bg-red-50 border border-red-200 text-red-600 text-xs font-medium">
      {{ errorMessage }}
    </div>

    <!-- Header Card Daftar Kelas Perkuliahan -->
    <section class="bg-white rounded-sm border border-slate-200 space-y-4 overflow-hidden">
      <!-- Title & Action Buttons -->
      <div class="px-5 pt-5 pb-1 flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h3 class="text-sm font-extrabold text-[#0F172A] font-jakarta">Manajemen Kelas &amp; Kurikulum</h3>
          <p class="text-[11px] text-slate-500 mt-0.5">
            {{ academicStore.activeTerm?.name || 'Semester Aktif' }} &middot; Kelola kelas paralel, alokasi dosen pengampu, peserta mahasiswa, serta master semester &amp; mata kuliah.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <span class="text-xs font-mono font-semibold px-2.5 py-1.5 rounded-sm bg-slate-100 text-slate-700 border border-slate-200">
            Kuota: <strong class="text-[#0D9488]">{{ totalCapacity }}</strong> mhs
          </span>

          <button
            type="button"
            @click="openMasterDataModal('terms')"
            class="px-3 py-1.5 rounded-sm bg-white border border-slate-300 hover:bg-slate-50 text-[#0F172A] font-jakarta font-bold text-xs transition flex items-center gap-1.5"
          >
            <svg class="w-3.5 h-3.5 text-[#0D9488]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
            </svg>
            <span>Semester &amp; MK</span>
          </button>

          <button
            type="button"
            @click="openCreateClassModal"
            class="px-3.5 py-1.5 rounded-sm bg-[#1E3A8A] hover:bg-blue-900 text-white font-jakarta font-bold text-xs transition flex items-center gap-1.5"
          >
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
            </svg>
            <span>Buka Kelas Baru</span>
          </button>
        </div>
      </div>

      <!-- Controls Bar: Filter Counter + Term Filter + Search Input -->
      <div class="px-5 py-2.5 bg-slate-50/70 border-y border-slate-200 flex items-center justify-between gap-3 flex-wrap">
        <div class="flex items-center gap-2 flex-wrap">
          <span class="text-xs font-semibold text-slate-700">
            Daftar Kelas
          </span>
          <span class="font-mono text-[10px] px-2 py-0.5 rounded-xs bg-[#0F172A] text-teal-300 font-bold">
            {{ filteredClasses.length }} / {{ academicStore.classes.length }} Kelas
          </span>

          <select
            v-model="selectedTermFilter"
            @change="handleTermFilterChange"
            class="ml-1 px-2.5 py-1 text-xs bg-white border border-slate-300 rounded-sm focus:outline-none focus:ring-1 focus:ring-[#0D9488]"
          >
            <option value="ACTIVE">Semester Aktif ({{ academicStore.activeTerm?.code || '-' }})</option>
            <option value="ALL">Semua Semester</option>
            <option v-for="t in academicStore.terms" :key="t.id" :value="t.id">
              {{ t.code }} — {{ t.name }}
            </option>
          </select>
        </div>

        <div class="relative w-full sm:w-80">
          <input
            v-model="searchQuery"
            type="text"
            placeholder="Cari kelas, mata kuliah, dosen, jadwal, ruang..."
            class="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-sm focus:outline-none focus:ring-1 focus:ring-[#0D9488] focus:border-[#0D9488]"
          />
          <svg class="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </div>
      </div>

      <!-- Tabel Daftar Kelas Perkuliahan -->
      <div class="overflow-x-auto">
        <table class="w-full text-xs text-left font-inter">
          <thead class="bg-slate-50 text-slate-700 font-mono font-bold text-[10px] uppercase tracking-wider border-b border-slate-200">
            <tr>
              <th class="py-2.5 px-5">Mata Kuliah</th>
              <th class="py-2.5 px-3">Kelas</th>
              <th class="py-2.5 px-4">Dosen Pengampu</th>
              <th class="py-2.5 px-4 min-w-[200px] whitespace-nowrap">Jadwal Perkuliahan</th>
              <th class="py-2.5 px-3">Ruangan</th>
              <th class="py-2.5 px-3 text-center">Kapasitas</th>
              <th class="py-2.5 px-3 text-center">Status</th>
              <th class="py-2.5 px-5 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 font-sans">
            <tr v-for="cls in filteredClasses" :key="cls.id" class="hover:bg-slate-50/70 transition">
              <!-- Mata Kuliah -->
              <td class="py-2.5 px-5">
                <p class="font-bold text-[#0F172A] font-jakarta truncate max-w-[240px]">
                  {{ cls.courseName || 'Mata Kuliah' }}
                </p>
                <p class="text-[10px] text-slate-400 font-mono">
                  {{ cls.courseCode || '—' }} <span v-if="cls.termCode">&bull; {{ cls.termCode }}</span>
                </p>
              </td>

              <!-- Kode Kelas -->
              <td class="py-2.5 px-3">
                <span class="inline-block font-mono font-bold text-xs px-2 py-0.5 rounded-sm bg-slate-100 text-slate-800 border border-slate-200">
                  {{ cls.code }}
                </span>
              </td>

              <!-- Dosen Pengampu -->
              <td class="py-2.5 px-4">
                <div v-if="cls.lecturerName" class="flex items-center gap-2">
                  <div class="w-6 h-6 rounded-xs bg-[#0D9488] text-white flex items-center justify-center font-bold text-[10px] shrink-0">
                    {{ cls.lecturerName.charAt(0) }}
                  </div>
                  <span class="font-medium text-slate-800 font-jakarta truncate max-w-[180px]">
                    {{ cls.lecturerName }}
                  </span>
                </div>
                <div v-else class="text-slate-400 italic text-[11px]">
                  Belum Ditugaskan
                </div>
              </td>

              <!-- Jadwal Perkuliahan -->
              <td class="py-2.5 px-4 whitespace-nowrap">
                <span class="inline-flex items-center gap-1.5 font-mono text-[11px] text-slate-700 whitespace-nowrap">
                  <span class="font-semibold text-[#1E3A8A]">{{ formatDay(cls.scheduleDay) }}</span>
                  <span class="text-slate-400">&middot;</span>
                  <span>{{ formatTime(cls.scheduleStart, '08:00') }} - {{ formatTime(cls.scheduleEnd, '10:00') }}</span>
                </span>
              </td>

              <!-- Ruangan -->
              <td class="py-2.5 px-3">
                <span class="font-mono text-slate-600 font-medium">
                  {{ cls.room || 'Lab Utama' }}
                </span>
              </td>

              <!-- Daya Tampung -->
              <td class="py-2.5 px-3 text-center">
                <span class="font-mono font-bold text-slate-800 bg-slate-50 px-2 py-0.5 rounded-xs border border-slate-200">
                  {{ cls.capacity }} mhs
                </span>
              </td>

              <!-- Status -->
              <td class="py-2.5 px-3 text-center">
                <span
                  class="inline-flex items-center gap-1 px-2 py-0.5 rounded-xs font-mono text-[10px] font-semibold tracking-wider uppercase border"
                  :class="cls.isActive
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-slate-100 text-slate-500 border-slate-200'"
                >
                  <span class="w-1.5 h-1.5 rounded-full" :class="cls.isActive ? 'bg-[#16A34A]' : 'bg-slate-400'"></span>
                  <span>{{ cls.isActive ? 'Aktif' : 'Non-aktif' }}</span>
                </span>
              </td>

              <!-- Aksi CRUD & Peserta -->
              <td class="py-2.5 px-5 text-right whitespace-nowrap">
                <div class="inline-flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    @click="openEnrollmentsModal(cls)"
                    class="px-2.5 py-1 text-[11px] font-semibold text-[#0D9488] hover:bg-teal-50 border border-teal-200 rounded-sm transition"
                    title="Kelola Peserta Mahasiswa Kelas"
                  >
                    Peserta
                  </button>
                  <button
                    type="button"
                    @click="openEditClassModal(cls)"
                    class="px-2.5 py-1 text-[11px] font-semibold text-[#1E3A8A] hover:bg-blue-50 border border-blue-200 rounded-sm transition"
                    title="Edit Detail Kelas & Dosen"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    @click="handleDeleteClass(cls)"
                    class="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 border border-transparent hover:border-red-200 rounded-sm transition"
                    title="Hapus Kelas"
                  >
                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>
              </td>
            </tr>

            <tr v-if="filteredClasses.length === 0">
              <td colspan="8" class="py-10 text-center text-xs text-slate-400 font-inter">
                Tidak ada data kelas perkuliahan yang sesuai dengan filter atau kata kunci pencarian.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Modals Manajemen Master Akademik -->
    <AdminClassFormModal
      :is-open="isClassFormOpen"
      :edit-class="editingClass"
      @close="isClassFormOpen = false"
      @saved="handleClassSaved"
    />

    <AdminClassEnrollmentsModal
      :is-open="isEnrollmentsOpen"
      :course-class="selectedClassForEnrollments"
      @close="isEnrollmentsOpen = false"
      @updated="showFeedback('Daftar peserta kelas berhasil diperbarui.')"
    />

    <AdminMasterDataModal
      :is-open="isMasterDataOpen"
      :initial-tab="masterDataInitialTab"
      @close="isMasterDataOpen = false"
      @updated="handleTermFilterChange"
    />
  </div>
</template>
