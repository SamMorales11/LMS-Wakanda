import { defineStore } from 'pinia'
import { useAuthStore } from './useAuthStore'
import type { WorkspaceSectionId } from '~/utils/workspaceNav'
import type {
  AcademicTermDto,
  CourseClassDto,
  CourseClassDetailDto,
  ClassSessionDto,
  SessionStatus,
  GradeWeightDto,
  ApiResponse
} from '~/types'

interface AcademicState {
  activeTerm: AcademicTermDto | null
  classes: CourseClassDto[]
  selectedClassId: string | null
  selectedClassDetail: CourseClassDetailDto | null
  selectedSessionNumber: number
  activeSection: WorkspaceSectionId | null
  isLoading: boolean
  isDetailLoading: boolean
  error: string | null
}

export const useAcademicStore = defineStore('academic', {
  state: (): AcademicState => ({
    activeTerm: null,
    classes: [],
    selectedClassId: null,
    selectedClassDetail: null,
    selectedSessionNumber: 1,
    activeSection: null,
    isLoading: false,
    isDetailLoading: false,
    error: null
  }),

  getters: {
    selectedClass: (state): CourseClassDto | null => {
      if (!state.selectedClassId) return null
      return state.classes.find(c => c.id === state.selectedClassId) || state.selectedClassDetail
    },

    sessions: (state): ClassSessionDto[] => {
      return state.selectedClassDetail?.sessions || []
    },

    selectedSession: (state): ClassSessionDto | null => {
      if (!state.selectedClassDetail?.sessions) return null
      return (
        state.selectedClassDetail.sessions.find(s => s.sessionNumber === state.selectedSessionNumber) ||
        state.selectedClassDetail.sessions[0] ||
        null
      )
    },

    gradeWeights: (state): GradeWeightDto[] => {
      return state.selectedClassDetail?.gradeWeights || []
    },

    midtermSession: (state): ClassSessionDto | null => {
      return state.selectedClassDetail?.sessions.find(s => s.sessionNumber === 8) || null
    },

    finalExamSession: (state): ClassSessionDto | null => {
      return state.selectedClassDetail?.sessions.find(s => s.sessionNumber === 16) || null
    },

    totalWeight: (state): number => {
      if (!state.selectedClassDetail?.gradeWeights) return 0
      return state.selectedClassDetail.gradeWeights.reduce(
        (sum, w) => sum + parseFloat(w.weightPercentage || '0'),
        0
      )
    }
  },

  actions: {
    /**
     * Memuat Semester / Tahun Akademik Aktif dari API
     */
    async fetchActiveTerm(): Promise<AcademicTermDto | null> {
      try {
        const response = await $fetch<ApiResponse<AcademicTermDto[]>>('/api/academic-terms')
        if (response.success && response.data) {
          const active = response.data.find(t => t.isActive) || response.data[0] || null
          this.activeTerm = active
          return active
        }
        return null
      } catch (err: unknown) {
        console.error('[AcademicStore] Failed to fetch active term:', err)
        return null
      }
    },

    /**
     * Memuat daftar Kelas Paralel untuk semester aktif
     */
    async fetchClasses(termId?: string): Promise<CourseClassDto[]> {
      this.isLoading = true
      this.error = null

      try {
        const authStore = useAuthStore()
        const targetTermId = termId || this.activeTerm?.id
        const params = new URLSearchParams()
        if (targetTermId) {
          params.append('academicTermId', targetTermId)
        }
        if (authStore.isStudent && authStore.user?.id) {
          params.append('studentId', authStore.user.id)
        }

        const qs = params.toString()
        const url = qs ? `/api/classes?${qs}` : '/api/classes'
        const response = await $fetch<ApiResponse<CourseClassDto[]>>(url)

        if (response.success && response.data) {
          this.classes = response.data
          return response.data
        }
        this.classes = []
        return []
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Gagal memuat daftar kelas perkuliahan'
        this.error = message
        console.error('[AcademicStore] Failed to fetch classes:', err)
        return []
      } finally {
        this.isLoading = false
      }
    },

    /**
     * Mengambil detail lengkap kelas (16 sesi pertemuan + bobot nilai)
     */
    async fetchClassDetail(classId: string): Promise<CourseClassDetailDto | null> {
      if (!classId) return null
      this.isDetailLoading = true

      try {
        const response = await $fetch<ApiResponse<CourseClassDetailDto>>(`/api/classes/${classId}`)
        if (response.success && response.data) {
          this.selectedClassDetail = response.data
          this.selectedClassId = classId
          return response.data
        }
        return null
      } catch (err: unknown) {
        console.error('[AcademicStore] Failed to fetch class detail:', err)
        return null
      } finally {
        this.isDetailLoading = false
      }
    },

    /**
     * Memilih kelas aktif dan memuat detail 16 pertemuannya
     */
    async selectClass(classId: string): Promise<void> {
      if (this.selectedClassId === classId && this.selectedClassDetail) {
        return
      }
      this.selectedClassId = classId
      await this.fetchClassDetail(classId)
      this.selectedSessionNumber = 1
    },

    /**
     * Mengubah sesi pertemuan aktif di zona tengah
     */
    selectSession(sessionNumber: number): void {
      if (sessionNumber >= 1 && sessionNumber <= 16) {
        this.selectedSessionNumber = sessionNumber
      }
    },

    /**
     * Menyinkronkan section aktif saat ini tanpa memaksa navigasi
     */
    setActiveSection(section: WorkspaceSectionId): void {
      this.activeSection = section
    },

    /**
     * Berpindah tab section workspace dari komponen anak (mis. EwsAlertBanner)
     */
    navigateSection(section: WorkspaceSectionId): void {
      this.activeSection = section
    },

    /**
     * Memperbarui judul, deskripsi topik, tanggal, atau status sesi pertemuan
     */
    async updateSession(
      sessionId: string,
      payload: {
        title?: string
        topicDescription?: string | null
        sessionDate?: string
        status?: SessionStatus
      }
    ): Promise<ClassSessionDto> {
      const response = await $fetch<ApiResponse<ClassSessionDto>>(`/api/sessions/${sessionId}`, {
        method: 'PATCH',
        body: payload
      })

      if (!response.success || !response.data) {
        throw new Error(response.message || 'Gagal memperbarui detail pertemuan')
      }

      if (this.selectedClassDetail?.sessions) {
        const idx = this.selectedClassDetail.sessions.findIndex(s => s.id === sessionId)
        if (idx !== -1) {
          this.selectedClassDetail.sessions[idx] = response.data
        }
      }

      return response.data
    },

    /**
     * Inisialisasi awal seluruh data akademis workspace
     */
    async initWorkspace(): Promise<void> {
      this.isLoading = true
      try {
        const authStore = useAuthStore()
        if (!authStore.user) {
          await authStore.fetchUser()
        }

        const term = await this.fetchActiveTerm()
        const classes = await this.fetchClasses(term?.id)
        if (classes.length > 0) {
          // Khusus role 'lecturer': prioritaskan kelas yang benar-benar diampu oleh dosen yang login
          const candidateClasses = (authStore.isLecturer && authStore.user?.id)
            ? classes.filter(c => c.lecturerId === authStore.user?.id)
            : classes

          const availableClasses = candidateClasses.length > 0 ? candidateClasses : classes

          // Validasi apakah target kelas yang tersimpan masih valid di antara availableClasses
          const targetId = this.selectedClassId && availableClasses.some(c => c.id === this.selectedClassId)
            ? this.selectedClassId
            : availableClasses[0].id

          await this.selectClass(targetId)
        }
      } finally {
        this.isLoading = false
      }
    }
  }
})
