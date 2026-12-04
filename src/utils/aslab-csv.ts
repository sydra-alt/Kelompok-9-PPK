import * as DocumentPicker from 'expo-document-picker';
import { Platform } from 'react-native';

import {
  DEFAULT_GRACE_PERIOD_MINUTES,
  DEFAULT_LATE_FINE_AMOUNT,
  parseCoordinateInput,
  type LabInput,
} from '@/services/lab-service';

export const MAX_IMPORT_ROWS = 450;

export const CLASS_TEMPLATE = [
  'Nama,Mata Kuliah,Laboratorium/Tempat,Batas toleransi keterlambatan',
  'PPK A1,Pengembangan Platform Khusus,Lab Komputer,15',
  'PPK A2,Pengembangan Platform Khusus,Lab Komputer,15',
].join('\n');

export const LAB_TEMPLATE = [
  'Nama,Mata Kuliah,Gedung,Latitude,Longitude,Radius (meter),Toleransi (menit),Nominal Denda (Rp)',
  'Lab Komputer 1,Pengembangan Platform Khusus,Gedung FSM Lt. 2,-7.049000,110.438004,100,15,10000',
  'Lab Jaringan,Pengembangan Platform Khusus,Gedung FSM Lt. 3,-7.049120,110.438250,100,15,10000',
].join('\n');

export const CLASS_HEADER_ALIASES: [string, string[]][] = [
  ['Nama', ['nama', 'name']],
  ['Mata Kuliah', ['mata kuliah', 'practicalname']],
  ['Laboratorium/Tempat', ['laboratorium/tempat', 'laboratorium', 'tempat', 'labname']],
  [
    'Batas toleransi keterlambatan',
    ['batas toleransi keterlambatan', 'batas toleransi', 'graceperiodminutes'],
  ],
];

export const LAB_HEADER_ALIASES: [string, string[]][] = [
  ['Nama', ['nama', 'name']],
  ['Mata Kuliah', ['mata kuliah', 'coursename', 'course']],
  ['Gedung', ['gedung', 'building', 'lokasi']],
  ['Latitude', ['latitude', 'lat']],
  ['Longitude', ['longitude', 'lng', 'lon']],
  ['Radius (meter)', ['radius (meter)', 'radius', 'radiusmeters']],
  ['Toleransi (menit)', ['toleransi (menit)', 'toleransi', 'graceperiodminutes']],
  ['Nominal Denda (Rp)', ['nominal denda (rp)', 'denda', 'latefineamount']],
];

export const LAB_REVIEW_FIELDS: {
  label: string;
  placeholder: string;
  keyboardType: 'default' | 'numbers-and-punctuation' | 'number-pad';
}[] = [
  { label: 'Nama Laboratorium', placeholder: 'Lab Komputer 1', keyboardType: 'default' },
  { label: 'Mata Kuliah', placeholder: 'Pengembangan Platform Khusus', keyboardType: 'default' },
  { label: 'Gedung', placeholder: 'Gedung FSM Lt. 2', keyboardType: 'default' },
  { label: 'Latitude', placeholder: '-7.049000', keyboardType: 'numbers-and-punctuation' },
  { label: 'Longitude', placeholder: '110.438004', keyboardType: 'numbers-and-punctuation' },
  { label: 'Radius (meter)', placeholder: '100', keyboardType: 'number-pad' },
  { label: 'Toleransi (menit)', placeholder: '15', keyboardType: 'number-pad' },
  { label: 'Nominal Denda (Rp)', placeholder: '10000', keyboardType: 'number-pad' },
];

export function parseCsv(text: string): string[][] {
  const records: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
    } else if (character === '"' && field.length === 0) {
      quoted = true;
    } else if (character === ',') {
      row.push(field);
      field = '';
    } else if (character === '\n' || character === '\r') {
      if (character === '\r' && text[index + 1] === '\n') index += 1;
      row.push(field);
      if (row.some((cell) => cell.trim())) records.push(row);
      row = [];
      field = '';
    } else {
      field += character;
    }
  }

  if (quoted) throw new Error('CSV memiliki tanda kutip yang belum ditutup.');
  row.push(field);
  if (row.some((cell) => cell.trim())) records.push(row);
  return records;
}

export function getMappedImportRows(
  text: string,
  headerAliases: [string, string[]][],
  templateLabel: string,
): string[][] {
  const records = parseCsv(text);
  if (records.length < 2) throw new Error('CSV tidak memiliki baris data.');

  const headers = records[0].map((header, index) =>
    (index === 0 ? header.replace(/^\uFEFF/, '') : header).trim().toLowerCase(),
  );
  if (headers.length !== headerAliases.length || new Set(headers).size !== headers.length) {
    throw new Error(
      `Template ${templateLabel} harus memiliki tepat ${headerAliases.length} kolom: ${headerAliases
        .map(([label]) => label)
        .join(', ')}.`,
    );
  }
  const columnIndexes = headerAliases.map(([, aliases]) =>
    headers.findIndex((h) => aliases.includes(h)),
  );
  const missingEntry = headerAliases.find((_, index) => columnIndexes[index] < 0);
  if (missingEntry) {
    throw new Error(`Kolom "${missingEntry[0]}" tidak ditemukan pada template ${templateLabel}.`);
  }
  if (records.slice(1).some((record) => record.length > headers.length)) {
    throw new Error(`Setiap baris ${templateLabel} maksimal ${headers.length} kolom.`);
  }
  return records.slice(1).map((record) => columnIndexes.map((index) => record[index]?.trim() ?? ''));
}

export function buildLabInputFromRow(values: string[]): LabInput {
  const [name, courseName, building, latRaw, lngRaw, radiusRaw, graceRaw, fineRaw] = values.map(
    (value) => value.trim(),
  );
  return {
    name,
    courseName: courseName || undefined,
    building: building || undefined,
    latitude: parseCoordinateInput(latRaw),
    longitude: parseCoordinateInput(lngRaw),
    radiusMeters: parseCoordinateInput(radiusRaw),
    gracePeriodMinutes: graceRaw
      ? parseCoordinateInput(graceRaw)
      : DEFAULT_GRACE_PERIOD_MINUTES,
    lateFineAmount: fineRaw ? parseCoordinateInput(fineRaw) : DEFAULT_LATE_FINE_AMOUNT,
  };
}

export async function downloadCsvTemplate(
  filename: string,
  content: string,
  dialogTitle: string,
): Promise<boolean> {
  if (Platform.OS === 'web') {
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  }

  const [{ File, Paths }, Sharing] = await Promise.all([
    import('expo-file-system'),
    import('expo-sharing'),
  ]);
  const file = new File(Paths.cache, filename);
  if (file.exists) file.delete();
  file.create();
  await file.write(content);
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle });
    return true;
  }
  return false;
}

export async function pickAndReadCsvText(): Promise<string | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['text/csv', 'text/comma-separated-values', 'text/plain'],
    copyToCacheDirectory: true,
  });
  if (result.canceled) return null;
  const asset = result.assets[0];
  if (!asset) throw new Error('Berkas CSV tidak dapat dibaca.');
  if (Platform.OS === 'web') {
    if (!asset.file) throw new Error('Browser tidak menyediakan isi file CSV yang dipilih.');
    return asset.file.text();
  }
  const { File } = await import('expo-file-system');
  return new File(asset.uri).textSync();
}
