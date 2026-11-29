import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { eq } from 'drizzle-orm'
import { db, classSessions, courseClasses, courses } from '../../../database'
import { materialRepository } from '../../../repositories'
import { storageService } from '../../../services'
import { requireUserAuth } from '../../../utils/auth'
import { BadRequestError, NotFoundError, handleServerError } from '../../../utils/errors'

const MIME_BY_EXT: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.zip': 'application/zip',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg'
}

function getMimeType(fileName?: string | null, fallback = 'application/pdf'): string {
  if (!fileName) return fallback
  const ext = path.extname(fileName).toLowerCase()
  return MIME_BY_EXT[ext] || fallback
}

function sanitizeDownloadFilename(name: string, defaultExt: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/_+/g, '_')
  if (!cleaned) return `materi${defaultExt}`
  return path.extname(cleaned) ? cleaned : `${cleaned}${defaultExt}`
}

/**
 * Normalizes text for standard PDF Type1 Helvetica encoding and escapes special PDF chars.
 */
function toPdfSafeText(input: string): string {
  const normalized = input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[^\x20-\x7E]/g, ' ')

  return normalized
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
}

function wrapTextLines(text: string, maxCharsPerLine: number): string[] {
  const paragraphs = text.split(/\r?\n/)
  const lines: string[] = []

  for (const paragraph of paragraphs) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean)
    if (words.length === 0) {
      lines.push('')
      continue
    }

    let currentLine = ''
    for (const word of words) {
      if (!currentLine) {
        currentLine = word
      } else if (currentLine.length + 1 + word.length <= maxCharsPerLine) {
        currentLine += ` ${word}`
      } else {
        lines.push(currentLine)
        currentLine = word
      }
    }
    if (currentLine) {
      lines.push(currentLine)
    }
  }

  return lines
}

/**
 * Generates a valid single-page PDF 1.4 document with exact xref byte offsets.
 */
function buildSamplePdfBuffer(params: {
  courseLabel: string
  sessionLabel: string
  title: string
  materialTypeLabel: string
  description: string
  topicDescription: string
  fileName: string
}): Buffer {
  const commands: string[] = []

  // Top Navy Banner Box (#1E3A8A)
  commands.push('0.118 0.227 0.541 rg')
  commands.push('48 732 499 66 re f')

  // Accent Teal Strip (#0D9488)
  commands.push('0.051 0.580 0.533 rg')
  commands.push('48 727 499 5 re f')

  // Banner Texts
  commands.push('BT')
  commands.push('1 1 1 rg')
  commands.push('/F2 11 Tf')
  commands.push('64 776 Td')
  commands.push(`(${toPdfSafeText('INSTITUT TEKNOLOGI WAKANDA - MATERI PERKULIAHAN')}) Tj`)
  commands.push('0 -18 Td')
  commands.push('/F1 10 Tf')
  commands.push(`(${toPdfSafeText(params.courseLabel)}) Tj`)
  commands.push('0 -14 Td')
  commands.push(`(${toPdfSafeText(params.sessionLabel)}) Tj`)
  commands.push('ET')

  // Main Title & Metadata
  let cursorY = 696
  commands.push('BT')
  commands.push('0.059 0.090 0.165 rg')
  commands.push('/F2 16 Tf')
  commands.push(`48 ${cursorY} Td`)

  const titleLines = wrapTextLines(params.title, 54).slice(0, 3)
  titleLines.forEach((line, idx) => {
    if (idx > 0) commands.push('0 -20 Td')
    commands.push(`(${toPdfSafeText(line)}) Tj`)
    cursorY -= 20
  })

  cursorY -= 8
  commands.push('ET')

  // Divider line
  commands.push('0.886 0.910 0.941 RG')
  commands.push('1 w')
  commands.push(`48 ${cursorY} m 547 ${cursorY} l S`)
  cursorY -= 22

  // Helper to draw labeled section
  const drawSection = (heading: string, body: string, maxLines: number) => {
    if (cursorY < 110) return
    commands.push('BT')
    commands.push('0.051 0.580 0.533 rg')
    commands.push('/F2 10 Tf')
    commands.push(`48 ${cursorY} Td`)
    commands.push(`(${toPdfSafeText(heading.toUpperCase())}) Tj`)
    cursorY -= 16

    commands.push('0.200 0.255 0.333 rg')
    commands.push('/F1 11 Tf')
    const wrapped = wrapTextLines(body, 78).slice(0, maxLines)
    wrapped.forEach((line, idx) => {
      commands.push(`0 ${idx === 0 ? -16 : -15} Td`)
      commands.push(`(${toPdfSafeText(line)}) Tj`)
      cursorY -= 15
    })
    commands.push('ET')
    cursorY -= 24
  }

  drawSection(
    `Ringkasan Materi (${params.materialTypeLabel})`,
    params.description || 'Dokumen bahan bacaan dan referensi perkuliahan resmi untuk sesi pertemuan ini.',
    10
  )

  if (params.topicDescription) {
    drawSection('Topik Pembahasan Pertemuan', params.topicDescription, 10)
  }

  drawSection(
    'Catatan Belajar Mahasiswa',
    `Berkas referensi: ${params.fileName}. Gunakan materi ini sebagai panduan diskusi kelas, pengerjaan tugas terstruktur, serta persiapan kuis dan evaluasi semester di LMS Wakanda.`,
    6
  )

  // Footer
  commands.push('0.886 0.910 0.941 RG')
  commands.push('0.8 w')
  commands.push('48 72 m 547 72 l S')
  commands.push('BT')
  commands.push('0.392 0.455 0.545 rg')
  commands.push('/F1 9 Tf')
  commands.push('48 54 Td')
  commands.push(`(${toPdfSafeText('LMS Wakanda Academic Space | Dokumen Pratinjau Materi Perkuliahan')}) Tj`)
  commands.push('ET')

  const streamContent = commands.join('\n')
  const streamLength = Buffer.byteLength(streamContent, 'utf8')

  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    `6 0 obj\n<< /Length ${streamLength} >>\nstream\n${streamContent}\nendstream\nendobj\n`
  ]

  const chunks: Buffer[] = [Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n', 'binary')]
  const offsets: number[] = [0]
  let currentOffset = chunks[0].length

  for (const obj of objects) {
    offsets.push(currentOffset)
    const buf = Buffer.from(obj, 'utf8')
    chunks.push(buf)
    currentOffset += buf.length
  }

  const xrefOffset = currentOffset
  const xrefLines = [`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`]
  for (let i = 1; i <= objects.length; i++) {
    xrefLines.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`)
  }
  xrefLines.push(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`)

  chunks.push(Buffer.from(xrefLines.join(''), 'utf8'))
  return Buffer.concat(chunks)
}

/**
 * Generates a minimal valid uncompressed ZIP archive containing README.txt for seeded CODE materials.
 */
function buildSampleZipBuffer(fileName: string, contentText: string): Buffer {
  const entryName = Buffer.from(fileName, 'utf8')
  const data = Buffer.from(contentText, 'utf8')
  const crc = zlib.crc32(data)

  const localHeader = Buffer.alloc(30)
  localHeader.writeUInt32LE(0x04034b50, 0)
  localHeader.writeUInt16LE(20, 4) // version needed
  localHeader.writeUInt16LE(0, 6) // flags
  localHeader.writeUInt16LE(0, 8) // compression: store
  localHeader.writeUInt16LE(0, 10) // mod time
  localHeader.writeUInt16LE(0x5421, 12) // mod date
  localHeader.writeUInt32LE(crc >>> 0, 14)
  localHeader.writeUInt32LE(data.length, 18)
  localHeader.writeUInt32LE(data.length, 22)
  localHeader.writeUInt16LE(entryName.length, 26)
  localHeader.writeUInt16LE(0, 28) // extra len

  const centralDirOffset = localHeader.length + entryName.length + data.length

  const centralHeader = Buffer.alloc(46)
  centralHeader.writeUInt32LE(0x02014b50, 0)
  centralHeader.writeUInt16LE(20, 4) // version made by
  centralHeader.writeUInt16LE(20, 6) // version needed
  centralHeader.writeUInt16LE(0, 8) // flags
  centralHeader.writeUInt16LE(0, 10) // compression: store
  centralHeader.writeUInt16LE(0, 12) // mod time
  centralHeader.writeUInt16LE(0x5421, 14) // mod date
  centralHeader.writeUInt32LE(crc >>> 0, 16)
  centralHeader.writeUInt32LE(data.length, 20)
  centralHeader.writeUInt32LE(data.length, 24)
  centralHeader.writeUInt16LE(entryName.length, 28)
  centralHeader.writeUInt16LE(0, 30) // extra len
  centralHeader.writeUInt16LE(0, 32) // comment len
  centralHeader.writeUInt16LE(0, 34) // disk number
  centralHeader.writeUInt16LE(0, 36) // internal attrs
  centralHeader.writeUInt32LE(0, 38) // external attrs
  centralHeader.writeUInt32LE(0, 42) // local header offset

  const centralDirSize = centralHeader.length + entryName.length

  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(0, 4)
  eocd.writeUInt16LE(0, 6)
  eocd.writeUInt16LE(1, 8)
  eocd.writeUInt16LE(1, 10)
  eocd.writeUInt32LE(centralDirSize, 12)
  eocd.writeUInt32LE(centralDirOffset, 16)
  eocd.writeUInt16LE(0, 20)

  return Buffer.concat([localHeader, entryName, data, centralHeader, entryName, eocd])
}

export default defineEventHandler(async (event) => {
  try {
    requireUserAuth(event)

    const id = getRouterParam(event, 'id')
    if (!id) {
      throw new BadRequestError('ID materi tidak valid')
    }

    const material = await materialRepository.findById(id)
    if (!material) {
      throw new NotFoundError(`Materi perkuliahan dengan ID '${id}' tidak ditemukan`)
    }

    const query = getQuery(event)
    const isDownload = query.download === '1' || query.download === 'true'

    // 1. Jika materi diunggah ke object storage / local uploads via fileKey
    if (material.fileKey) {
      if (storageService.getDriver() === 'local') {
        const exists = await storageService.checkFileExists(material.fileKey)
        if (exists) {
          const filePath = storageService.getLocalFilePath(material.fileKey)
          const fileName = sanitizeDownloadFilename(material.fileName || path.basename(material.fileKey), '.pdf')
          const mime = getMimeType(fileName)
          setResponseHeaders(event, {
            'Content-Type': mime,
            'Content-Disposition': `${isDownload ? 'attachment' : 'inline'}; filename="${fileName}"`,
            'Cache-Control': 'private, max-age=300'
          })
          return sendStream(event, fs.createReadStream(filePath))
        }
      } else {
        const protocol = getRequestProtocol(event)
        const host = getRequestHost(event)
        const signed = await storageService.createSignedReadUrl(
          { fileKey: material.fileKey, expiresInSeconds: 900 },
          `${protocol}://${host}`
        )
        return sendRedirect(event, signed.signedUrl, 302)
      }
    }

    // 2. Cek apakah file fisik ada di folder public/
    if (material.fileUrl && material.fileUrl.startsWith('/')) {
      const publicRoot = path.resolve(process.cwd(), 'public')
      const relativePath = material.fileUrl.replace(/^\/+/, '')
      const resolvedPath = path.resolve(publicRoot, relativePath)

      if (resolvedPath.startsWith(publicRoot + path.sep) && fs.existsSync(resolvedPath) && fs.statSync(resolvedPath).isFile()) {
        const fileName = sanitizeDownloadFilename(material.fileName || path.basename(resolvedPath), '.pdf')
        const mime = getMimeType(fileName)
        setResponseHeaders(event, {
          'Content-Type': mime,
          'Content-Disposition': `${isDownload ? 'attachment' : 'inline'}; filename="${fileName}"`,
          'Cache-Control': 'private, max-age=300'
        })
        return sendStream(event, fs.createReadStream(resolvedPath))
      }
    }

    // 3. Jika file fisik belum tersedia (data seeding), ambil konteks sesi & mata kuliah lalu generate dinamis
    const contextRows = await db
      .select({
        sessionNumber: classSessions.sessionNumber,
        sessionTitle: classSessions.title,
        topicDescription: classSessions.topicDescription,
        classCode: courseClasses.code,
        courseCode: courses.code,
        courseName: courses.name
      })
      .from(classSessions)
      .innerJoin(courseClasses, eq(classSessions.classId, courseClasses.id))
      .innerJoin(courses, eq(courseClasses.courseId, courses.id))
      .where(eq(classSessions.id, material.sessionId))
      .limit(1)

    const ctx = contextRows[0]
    const courseLabel = ctx
      ? `${ctx.courseCode} - ${ctx.courseName} (Kelas ${ctx.classCode})`
      : 'Mata Kuliah Aktif ITW'
    const sessionLabel = ctx
      ? `Pertemuan ${ctx.sessionNumber}: ${ctx.sessionTitle}`
      : 'Pertemuan Perkuliahan'

    // Jika materi CODE (.zip) diminta unduh, generate ZIP starter berisi README.txt
    if (material.materialType === 'CODE' && isDownload) {
      const zipName = sanitizeDownloadFilename(material.fileName || `${material.title}.zip`, '.zip')
      const readmeContent = [
        `=== ${material.title} ===`,
        `Mata Kuliah : ${courseLabel}`,
        `Pertemuan   : ${sessionLabel}`,
        '',
        'Deskripsi:',
        material.description || 'Paket kode sumber latihan pertemuan.',
        '',
        'Topik Sesi:',
        ctx?.topicDescription || '-',
        '',
        'Catatan: Berkas contoh ini dihasilkan oleh LMS Wakanda Academic Space.'
      ].join('\n')

      const zipBuffer = buildSampleZipBuffer('README.txt', readmeContent)
      setResponseHeaders(event, {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="${zipName}"`,
        'Content-Length': String(zipBuffer.length),
        'Cache-Control': 'private, max-age=300'
      })
      return zipBuffer
    }

    // Generate PDF valid ringan secara dinamis untuk preview / download
    const typeLabelMap: Record<string, string> = {
      SLIDE: 'Slide Kuliah',
      DOCUMENT: 'Dokumen Bacaan',
      CODE: 'Panduan Kode Sumber',
      VIDEO: 'Ringkasan Video'
    }
    const pdfName = sanitizeDownloadFilename(
      material.fileName?.replace(/\.[^.]+$/, '.pdf') || `${material.title}.pdf`,
      '.pdf'
    )

    const pdfBuffer = buildSamplePdfBuffer({
      courseLabel,
      sessionLabel,
      title: material.title,
      materialTypeLabel: typeLabelMap[material.materialType] || material.materialType,
      description: material.description || '',
      topicDescription: ctx?.topicDescription || '',
      fileName: material.fileName || pdfName
    })

    setResponseHeaders(event, {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `${isDownload ? 'attachment' : 'inline'}; filename="${pdfName}"`,
      'Content-Length': String(pdfBuffer.length),
      'Cache-Control': 'private, max-age=300'
    })

    return pdfBuffer
  } catch (error) {
    return handleServerError(error)
  }
})
