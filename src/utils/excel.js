import * as XLSX from 'xlsx';

const HEADER_ALIASES = {
  name: ['player name', 'name', 'full name', 'player'],
  village: ['villageplace', 'village place', 'village', 'place', 'location', 'area', 'town'],
  type: ['player type', 'role', 'category', 'type', 'specialization'],
  batting: ['batting type', 'bating type', 'batting style', 'batting', 'bat type', 'bat'],
  bowling: ['bowling type', 'bowling style', 'bowling', 'bowl type', 'bowl'],
  previouslyPlayed: ['last year participation', 'previously played', 'last year played', 'played last year', 'returning player'],
  previousTeam: ['last year played team', 'previous team', 'last year team', 'prev team', 'old team'],
  photo: ['photo', 'photo url', 'photo link', 'image', 'image url', 'image link', 'pic', 'picture']
};

const TEAM_NAME_FIXES = {
  'super challangers': 'Super Challengers',
  'orginal gangsters': 'Original Gangsters',
  'domninators': 'Dominators',
  'dominators': 'Dominators',
  'alpha': 'Alpha',
  'royal rockers': 'Royal Rockers',
  'super challengers': 'Super Challengers',
  'mathi brothers': 'Mathi Brothers',
  'ravanan mobiles': 'Ravanan Mobiles',
  'blue titans': 'Blue Titans',
  'original gangsters': 'Original Gangsters'
};

function cleanText(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .normalize('NFKC')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeHeaderKey(raw) {
  return cleanText(raw)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function matchField(headerText) {
  const key = normalizeHeaderKey(headerText);
  if (!key) return null;
  for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
    if (aliases.includes(key)) return field;
  }
  return null;
}

function normalizeRole(raw) {
  const v = cleanText(raw).toLowerCase();
  if (!v) return 'Batsman';
  if (v.includes('all')) return 'All Rounder';
  if (v.includes('keep') || v === 'wk' || v.includes('wicket')) return 'Keeper';
  if (v.includes('bowl')) return 'Bowler';
  if (v.includes('bat')) return 'Batsman';
  return cleanText(raw);
}

function normalizeHand(raw, allowNone = false) {
  const v = cleanText(raw).toLowerCase();
  if (!v || v === 'none' || v === 'nil' || v === 'no' || v === '-' || v === 'n/a') {
    return allowNone ? 'None' : 'Right';
  }
  if (v.includes('left')) return 'Left';
  if (v.includes('right')) return 'Right';
  return cleanText(raw);
}

function normalizePreviousTeam(raw) {
  const cleaned = cleanText(raw);
  if (!cleaned) return 'None';
  const low = cleaned.toLowerCase();
  if (['none', 'nil', 'no', 'n/a', '-', 'na'].includes(low)) return 'None';
  return TEAM_NAME_FIXES[low] || cleaned;
}

function normalizeYesNo(raw, previousTeam) {
  const v = cleanText(raw).toLowerCase();
  if (v === 'yes' || v === 'y' || v === 'true' || v === '1') return 'Yes';
  if (v === 'no' || v === 'n' || v === 'false' || v === '0') return 'No';
  return previousTeam && previousTeam !== 'None' ? 'Yes' : 'No';
}

function extractCellValue(sheet, rowIdx, colIdx) {
  const addr = XLSX.utils.encode_cell({ r: rowIdx, c: colIdx });
  const cell = sheet[addr];
  if (!cell) return '';
  return cleanText(cell.w !== undefined ? cell.w : cell.v);
}

function extractCellUrl(sheet, rowIdx, colIdx) {
  const addr = XLSX.utils.encode_cell({ r: rowIdx, c: colIdx });
  const cell = sheet[addr];
  if (!cell) return '';
  const target = cleanText(cell.l?.Target);
  if (/^https?:\/\//i.test(target)) return target;
  return cleanText(cell.w !== undefined ? cell.w : cell.v);
}

export function getPlayerDuplicateKey(player) {
  return [
    player?.name,
    player?.village,
    player?.type,
    player?.batting,
    player?.bowling,
    player?.previousTeam
  ]
    .map(v => cleanText(v).toLowerCase())
    .join('::');
}

export function parseWorkbookBuffer(arrayBuffer, fileName = 'players.xlsx') {
  const workbook = XLSX.read(arrayBuffer, { type: 'array', cellStyles: false, cellDates: false });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    throw new Error('This file has no sheets.');
  }

  const sheet = workbook.Sheets[sheetName];
  if (!sheet || !sheet['!ref']) {
    throw new Error('The first sheet is empty.');
  }

  const range = XLSX.utils.decode_range(sheet['!ref']);
  if (range.e.r <= range.s.r) {
    throw new Error('No player rows found below the header row.');
  }

  const columnMap = {};
  const mappedHeaders = {};
  const ignoredHeaders = [];

  for (let c = range.s.c; c <= range.e.c; c += 1) {
    const header = extractCellValue(sheet, range.s.r, c);
    if (!header) continue;
    const field = matchField(header);
    if (field && !(field in columnMap)) {
      columnMap[field] = c;
      mappedHeaders[field] = header;
    } else {
      ignoredHeaders.push(header);
    }
  }

  if (!('name' in columnMap)) {
    throw new Error(
      'Missing "Player Name" column in row 1. Download the sample Excel template to see the expected format.'
    );
  }

  const seen = new Set();
  const players = [];
  let skippedEmpty = 0;
  let skippedDuplicates = 0;

  for (let r = range.s.r + 1; r <= range.e.r; r += 1) {
    const name = extractCellValue(sheet, r, columnMap.name);
    if (!name) {
      skippedEmpty += 1;
      continue;
    }

    const village = 'village' in columnMap ? extractCellValue(sheet, r, columnMap.village) : '';
    const type = 'type' in columnMap ? normalizeRole(extractCellValue(sheet, r, columnMap.type)) : 'Batsman';
    const batting = 'batting' in columnMap ? normalizeHand(extractCellValue(sheet, r, columnMap.batting), false) : 'Right';
    const bowling = 'bowling' in columnMap ? normalizeHand(extractCellValue(sheet, r, columnMap.bowling), true) : 'None';
    const previousTeam = 'previousTeam' in columnMap ? normalizePreviousTeam(extractCellValue(sheet, r, columnMap.previousTeam)) : 'None';
    const previouslyPlayed = 'previouslyPlayed' in columnMap
      ? normalizeYesNo(extractCellValue(sheet, r, columnMap.previouslyPlayed), previousTeam)
      : (previousTeam !== 'None' ? 'Yes' : 'No');
    const photo = 'photo' in columnMap ? extractCellUrl(sheet, r, columnMap.photo) : '';

    const candidate = {
      name,
      village,
      type,
      batting,
      bowling,
      previouslyPlayed,
      previousTeam,
      photo
    };

    const dupKey = getPlayerDuplicateKey(candidate);
    if (seen.has(dupKey)) {
      skippedDuplicates += 1;
      continue;
    }
    seen.add(dupKey);
    players.push(candidate);
  }

  if (!players.length) {
    throw new Error('No valid player records found in this file.');
  }

  return {
    fileName,
    sheetName,
    players,
    mappedHeaders,
    ignoredHeaders,
    skippedEmpty,
    skippedDuplicates
  };
}

export async function parsePlayersExcelFile(file) {
  if (!file) throw new Error('No file selected.');
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (!['xlsx', 'xls', 'csv'].includes(ext)) {
    throw new Error('Unsupported file type. Please upload an .xlsx, .xls, or .csv file.');
  }
  const buffer = await file.arrayBuffer();
  return parseWorkbookBuffer(buffer, file.name);
}

export function buildImportedPlayers(existingPlayers, importedRows, mode = 'replace') {
  if (mode === 'replace') {
    const players = importedRows.map((row, idx) => ({
      id: `p${String(idx + 1).padStart(3, '0')}`,
      ...row,
      status: 'available',
      soldTo: null,
      soldPrice: 0
    }));
    return { players, added: players.length, skippedExisting: 0 };
  }

  const existingKeys = new Set(existingPlayers.map(getPlayerDuplicateKey));
  let maxId = 0;
  for (const p of existingPlayers) {
    const n = Number.parseInt(String(p.id || '').replace(/\D/g, ''), 10);
    if (Number.isFinite(n) && n > maxId) maxId = n;
  }

  const appended = [];
  let skippedExisting = 0;
  for (const row of importedRows) {
    const key = getPlayerDuplicateKey(row);
    if (existingKeys.has(key)) {
      skippedExisting += 1;
      continue;
    }
    existingKeys.add(key);
    maxId += 1;
    appended.push({
      id: `p${String(maxId).padStart(3, '0')}`,
      ...row,
      status: 'available',
      soldTo: null,
      soldPrice: 0
    });
  }

  return {
    players: [...existingPlayers, ...appended],
    added: appended.length,
    skippedExisting
  };
}

export function downloadSampleExcel() {
  const sampleRows = [
    {
      'Player Name': 'Arjun Kumar',
      'Village(place)': 'Panruti',
      'Player Type': 'Batsman',
      'Batting Type': 'Right',
      'Bowling Type': 'None',
      'Last Year Participation': 'Yes',
      'Last Year Played Team': 'Alpha',
      Photo: 'https://drive.google.com/open?id=YOUR_PUBLIC_FILE_ID_1'
    },
    {
      'Player Name': 'Karthik Raja',
      'Village(place)': 'Palur',
      'Player Type': 'All Rounder',
      'Batting Type': 'Left',
      'Bowling Type': 'Right',
      'Last Year Participation': 'Yes',
      'Last Year Played Team': 'Blue Titans',
      Photo: 'https://drive.google.com/open?id=YOUR_PUBLIC_FILE_ID_2'
    },
    {
      'Player Name': 'Suresh M',
      'Village(place)': 'Melpattapakkam',
      'Player Type': 'Bowler',
      'Batting Type': 'Right',
      'Bowling Type': 'Left',
      'Last Year Participation': 'No',
      'Last Year Played Team': 'None',
      Photo: ''
    },
    {
      'Player Name': 'Dinesh K',
      'Village(place)': 'Veeranam',
      'Player Type': 'Keeper',
      'Batting Type': 'Right',
      'Bowling Type': 'None',
      'Last Year Participation': 'No',
      'Last Year Played Team': 'None',
      Photo: ''
    }
  ];

  const guideRows = [
    { Column: 'Player Name', Required: 'Yes', Notes: 'Full player name shown during bidding.' },
    { Column: 'Village(place)', Required: 'Optional', Notes: 'Village or area name.' },
    { Column: 'Player Type', Required: 'Optional', Notes: 'Batsman, Bowler, All Rounder, or Keeper.' },
    { Column: 'Batting Type', Required: 'Optional', Notes: 'Right or Left. ("Bating Type" from Google Forms is also supported.)' },
    { Column: 'Bowling Type', Required: 'Optional', Notes: 'Right, Left, or None.' },
    { Column: 'Last Year Participation', Required: 'Optional', Notes: 'Yes or No.' },
    { Column: 'Last Year Played Team', Required: 'Optional', Notes: 'Previous team name or None.' },
    { Column: 'Photo', Required: 'Optional', Notes: 'Google Drive share link (folder must be "Anyone with the link → Viewer").' },
    { Column: 'Extra Google Form Columns', Required: 'Ignored', Notes: 'Timestamp, Mobile, Aadhar, Email, and Payment columns are safely ignored and not stored.' }
  ];

  const wb = XLSX.utils.book_new();
  const wsPlayers = XLSX.utils.json_to_sheet(sampleRows);
  wsPlayers['!cols'] = [
    { wch: 20 }, { wch: 18 }, { wch: 14 }, { wch: 14 },
    { wch: 14 }, { wch: 22 }, { wch: 22 }, { wch: 48 }
  ];
  XLSX.utils.book_append_sheet(wb, wsPlayers, 'Players');

  const wsGuide = XLSX.utils.json_to_sheet(guideRows);
  wsGuide['!cols'] = [{ wch: 28 }, { wch: 12 }, { wch: 74 }];
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Instructions');

  XLSX.writeFile(wb, 'mpl-sample-players.xlsx');
}
