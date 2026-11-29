import { asc, eq } from 'drizzle-orm'
import { db, classEnrollments, users } from '../../../database'
import { classService } from '../../../services'
import { createApiResponse } from '../../../utils/response'
import { requireUserRole } from '../../../utils/auth'
import { BadRequestError, handleServerError } from '../../../utils/errors'
import type { ClassEnrollmentStudentDto } from '~/types'

export default defineEventHandler(async (event) => {
  try {
    requireUserRole(event, ['admin', 'lecturer'])

    const classId = getRouterParam(event, 'id')
    if (!classId) {
      throw new BadRequestError('ID kelas tidak valid')
    }

    await classService.getClassById(classId)

    const rows = await db
      .select({
        id: classEnrollments.id,
        classId: classEnrollments.classId,
        studentId: classEnrollments.studentId,
        status: classEnrollments.status,
        enrolledAt: classEnrollments.enrolledAt,
        studentName: users.name,
        studentEmail: users.email,
        studentNim: users.nimNidn
      })
      .from(classEnrollments)
      .innerJoin(users, eq(classEnrollments.studentId, users.id))
      .where(eq(classEnrollments.classId, classId))
      .orderBy(asc(users.name))

    const list: ClassEnrollmentStudentDto[] = rows.map((r) => ({
      id: r.id,
      classId: r.classId,
      studentId: r.studentId,
      studentName: r.studentName,
      studentEmail: r.studentEmail,
      studentNim: r.studentNim,
      status: r.status,
      enrolledAt: r.enrolledAt instanceof Date ? r.enrolledAt.toISOString() : String(r.enrolledAt)
    }))

    return createApiResponse(list, 'Daftar peserta kelas berhasil diambil', {
      total: list.length,
      requestId: event.context.requestId
    })
  } catch (error) {
    return handleServerError(error)
  }
})
