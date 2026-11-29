<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useQuizStore } from '~/stores/useQuizStore'
import type { QuizDto, QuizQuestion, QuizType, QuestionType } from '~/types'

const props = defineProps<{
  isOpen: boolean
  classId: string
  sessionId?: string | null
  sessionNumber?: number | null
  editQuiz?: QuizDto | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'saved', quiz: QuizDto): void
}>()

const quizStore = useQuizStore()

// Metadata Ujian / Kuis
const title = ref('')
const description = ref('')
const quizType = ref<QuizType>('QUIZ')
const durationMinutes = ref(30)
const passingScore = ref(70)
const maxScore = ref(100)
const startTime = ref('')
const endTime = ref('')
const shuffleQuestions = ref(true)
const maxAttempts = ref(1)
const isPublished = ref(true)

// Bank Soal Dinamis
const questions = ref<QuizQuestion[]>([])

const isLoadingDetail = ref(false)
const isSubmitting = ref(false)
const formError = ref<string | null>(null)

const isEditMode = computed(() => Boolean(props.editQuiz?.id))

const totalQuestionPoints = computed(() =>
  questions.value.reduce((sum, q) => sum + (Number(q.points) || 0), 0)
)

const createUid = (prefix: string) => `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`

const makeDefaultMcqQuestion = (points = 25): QuizQuestion => {
  const optA = createUid('opt')
  const optB = createUid('opt')
  const optC = createUid('opt')
  const optD = createUid('opt')
  return {
    id: createUid('q'),
    type: 'MULTIPLE_CHOICE',
    prompt: '',
    points,
    options: [
      { id: optA, text: '' },
      { id: optB, text: '' },
      { id: optC, text: '' },
      { id: optD, text: '' }
    ],
    correctOptionId: optA,
    explanation: ''
  }
}

const makeDefaultEssayQuestion = (points = 25): QuizQuestion => ({
  id: createUid('q'),
  type: 'ESSAY',
  prompt: '',
  points,
  rubric: ''
})

const toLocalDateTimeInput = (iso?: string | null): string => {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const initFormForCreate = () => {
  const now = new Date()
  const nextWeek = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)

  if (props.sessionNumber === 8) {
    quizType.value = 'MIDTERM_EXAM'
    durationMinutes.value = 90
  } else if (props.sessionNumber === 16) {
    quizType.value = 'FINAL_EXAM'
    durationMinutes.value = 120
  } else {
    quizType.value = 'QUIZ'
    durationMinutes.value = 30
  }

  title.value = ''
  description.value = ''
  passingScore.value = 70
  maxScore.value = 100
  startTime.value = toLocalDateTimeInput(now.toISOString())
  endTime.value = toLocalDateTimeInput(nextWeek.toISOString())
  shuffleQuestions.value = true
  maxAttempts.value = 1
  isPublished.value = true
  questions.value = [makeDefaultMcqQuestion(100)]
}

const loadQuizForEdit = async (quiz: QuizDto) => {
  isLoadingDetail.value = true
  formError.value = null

  try {
    const detail = await quizStore.fetchQuizDetail(quiz.id)
    title.value = detail.title
    description.value = detail.description || ''
    quizType.value = detail.quizType
    durationMinutes.value = detail.durationMinutes
    passingScore.value = Number(detail.passingScore) || 70
    maxScore.value = Number(detail.maxScore) || 100
    startTime.value = toLocalDateTimeInput(detail.startTime)
    endTime.value = toLocalDateTimeInput(detail.endTime)
    shuffleQuestions.value = detail.shuffleQuestions
    maxAttempts.value = detail.maxAttempts
    isPublished.value = detail.isPublished

    const loadedQuestions = (detail.questions || []).map((q) => ({
      id: q.id || createUid('q'),
      type: q.type,
      prompt: q.prompt || '',
      points: Number(q.points) || 10,
      options: q.type === 'MULTIPLE_CHOICE'
        ? (q.options || []).map((opt) => ({ id: opt.id || createUid('opt'), text: opt.text || '' }))
        : undefined,
      correctOptionId: q.correctOptionId || (q.options?.[0]?.id ?? null),
      explanation: q.explanation || '',
      rubric: q.rubric || ''
    }))

    questions.value = loadedQuestions.length > 0 ? loadedQuestions : [makeDefaultMcqQuestion(100)]
  } catch (err: any) {
    formError.value = err.message || 'Gagal memuat detail soal ujian'
  } finally {
    isLoadingDetail.value = false
  }
}

watch(
  () => [props.isOpen, props.editQuiz?.id],
  ([open]) => {
    if (!open) return
    formError.value = null
    if (props.editQuiz) {
      loadQuizForEdit(props.editQuiz)
    } else {
      initFormForCreate()
    }
  },
  { immediate: true }
)

// Aksi Bank Soal Dinamis
const handleAddQuestion = (type: QuestionType) => {
  if (type === 'MULTIPLE_CHOICE') {
    questions.value.push(makeDefaultMcqQuestion(20))
  } else {
    questions.value.push(makeDefaultEssayQuestion(25))
  }
}

const handleRemoveQuestion = (index: number) => {
  if (questions.value.length <= 1) return
  questions.value.splice(index, 1)
}

const handleQuestionTypeChange = (index: number, newType: QuestionType) => {
  const q = questions.value[index]
  if (!q || q.type === newType) return

  q.type = newType
  if (newType === 'MULTIPLE_CHOICE') {
    if (!q.options || q.options.length < 2) {
      const optA = createUid('opt')
      const optB = createUid('opt')
      q.options = [
        { id: optA, text: '' },
        { id: optB, text: '' }
      ]
      q.correctOptionId = optA
    } else if (!q.correctOptionId || !q.options.some((o) => o.id === q.correctOptionId)) {
      q.correctOptionId = q.options[0].id
    }
  } else {
    q.rubric = q.rubric || ''
  }
}

const handleAddOption = (qIndex: number) => {
  const q = questions.value[qIndex]
  if (!q || q.type !== 'MULTIPLE_CHOICE') return
  if (!q.options) q.options = []
  if (q.options.length >= 6) return
  q.options.push({ id: createUid('opt'), text: '' })
}

const handleRemoveOption = (qIndex: number, optIndex: number) => {
  const q = questions.value[qIndex]
  if (!q || !q.options || q.options.length <= 2) return
  const removed = q.options.splice(optIndex, 1)[0]
  if (removed && q.correctOptionId === removed.id) {
    q.correctOptionId = q.options[0]?.id || null
  }
}

const syncMaxScoreToTotalPoints = () => {
  if (totalQuestionPoints.value > 0) {
    maxScore.value = totalQuestionPoints.value
  }
}

const validateForm = (): string | null => {
  if (title.value.trim().length < 3) {
    return 'Judul kuis/ujian minimal 3 karakter.'
  }
  if (!startTime.value || !endTime.value) {
    return 'Jadwal mulai dan selesai ujian wajib diisi.'
  }
  const startMs = new Date(startTime.value).getTime()
  const endMs = new Date(endTime.value).getTime()
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
    return 'Waktu selesai ujian harus lebih lambat daripada waktu mulai.'
  }
  if (Number(durationMinutes.value) < 5 || Number(durationMinutes.value) > 360) {
    return 'Durasi pengerjaan harus antara 5 hingga 360 menit.'
  }
  if (questions.value.length === 0) {
    return 'Minimal harus terdapat 1 butir soal.'
  }

  for (let i = 0; i < questions.value.length; i++) {
    const q = questions.value[i]
    const num = i + 1
    if (!q.prompt.trim()) {
      return `Teks pertanyaan pada Soal #${num} wajib diisi.`
    }
    if (!q.points || Number(q.points) < 1) {
      return `Bobot poin pada Soal #${num} minimal 1.`
    }
    if (q.type === 'MULTIPLE_CHOICE') {
      if (!q.options || q.options.length < 2) {
        return `Soal #${num} (Pilihan Ganda) minimal harus memiliki 2 opsi jawaban.`
      }
      const emptyOpt = q.options.find((opt) => !opt.text.trim())
      if (emptyOpt) {
        return `Seluruh teks opsi jawaban pada Soal #${num} wajib diisi.`
      }
      if (!q.correctOptionId || !q.options.some((opt) => opt.id === q.correctOptionId)) {
        return `Pilih 1 kunci jawaban yang benar pada Soal #${num}.`
      }
    }
  }

  return null
}

const handleSubmit = async () => {
  formError.value = validateForm()
  if (formError.value) return

  isSubmitting.value = true
  try {
    const sanitizedQuestions: QuizQuestion[] = questions.value.map((q) => {
      if (q.type === 'MULTIPLE_CHOICE') {
        return {
          id: q.id,
          type: 'MULTIPLE_CHOICE',
          prompt: q.prompt.trim(),
          points: Number(q.points),
          options: (q.options || []).map((opt) => ({
            id: opt.id,
            text: opt.text.trim()
          })),
          correctOptionId: q.correctOptionId || q.options?.[0]?.id || null,
          explanation: q.explanation?.trim() || null
        }
      }
      return {
        id: q.id,
        type: 'ESSAY',
        prompt: q.prompt.trim(),
        points: Number(q.points),
        rubric: q.rubric?.trim() || null
      }
    })

    const commonPayload = {
      sessionId: props.sessionId || null,
      title: title.value.trim(),
      description: description.value.trim() || null,
      quizType: quizType.value,
      durationMinutes: Number(durationMinutes.value),
      maxScore: Number(maxScore.value) || totalQuestionPoints.value || 100,
      passingScore: Number(passingScore.value) || 0,
      startTime: new Date(startTime.value).toISOString(),
      endTime: new Date(endTime.value).toISOString(),
      shuffleQuestions: shuffleQuestions.value,
      maxAttempts: Number(maxAttempts.value) || 1,
      isPublished: isPublished.value,
      questions: sanitizedQuestions
    }

    let saved: QuizDto
    if (props.editQuiz) {
      saved = await quizStore.updateQuiz(props.editQuiz.id, commonPayload, props.sessionId)
    } else {
      saved = await quizStore.createQuiz({
        classId: props.classId,
        ...commonPayload
      })
    }

    emit('saved', saved)
    emit('close')
  } catch (err: any) {
    formError.value = err.message || 'Gagal menyimpan kuis/ujian'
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
    <div class="relative w-full max-w-3xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
      <!-- Header -->
      <div class="bg-academic-navy text-white px-6 py-4 flex items-center justify-between shrink-0">
        <div>
          <span class="text-[10px] font-mono uppercase tracking-widest text-teal-300 font-bold">
            {{ isEditMode ? 'Edit Evaluasi Daring' : 'Buat Evaluasi Daring' }} &bull; Pertemuan {{ sessionNumber || '-' }}
          </span>
          <h3 class="text-base font-bold font-jakarta">
            {{ isEditMode ? 'Perbarui Kuis / Ujian Perkuliahan' : 'Buat Kuis / UTS / UAS Baru' }}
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
      <div v-if="formError" class="px-6 py-3 bg-red-50 text-semantic-danger text-xs border-b border-red-200 font-inter shrink-0">
        {{ formError }}
      </div>

      <!-- Loading Detail (Edit Mode) -->
      <div v-if="isLoadingDetail" class="p-12 text-center space-y-3 flex-1">
        <div class="w-8 h-8 border-2 border-scholarly-teal border-t-transparent rounded-full animate-spin mx-auto"></div>
        <p class="text-xs text-slate-500 font-inter">Memuat data kuis dan bank soal...</p>
      </div>

      <!-- Form Body -->
      <form v-else @submit.prevent="handleSubmit" class="flex-1 overflow-y-auto p-6 space-y-6 text-xs font-inter">
        <!-- 1. Pengaturan Umum Ujian -->
        <div class="space-y-4">
          <div class="flex items-center justify-between border-b border-slate-100 pb-2">
            <h4 class="text-xs font-bold uppercase tracking-wider text-academic-navy font-mono">
              1. Informasi &amp; Jadwal Evaluasi
            </h4>

            <!-- Toggle Publish / Draft -->
            <label class="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                v-model="isPublished"
                type="checkbox"
                class="rounded text-scholarly-teal focus:ring-scholarly-teal"
              />
              <span
                class="px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase border"
                :class="isPublished ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-800 border-amber-200'"
              >
                {{ isPublished ? 'Terpublikasi (Tampil ke Mahasiswa)' : 'Draft (Disembunyikan)' }}
              </span>
            </label>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div class="sm:col-span-2 space-y-1.5">
              <label class="block font-semibold text-slate-700 font-jakarta">
                Judul Kuis / Ujian <span class="text-semantic-danger">*</span>
              </label>
              <input
                v-model="title"
                type="text"
                required
                placeholder="mis. Kuis 2: Analisis Kompleksitas & Tree"
                class="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-scholarly-teal text-xs"
              />
            </div>

            <div class="space-y-1.5">
              <label class="block font-semibold text-slate-700 font-jakarta">
                Jenis Evaluasi
              </label>
              <select
                v-model="quizType"
                class="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-scholarly-teal text-xs bg-white font-semibold"
              >
                <option value="QUIZ">Kuis (QUIZ)</option>
                <option value="MIDTERM_EXAM">Ujian Tengah Semester (UTS)</option>
                <option value="FINAL_EXAM">Ujian Akhir Semester (UAS)</option>
              </select>
            </div>
          </div>

          <div class="space-y-1.5">
            <label class="block font-semibold text-slate-700 font-jakarta">
              Deskripsi / Instruksi Pengerjaan
            </label>
            <textarea
              v-model="description"
              rows="2"
              placeholder="Petunjuk singkat pengerjaan untuk mahasiswa..."
              class="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-scholarly-teal text-xs"
            ></textarea>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div class="space-y-1.5">
              <label class="block font-semibold text-slate-700 font-jakarta">
                Waktu Mulai Dibuka <span class="text-semantic-danger">*</span>
              </label>
              <input
                v-model="startTime"
                type="datetime-local"
                required
                class="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-scholarly-teal font-mono text-xs"
              />
            </div>

            <div class="space-y-1.5">
              <label class="block font-semibold text-slate-700 font-jakarta">
                Waktu Berakhir / Ditutup <span class="text-semantic-danger">*</span>
              </label>
              <input
                v-model="endTime"
                type="datetime-local"
                required
                class="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-scholarly-teal font-mono text-xs"
              />
            </div>
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div class="space-y-1">
              <label class="block font-semibold text-slate-700 font-jakarta">Durasi (Menit)</label>
              <input
                v-model.number="durationMinutes"
                type="number"
                min="5"
                max="360"
                class="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-scholarly-teal font-mono text-xs"
              />
            </div>

            <div class="space-y-1">
              <label class="block font-semibold text-slate-700 font-jakarta">Nilai Maks</label>
              <input
                v-model.number="maxScore"
                type="number"
                min="1"
                max="1000"
                class="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-scholarly-teal font-mono text-xs"
              />
            </div>

            <div class="space-y-1">
              <label class="block font-semibold text-slate-700 font-jakarta">Nilai KKM</label>
              <input
                v-model.number="passingScore"
                type="number"
                min="0"
                max="1000"
                class="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-scholarly-teal font-mono text-xs"
              />
            </div>

            <div class="space-y-1">
              <label class="block font-semibold text-slate-700 font-jakarta">Maks Percobaan</label>
              <input
                v-model.number="maxAttempts"
                type="number"
                min="1"
                max="10"
                class="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-scholarly-teal font-mono text-xs"
              />
            </div>
          </div>

          <label class="inline-flex items-center gap-2 text-slate-600 cursor-pointer">
            <input v-model="shuffleQuestions" type="checkbox" class="rounded text-scholarly-teal focus:ring-scholarly-teal" />
            <span>Acak urutan soal untuk setiap mahasiswa</span>
          </label>
        </div>

        <!-- 2. Dynamic Question Builder -->
        <div class="space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
            <div class="flex items-center gap-2">
              <h4 class="text-xs font-bold uppercase tracking-wider text-academic-navy font-mono">
                2. Bank Soal ({{ questions.length }} Butir)
              </h4>
              <span class="px-2 py-0.5 rounded bg-teal-50 text-scholarly-teal border border-teal-200 font-mono text-[10px] font-bold">
                Total Poin Soal: {{ totalQuestionPoints }}
              </span>
              <button
                v-if="totalQuestionPoints > 0 && totalQuestionPoints !== maxScore"
                type="button"
                @click="syncMaxScoreToTotalPoints"
                class="text-[10px] font-semibold text-academic-navy hover:underline"
              >
                Samakan Nilai Maks
              </button>
            </div>

            <div class="flex items-center gap-2">
              <button
                type="button"
                @click="handleAddQuestion('MULTIPLE_CHOICE')"
                class="px-3 py-1.5 rounded-lg bg-scholarly-teal hover:bg-teal-700 text-white font-bold text-[11px] font-jakarta transition"
              >
                + Pilihan Ganda
              </button>
              <button
                type="button"
                @click="handleAddQuestion('ESSAY')"
                class="px-3 py-1.5 rounded-lg bg-academic-navy hover:bg-blue-900 text-white font-bold text-[11px] font-jakarta transition"
              >
                + Soal Esai
              </button>
            </div>
          </div>

          <!-- Daftar Soal -->
          <div class="space-y-4">
            <div
              v-for="(q, qIdx) in questions"
              :key="q.id"
              class="p-4 rounded-2xl border border-slate-200 bg-slate-50/60 space-y-3"
            >
              <!-- Bar Atas Kartu Soal -->
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                  <span class="px-2 py-0.5 rounded bg-academic-navy text-white font-mono text-[10px] font-bold">
                    Soal #{{ qIdx + 1 }}
                  </span>
                  <select
                    :value="q.type"
                    @change="handleQuestionTypeChange(qIdx, ($event.target as HTMLSelectElement).value as QuestionType)"
                    class="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-[11px] font-semibold text-slate-700 focus:outline-none focus:ring-1 focus:ring-scholarly-teal"
                  >
                    <option value="MULTIPLE_CHOICE">Pilihan Ganda</option>
                    <option value="ESSAY">Esai Reflektif</option>
                  </select>
                </div>

                <div class="flex items-center gap-2">
                  <label class="flex items-center gap-1.5 text-[11px] text-slate-600 font-mono">
                    <span>Poin:</span>
                    <input
                      v-model.number="q.points"
                      type="number"
                      min="1"
                      max="1000"
                      class="w-16 px-2 py-1 rounded-lg border border-slate-300 bg-white text-center font-bold focus:outline-none focus:ring-1 focus:ring-scholarly-teal"
                    />
                  </label>

                  <button
                    v-if="questions.length > 1"
                    type="button"
                    @click="handleRemoveQuestion(qIdx)"
                    title="Hapus Soal"
                    class="p-1.5 rounded-lg text-slate-400 hover:text-semantic-danger hover:bg-red-50 transition"
                  >
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>
              </div>

              <!-- Teks Pertanyaan -->
              <textarea
                v-model="q.prompt"
                rows="2"
                placeholder="Tulis pertanyaan soal di sini..."
                class="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-scholarly-teal text-xs"
              ></textarea>

              <!-- Opsi Pilihan Ganda -->
              <div v-if="q.type === 'MULTIPLE_CHOICE'" class="space-y-2 pt-1">
                <div class="flex items-center justify-between">
                  <span class="text-[11px] font-semibold text-slate-600">
                    Pilihan Jawaban (pilih radio button untuk Kunci Jawaban):
                  </span>
                  <button
                    v-if="(q.options?.length || 0) < 6"
                    type="button"
                    @click="handleAddOption(qIdx)"
                    class="text-[11px] font-bold text-scholarly-teal hover:underline"
                  >
                    + Tambah Opsi
                  </button>
                </div>

                <div class="space-y-1.5">
                  <div
                    v-for="(opt, optIdx) in q.options"
                    :key="opt.id"
                    class="flex items-center gap-2"
                  >
                    <input
                      type="radio"
                      :name="`correct_${q.id}`"
                      :value="opt.id"
                      v-model="q.correctOptionId"
                      class="text-scholarly-teal focus:ring-scholarly-teal shrink-0"
                      title="Tandai sebagai kunci jawaban benar"
                    />
                    <span class="w-6 h-6 rounded bg-white border border-slate-300 font-mono font-bold text-[10px] flex items-center justify-center shrink-0 text-slate-600">
                      {{ String.fromCharCode(65 + optIdx) }}
                    </span>
                    <input
                      v-model="opt.text"
                      type="text"
                      :placeholder="`Teks opsi ${String.fromCharCode(65 + optIdx)}...`"
                      class="flex-1 px-3 py-1.5 rounded-lg border bg-white text-xs focus:outline-none focus:ring-1 focus:ring-scholarly-teal"
                      :class="q.correctOptionId === opt.id ? 'border-emerald-400 bg-emerald-50/30' : 'border-slate-300'"
                    />
                    <button
                      v-if="(q.options?.length || 0) > 2"
                      type="button"
                      @click="handleRemoveOption(qIdx, optIdx)"
                      title="Hapus Opsi"
                      class="p-1 text-slate-400 hover:text-semantic-danger transition"
                    >
                      <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </div>
                </div>
              </div>

              <!-- Rubrik Esai -->
              <div v-else class="space-y-1 pt-1">
                <label class="text-[11px] font-semibold text-slate-600 block">
                  Rubrik / Kunci Penilaian Esai (Opsional, hanya terlihat oleh dosen):
                </label>
                <input
                  v-model="q.rubric"
                  type="text"
                  placeholder="mis. Menjelaskan kompleksitas O(log n) beserta contoh implementasi..."
                  class="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:ring-1 focus:ring-scholarly-teal"
                />
              </div>
            </div>
          </div>
        </div>
      </form>

      <!-- Footer Actions -->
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
          :disabled="isSubmitting || isLoadingDetail"
          class="px-5 py-2 rounded-xl bg-academic-navy hover:bg-blue-900 text-white font-bold text-xs font-jakarta transition shadow-xs flex items-center gap-2 disabled:opacity-50"
        >
          <span v-if="isSubmitting" class="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
          <span>{{ isEditMode ? 'Simpan Perubahan' : 'Simpan Kuis / Ujian' }}</span>
        </button>
      </div>
    </div>
  </div>
</template>
