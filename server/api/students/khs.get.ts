import { gradebookService, exportService } from '../../services'
import { createApiResponse } from '../../utils/response'
import { requireUserRole } from '../../utils/auth'
import { BadRequestError, handleServerError } from '../../utils/errors'

export default defineEventHandler(async (event) => {
  try {
    const user = requireUserRole(event, ['student', 'admin'])
    const query = getQuery(event)

    const termId = typeof query.termId === 'string' && query.termId.trim()
      ? query.termId.trim()
      : undefined
    const format = typeof query.format === 'string' ? query.format.trim().toLowerCase() : 'json'

    // Admin dapat meninjau KHS mahasiswa tertentu via ?studentId=..., sedangkan mahasiswa melihat miliknya sendiri
    const targetStudentId =
      user.role === 'admin' && typeof query.studentId === 'string' && query.studentId.trim()
        ? query.studentId.trim()
        : user.id

    if (user.role === 'admin' && targetStudentId === user.id && !query.studentId) {
      throw new BadRequestError('Administrator wajib menyertakan parameter studentId atau login sebagai mahasiswa')
    }

    const khs = await gradebookService.getStudentKhs(targetStudentId, termId)

    if (format === 'html' || format === 'print') {
      const html = exportService.generateStudentKhsHtml(khs)
      setResponseHeaders(event, {
        'Content-Type': 'text/html; charset=utf-8'
      })
      return html
    }

    return createApiResponse(
      khs,
      `Kartu Hasil Studi (KHS) ${khs.studentName} berhasil dimuat`,
      {
        studentId: khs.studentId,
        selectedTermId: khs.selectedTermId,
        ips: khs.ips,
        ipk: khs.ipk,
        totalCourses: khs.courses.length,
        requestId: event.context.requestId
      }
    )
  } catch (error) {
    return handleServerError(error)
  }
})
