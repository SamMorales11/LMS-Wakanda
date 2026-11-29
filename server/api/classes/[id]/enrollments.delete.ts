import { and, eq } from 'drizzle-orm'
import { db, classEnrollments } from '../../../database'
import { classService } from '../../../services'
import { unenrollStudentSchema } from '../../../utils/schemas'
import { createApiResponse } from '../../../utils/response'
import { requireUserRole } from '../../../utils/auth'
import { memoryCache, CacheKeys } from '../../../utils/cache'
import { BadRequestError, NotFoundError, handleServerError } from '../../../utils/errors'

export default defineEventHandler(async (event) => {
  try {
    requireUserRole(event, ['admin'])

    const classId = getRouterParam(event, 'id')
    if (!classId) {
      throw new BadRequestError('ID kelas tidak valid')
    }

    await classService.getClassById(classId)

    const query = getQuery(event)
    let rawStudentId = typeof query.studentId === 'string' ? query.studentId : undefined

    if (!rawStudentId) {
      const body = await readBody<{ studentId?: string }>(event).catch(() => null)
      rawStudentId = body?.studentId
    }

    const parsed = unenrollStudentSchema.safeParse({ studentId: rawStudentId })
    if (!parsed.success) {
      throw new BadRequestError(parsed.error.errors[0]?.message || 'Parameter studentId tidak valid')
    }

    const { studentId } = parsed.data

    const deletedRows = await db
      .delete(classEnrollments)
      .where(and(eq(classEnrollments.classId, classId), eq(classEnrollments.studentId, studentId)))
      .returning({ id: classEnrollments.id })

    if (deletedRows.length === 0) {
      throw new NotFoundError('Mahasiswa tidak terdaftar pada kelas ini')
    }

    memoryCache.delete(CacheKeys.enrollment(classId, studentId))

    return createApiResponse(
      { deleted: true, classId, studentId },
      'Mahasiswa berhasil dikeluarkan dari kelas perkuliahan',
      {
        classId,
        studentId,
        requestId: event.context.requestId
      }
    )
  } catch (error) {
    return handleServerError(error)
  }
})
