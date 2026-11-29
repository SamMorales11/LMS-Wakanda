import { eq } from 'drizzle-orm'
import { db, classSessions } from '../../../database'
import { classRepository } from '../../../repositories'
import { updateClassSessionSchema } from '../../../utils/schemas'
import { validateBody } from '../../../utils/validation'
import { createApiResponse } from '../../../utils/response'
import { requireUserRole } from '../../../utils/auth'
import { memoryCache, CacheKeys } from '../../../utils/cache'
import { BadRequestError, ForbiddenError, NotFoundError, handleServerError } from '../../../utils/errors'
import type { ClassSessionDto } from '~/types'

export default defineEventHandler(async (event) => {
  try {
    const user = requireUserRole(event, ['lecturer', 'admin'])

    const sessionId = getRouterParam(event, 'sessionId')
    if (!sessionId) {
      throw new BadRequestError('Parameter sessionId tidak valid')
    }

    const body = await validateBody(event, updateClassSessionSchema)

    const [existing] = await db
      .select()
      .from(classSessions)
      .where(eq(classSessions.id, sessionId))
      .limit(1)

    if (!existing) {
      throw new NotFoundError(`Sesi pertemuan dengan ID '${sessionId}' tidak ditemukan`)
    }

    // Jika peran adalah dosen, pastikan dosen tersebut ditugaskan di kelas ini
    if (user.role === 'lecturer') {
      const isAssigned = await classRepository.isLecturerAssignedToClass(existing.classId, user.id)
      if (!isAssigned) {
        throw new ForbiddenError('Akses ditolak: Anda tidak ditugaskan sebagai dosen pengampu kelas ini')
      }
    }

    const [updated] = await db
      .update(classSessions)
      .set({
        ...(body.title !== undefined && { title: body.title }),
        ...(body.topicDescription !== undefined && { topicDescription: body.topicDescription || null }),
        ...(body.sessionDate !== undefined && { sessionDate: body.sessionDate }),
        ...(body.status !== undefined && { status: body.status }),
        updatedAt: new Date()
      })
      .where(eq(classSessions.id, sessionId))
      .returning()

    memoryCache.delete(CacheKeys.session(sessionId))

    const dto: ClassSessionDto = {
      id: updated.id,
      classId: updated.classId,
      sessionNumber: updated.sessionNumber,
      title: updated.title,
      topicDescription: updated.topicDescription,
      sessionDate: updated.sessionDate,
      startTime: updated.startTime,
      endTime: updated.endTime,
      sessionType: updated.sessionType,
      status: updated.status,
      createdAt: updated.createdAt instanceof Date ? updated.createdAt.toISOString() : String(updated.createdAt),
      updatedAt: updated.updatedAt instanceof Date ? updated.updatedAt.toISOString() : String(updated.updatedAt)
    }

    return createApiResponse(
      dto,
      `Pertemuan ${dto.sessionNumber} berhasil diperbarui`,
      {
        sessionId: dto.id,
        status: dto.status,
        requestId: event.context.requestId
      }
    )
  } catch (error) {
    return handleServerError(error)
  }
})
