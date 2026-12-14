/**
 * Zero-dependency, 100% synchronous OOXML (.xlsx) workbook builder.
 *
 * Produces a standards-compliant SpreadsheetML (ECMA-376) ZIP archive with
 * explicit UTF-8 XML parts, sharedStrings.xml, styled header row, frozen pane,
 * and auto-fitted column widths (accounting for Korean full-width glyphs).
 *
 * Why .xlsx instead of .csv:
 * iOS KakaoTalk's in-app document viewer and QuickLook frequently ignore CSV
 * UTF-8 BOM headers and garble Korean text, whereas OOXML .xlsx embeds UTF-8
 * XML metadata and renders cleanly across iPhone KakaoTalk, Apple Files/Numbers,
 * Windows/macOS Microsoft Excel, Hancom Cell, and Google Sheets.
 */

export type XlsxCellValue = string | number | null | undefined

const textEncoder = new TextEncoder()

// Precompute IEEE 802.3 CRC-32 lookup table
const CRC32_TABLE = new Uint32Array(256)
for (let i = 0; i < 256; i++) {
  let c = i
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  }
  CRC32_TABLE[i] = c >>> 0
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function getDosDateTime(date: Date): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, Math.min(2107, date.getFullYear()))
  const month = date.getMonth() + 1
  const day = date.getDate()
  const hours = date.getHours()
  const minutes = date.getMinutes()
  const seconds = Math.floor(date.getSeconds() / 2)

  const dosTime = ((hours & 0x1f) << 11) | ((minutes & 0x3f) << 5) | (seconds & 0x1f)
  const dosDate = (((year - 1980) & 0x7f) << 9) | ((month & 0x0f) << 5) | (day & 0x1f)
  return { dosTime, dosDate }
}

interface ZipEntry {
  name: string
  data: Uint8Array
}

/**
 * Packages pure-ASCII-named entries into a standard PKZIP 2.0 archive (STORE method 0).
 */
function buildZip(entries: ZipEntry[], now: Date): Uint8Array {
  const { dosTime, dosDate } = getDosDateTime(now)
  const encodedEntries = entries.map((entry) => {
    const nameBytes = textEncoder.encode(entry.name)
    return {
      nameBytes,
      data: entry.data,
      crc: crc32(entry.data),
      offset: 0,
    }
  })

  let localTotalSize = 0
  let centralTotalSize = 0
  for (const e of encodedEntries) {
    e.offset = localTotalSize
    localTotalSize += 30 + e.nameBytes.length + e.data.length
    centralTotalSize += 46 + e.nameBytes.length
  }

  const totalSize = localTotalSize + centralTotalSize + 22
  const buffer = new ArrayBuffer(totalSize)
  const view = new DataView(buffer)
  const out = new Uint8Array(buffer)

  // 1. Local file headers + payloads
  let cursor = 0
  for (const e of encodedEntries) {
    view.setUint32(cursor, 0x04034b50, true) // Local file header signature
    view.setUint16(cursor + 4, 20, true) // Version needed to extract (2.0)
    view.setUint16(cursor + 6, 0, true) // General purpose bit flag
    view.setUint16(cursor + 8, 0, true) // Compression method: 0 (STORE)
    view.setUint16(cursor + 10, dosTime, true)
    view.setUint16(cursor + 12, dosDate, true)
    view.setUint32(cursor + 14, e.crc, true)
    view.setUint32(cursor + 18, e.data.length, true) // Compressed size
    view.setUint32(cursor + 22, e.data.length, true) // Uncompressed size
    view.setUint16(cursor + 26, e.nameBytes.length, true)
    view.setUint16(cursor + 28, 0, true) // Extra field length
    cursor += 30

    out.set(e.nameBytes, cursor)
    cursor += e.nameBytes.length

    out.set(e.data, cursor)
    cursor += e.data.length
  }

  // 2. Central directory headers
  const centralDirOffset = cursor
  for (const e of encodedEntries) {
    view.setUint32(cursor, 0x02014b50, true) // Central directory signature
    view.setUint16(cursor + 4, 20, true) // Version made by
    view.setUint16(cursor + 6, 20, true) // Version needed
    view.setUint16(cursor + 8, 0, true) // Flags
    view.setUint16(cursor + 10, 0, true) // Method: STORE
    view.setUint16(cursor + 12, dosTime, true)
    view.setUint16(cursor + 14, dosDate, true)
    view.setUint32(cursor + 16, e.crc, true)
    view.setUint32(cursor + 20, e.data.length, true)
    view.setUint32(cursor + 24, e.data.length, true)
    view.setUint16(cursor + 28, e.nameBytes.length, true)
    view.setUint16(cursor + 30, 0, true) // Extra length
    view.setUint16(cursor + 32, 0, true) // Comment length
    view.setUint16(cursor + 34, 0, true) // Disk number start
    view.setUint16(cursor + 36, 0, true) // Internal file attributes
    view.setUint32(cursor + 38, 0, true) // External file attributes
    view.setUint32(cursor + 42, e.offset, true) // Relative offset of local header
    cursor += 46

    out.set(e.nameBytes, cursor)
    cursor += e.nameBytes.length
  }

  // 3. End of central directory record (EOCD)
  view.setUint32(cursor, 0x06054b50, true)
  view.setUint16(cursor + 4, 0, true) // Disk number
  view.setUint16(cursor + 6, 0, true) // Disk with central directory
  view.setUint16(cursor + 8, encodedEntries.length, true)
  view.setUint16(cursor + 10, encodedEntries.length, true)
  view.setUint32(cursor + 12, centralTotalSize, true)
  view.setUint32(cursor + 16, centralDirOffset, true)
  view.setUint16(cursor + 20, 0, true) // ZIP file comment length

  return out
}

function escapeXml(value: string): string {
  // Strip illegal XML 1.0 control characters first
  // eslint-disable-next-line no-control-regex
  const cleaned = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
  return cleaned
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function sanitizeSheetName(raw: string): string {
  const cleaned = raw
    .replace(/[\\/*?:[\]']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 31)
    .trim()
  return cleaned || '통계자료'
}

function colIndexToLetters(zeroBasedIndex: number): string {
  let n = zeroBasedIndex + 1
  let result = ''
  while (n > 0) {
    const rem = (n - 1) % 26
    result = String.fromCharCode(65 + rem) + result
    n = Math.floor((n - 1) / 26)
  }
  return result
}

function estimateDisplayWidth(val: XlsxCellValue): number {
  if (val === null || val === undefined) return 0
  const str =
    typeof val === 'number' && Number.isFinite(val)
      ? Number.isInteger(val)
        ? val.toLocaleString('en-US')
        : String(val)
      : String(val)
  let width = 0
  for (const ch of str) {
    const code = ch.codePointAt(0) ?? 0
    // Hangul, CJK, and full-width glyphs take ~2 character cells in Excel
    const isWide =
      (code >= 0x1100 && code <= 0x11ff) ||
      (code >= 0x3000 && code <= 0x9fff) ||
      (code >= 0xac00 && code <= 0xd7af) ||
      (code >= 0xff01 && code <= 0xff60)
    width += isWide ? 2.05 : 1.05
  }
  return width
}

/**
 * Builds an OOXML .xlsx spreadsheet binary from headers and data rows.
 */
export function buildXlsxBytes(params: {
  sheetName: string
  headers: string[]
  rows: XlsxCellValue[][]
  title?: string
}): Uint8Array {
  const now = new Date()
  const isoNow = now.toISOString().replace(/\.\d{3}Z$/, 'Z')
  const safeSheet = sanitizeSheetName(params.sheetName)
  const docTitle = escapeXml(params.title || safeSheet)

  const colCount = Math.max(
    params.headers.length,
    ...params.rows.map((r) => r.length),
    1,
  )
  const totalRows = params.rows.length + 1

  // Shared string table (required for maximum iOS QuickLook / KakaoTalk / Excel compatibility)
  const sharedStrings: string[] = []
  const sharedStringIndex = new Map<string, number>()
  let sharedStringRefCount = 0

  const internString = (raw: string): number => {
    sharedStringRefCount += 1
    const existing = sharedStringIndex.get(raw)
    if (existing !== undefined) return existing
    const idx = sharedStrings.length
    sharedStrings.push(raw)
    sharedStringIndex.set(raw, idx)
    return idx
  }

  // Track visual column widths
  const colWidths = new Array<number>(colCount).fill(8)
  for (let c = 0; c < params.headers.length; c++) {
    colWidths[c] = Math.max(colWidths[c], estimateDisplayWidth(params.headers[c]) + 3.5)
  }
  for (const row of params.rows) {
    for (let c = 0; c < row.length; c++) {
      colWidths[c] = Math.max(colWidths[c], estimateDisplayWidth(row[c]) + 2.5)
    }
  }

  // Build <cols>
  const colsXml = colWidths
    .map((w, idx) => {
      const clamped = Math.min(44, Math.max(8, Math.ceil(w * 10) / 10))
      return `<col min="${idx + 1}" max="${idx + 1}" width="${clamped}" customWidth="1"/>`
    })
    .join('')

  // Build <sheetData>
  const rowXmlChunks: string[] = []

  // Header row (Row 1, style s="1")
  const headerCells: string[] = []
  for (let c = 0; c < colCount; c++) {
    const ref = `${colIndexToLetters(c)}1`
    const label = params.headers[c] ?? ''
    if (label.length > 0) {
      const sstIdx = internString(label)
      headerCells.push(`<c r="${ref}" t="s" s="1"><v>${sstIdx}</v></c>`)
    } else {
      headerCells.push(`<c r="${ref}" s="1"/>`)
    }
  }
  rowXmlChunks.push(`<row r="1" ht="24" customHeight="1">${headerCells.join('')}</row>`)

  // Data rows (Row 2..N)
  for (let rIdx = 0; rIdx < params.rows.length; rIdx++) {
    const excelRowNum = rIdx + 2
    const row = params.rows[rIdx]
    const cellsXml: string[] = []
    for (let c = 0; c < colCount; c++) {
      const ref = `${colIndexToLetters(c)}${excelRowNum}`
      const val = row[c]
      if (val === null || val === undefined || val === '') {
        cellsXml.push(`<c r="${ref}" s="0"/>`)
      } else if (typeof val === 'number' && Number.isFinite(val)) {
        const cleanVal = Object.is(val, -0) ? 0 : val
        const styleIdx = Number.isInteger(cleanVal) ? 2 : 3
        cellsXml.push(`<c r="${ref}" t="n" s="${styleIdx}"><v>${cleanVal}</v></c>`)
      } else {
        const sstIdx = internString(String(val))
        cellsXml.push(`<c r="${ref}" t="s" s="0"><v>${sstIdx}</v></c>`)
      }
    }
    rowXmlChunks.push(`<row r="${excelRowNum}">${cellsXml.join('')}</row>`)
  }

  const lastRef = `${colIndexToLetters(colCount - 1)}${totalRows}`

  const sheetXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    `<dimension ref="A1:${lastRef}"/>` +
    '<sheetViews>' +
    '<sheetView tabSelected="1" workbookViewId="0">' +
    '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' +
    '<selection pane="bottomLeft" activeCell="A2" sqref="A2"/>' +
    '</sheetView>' +
    '</sheetViews>' +
    '<sheetFormatPr defaultRowHeight="20"/>' +
    `<cols>${colsXml}</cols>` +
    `<sheetData>${rowXmlChunks.join('')}</sheetData>` +
    '<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>' +
    '</worksheet>'

  const sstItemsXml = sharedStrings
    .map((str) => {
      const escaped = escapeXml(str)
      const needsPreserve = /^\s|\s$|\n|\r/.test(str)
      return needsPreserve
        ? `<si><t xml:space="preserve">${escaped}</t></si>`
        : `<si><t>${escaped}</t></si>`
    })
    .join('')

  const sharedStringsXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${sharedStringRefCount}" uniqueCount="${sharedStrings.length}">` +
    sstItemsXml +
    '</sst>'

  const stylesXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<fonts count="2">' +
    '<font><sz val="11"/><color rgb="FF0F172A"/><name val="Malgun Gothic"/></font>' +
    '<font><b/><sz val="11"/><color rgb="FF0C4A6E"/><name val="Malgun Gothic"/></font>' +
    '</fonts>' +
    '<fills count="3">' +
    '<fill><patternFill patternType="none"/></fill>' +
    '<fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFE0F2FE"/><bgColor indexed="64"/></patternFill></fill>' +
    '</fills>' +
    '<borders count="2">' +
    '<border><left/><right/><top/><bottom/><diagonal/></border>' +
    '<border>' +
    '<left style="thin"><color rgb="FFE2E8F0"/></left>' +
    '<right style="thin"><color rgb="FFE2E8F0"/></right>' +
    '<top style="thin"><color rgb="FFE2E8F0"/></top>' +
    '<bottom style="thin"><color rgb="FFE2E8F0"/></bottom>' +
    '<diagonal/>' +
    '</border>' +
    '</borders>' +
    '<cellStyleXfs count="1">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>' +
    '</cellStyleXfs>' +
    '<cellXfs count="4">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
    '<xf numFmtId="3" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>' +
    '</cellXfs>' +
    '<cellStyles count="1">' +
    '<cellStyle name="Normal" xfId="0" builtinId="0"/>' +
    '</cellStyles>' +
    '<dxfs count="0"/>' +
    '<tableStyles count="0" defaultTableStyle="TableStyleMedium2" defaultPivotStyle="PivotStyleLight16"/>' +
    '</styleSheet>'

  const workbookXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<sheets>' +
    `<sheet name="${escapeXml(safeSheet)}" sheetId="1" r:id="rId1"/>` +
    '</sheets>' +
    '</workbook>'

  const workbookRelsXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
    '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>' +
    '</Relationships>'

  const rootRelsXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
    '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>' +
    '</Relationships>'

  const contentTypesXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    '<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>' +
    '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
    '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>' +
    '</Types>'

  const corePropsXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" ' +
    'xmlns:dc="http://purl.org/dc/elements/1.1/" ' +
    'xmlns:dcterms="http://purl.org/dc/terms/" ' +
    'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
    `<dc:title>${docTitle}</dc:title>` +
    '<dc:creator>전국통계 펄스 (K-Stat Pulse)</dc:creator>' +
    `<dcterms:created xsi:type="dcterms:W3CDTF">${isoNow}</dcterms:created>` +
    `<dcterms:modified xsi:type="dcterms:W3CDTF">${isoNow}</dcterms:modified>` +
    '</cp:coreProperties>'

  const appPropsXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">' +
    '<Application>K-Stat Pulse</Application>' +
    '<DocSecurity>0</DocSecurity>' +
    '</Properties>'

  const entries: ZipEntry[] = [
    { name: '[Content_Types].xml', data: textEncoder.encode(contentTypesXml) },
    { name: '_rels/.rels', data: textEncoder.encode(rootRelsXml) },
    { name: 'docProps/core.xml', data: textEncoder.encode(corePropsXml) },
    { name: 'docProps/app.xml', data: textEncoder.encode(appPropsXml) },
    { name: 'xl/workbook.xml', data: textEncoder.encode(workbookXml) },
    { name: 'xl/_rels/workbook.xml.rels', data: textEncoder.encode(workbookRelsXml) },
    { name: 'xl/styles.xml', data: textEncoder.encode(stylesXml) },
    { name: 'xl/sharedStrings.xml', data: textEncoder.encode(sharedStringsXml) },
    { name: 'xl/worksheets/sheet1.xml', data: textEncoder.encode(sheetXml) },
  ]

  return buildZip(entries, now)
}

export function buildXlsxBlob(params: {
  sheetName: string
  headers: string[]
  rows: XlsxCellValue[][]
  title?: string
}): Blob {
  const bytes = buildXlsxBytes(params)
  // Pass underlying ArrayBuffer slice cleanly for strict TypeScript BlobPart compatibility
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  return new Blob([copy.buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
}
