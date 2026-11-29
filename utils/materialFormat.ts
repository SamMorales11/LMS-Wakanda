import type { SessionMaterialDto, SessionMaterialType } from '~/types'

export type MaterialActionKind = 'pdf' | 'code' | 'link'

const MATERIAL_TYPE_LABELS: Record<SessionMaterialType, string> = {
  SLIDE: 'Slide PDF',
  DOCUMENT: 'Dokumen',
  CODE: 'Kode Sumber',
  VIDEO: 'Video'
}

export function getMaterialTypeLabel(materialType: SessionMaterialType): string {
  return MATERIAL_TYPE_LABELS[materialType] || materialType
}

/**
 * Menentukan jenis aksi yang tepat untuk setiap tipe materi:
 * - 'link': Video atau tautan eksternal (dibuka di tab baru)
 * - 'code': Kode sumber (.zip) untuk diunduh langsung tanpa PDF viewer
 * - 'pdf' : Slide/Dokumen untuk dipratinjau di PdfViewerModal
 */
export function getMaterialActionKind(material: SessionMaterialDto): MaterialActionKind {
  const hasExternalHttpUrl = Boolean(
    material.externalUrl ||
    (material.fileUrl && /^https?:\/\//i.test(material.fileUrl) && !material.fileKey)
  )

  if (material.materialType === 'VIDEO' || hasExternalHttpUrl) {
    return 'link'
  }
  if (material.materialType === 'CODE') {
    return 'code'
  }
  return 'pdf'
}

export function getMaterialExternalHref(material: SessionMaterialDto): string {
  return material.externalUrl || material.fileUrl || '#'
}

export function getMaterialPreviewUrl(material: SessionMaterialDto): string {
  return `/api/materials/${material.id}/preview`
}

export function getMaterialDownloadUrl(material: SessionMaterialDto): string {
  return `/api/materials/${material.id}/preview?download=1`
}
