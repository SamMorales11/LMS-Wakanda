import { asc, eq } from 'drizzle-orm'
import { db, programs } from '../../database'
import { createApiResponse } from '../../utils/response'
import { handleServerError } from '../../utils/errors'
import type { ProgramDto } from '~/types'

export default defineEventHandler(async (event) => {
  try {
    const rows = await db
      .select()
      .from(programs)
      .where(eq(programs.isActive, true))
      .orderBy(asc(programs.code))

    const list: ProgramDto[] = rows.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      degree: r.degree,
      description: r.description,
      isActive: r.isActive
    }))

    return createApiResponse(list, 'Daftar program studi berhasil diambil', {
      total: list.length,
      requestId: event.context.requestId
    })
  } catch (error) {
    return handleServerError(error)
  }
})
