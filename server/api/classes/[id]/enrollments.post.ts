import { and, eq, inArray } from 'drizzle-orm'
import { db, classEnrollments, users } from '../../../database'
import { classService } from '../../../services'
import { enrollStudentsSchema } from '../../../utils/schemas'
import { validateBody } from '../../../utils/validation'
import { createApiResponse } from '../../../utils/response'
import { requireUserRole } from '../../../utils/auth'
import { memoryCache, CacheKeys } from '../../../utils/cache'
import { BadRequestError, handleServerError } from '../../../utils/errors'
import type { ClassEnrollmentStudentDto } from '~/types'

export default defineEventHandler(async (event) => {
  try {
    requireUserRole(event, ['admin'])

    const classId = getRouterParam(event, 'id')
    if (!classId) {
      throw new BadRequestError('ID kelas tidak valid')
    }

    const cls = await classService.getClassById(classId)
    const body = await validateBody(event, enrollStudentsSchema)

    const targetIds = Array.from(
      new Set([
        ...(body.studentId ? [body.studentId] : []),
        ...(body.studentIds || [])
      ])
    )

    // Verifikasi seluruh user ada dan berperan sebagai mahasiswa
    const targetUsers = await db
      .select({ id: users.id, role: users.role, name: users.name, email: users.email, nimNidn: users.nimNidn })
      .from(users)
      .where(inArray(users.id, targetIds))

    if (targetUsers.length !== targetIds.length) {
      throw new BadRequestError('Sebagian ID mahasiswa tidak ditemukan di sistem')
    }

    const nonStudent = targetUsers.find((u) => u.role !== 'student')
    if (nonStudent) {
      throw new BadRequestError(`Pengguna '${nonStudent.name}' bukan merupakan akun Mahasiswa`)
    }

    // Cek kapasitas kelas terhadap peserta aktif saat ini
    const currentEnrolled = await db
      .select({ studentId: classEnrollments.studentId, status: classEnrollments.status })
      .from(classEnrollments)
      .where(and(eq(classEnrollments.classId, classId), eq(classEnrollments.status, 'ENROLLED')))

    const currentEnrolledSet = new Set(currentEnrolled.map((r) => r.studentId))
    const newAdditions = targetIds.filter((id) => !currentEnrolledSet.has(id))

    if (currentEnrolledSet.size + newAdditions.length > cls.capacity) {
      throw new BadRequestError(
        `Kapasitas kelas '${cls.code}' (${cls.capacity} mahasiswa) tidak mencukupi untuk menambahkan ${newAdditions.length} mahasiswa baru`
      )
    }

    const now = new Date()
    const valuesToInsert = targetIds.map((studentId) => ({
      classId,
      studentId,
      status: 'ENROLLED' as const,
      enrolledAt: now,
      updatedAt: now
    }))

    await db
      .insert(classEnrollments)
      .values(valuesToInsert)
      .onConflictDoUpdate({
        target: [classEnrollments.classId, classEnrollments.studentId],
        set: {
          status: 'ENROLLED',
          enrolledAt: now,
          updatedAt: now
        }
      })

    for (const sid of targetIds) {
      memoryCache.delete(CacheKeys.enrollment(classId, sid))
    }

    const updatedRows = await db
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
      .where(and(eq(classEnrollments.classId, classId), inArray(classEnrollments.studentId, targetIds)))

    const result: ClassEnrollmentStudentDto[] = updatedRows.map((r) => ({
      id: r.id,
      classId: r.classId,
      studentId: r.studentId,
      studentName: r.studentName,
      studentEmail: r.studentEmail,
      studentNim: r.studentNim,
      status: r.status,
      enrolledAt: r.enrolledAt instanceof Date ? r.enrolledAt.toISOString() : String(r.enrolledAt)
    }))

    setResponseStatus(event, 201)
    return createApiResponse(
      result,
      `${targetIds.length} mahasiswa berhasil didaftarkan ke kelas ${cls.courseCode || ''} ${cls.code}`.trim(),
      {
        classId,
        enrolledCount: result.length,
        requestId: event.context.requestId
      }
    )
  } catch (error) {
    return handleServerError(error)
  }
})
