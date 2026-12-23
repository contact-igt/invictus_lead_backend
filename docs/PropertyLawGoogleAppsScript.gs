const PROPERTY_LAW_SHEET_TAB = "Property Law Course Responses";

const PROPERTY_LAW_HEADERS = [
  "Registration ID",
  "Name",
  "Email",
  "Mobile Number",
  "Followup Notes",
  "Years of Practice",
  "Professional Status",
  "Advisor Call Requested",
  "Preferred Call Time",
  "Program Date",
  "Registered At",
  "Assessment Score",
  "Assessment Total",
  ...Array.from({ length: 8 }, (_, index) => {
    const number = index + 1;
    return [`Q${number} Question`, `Q${number} Answer`];
  }).flat(),
  "Page Name",
  "IP Address",
  "UTM Source",
  "UTM Medium",
  "UTM Campaign",
  "UTM Term",
  "UTM Content",
];

function doGet() {
  return jsonResponse({ success: true, message: "Property Law Sheet endpoint is ready." });
}

function doPost(event) {
  const lock = LockService.getScriptLock();

  try {
    lock.waitLock(30000);
    const payload = readPayload(event);
    const registrationId = text(payload.registration_id).trim();
    if (!registrationId) throw new Error("registration_id is required.");

    const answers = readAssessmentAnswers(payload.assessment_answers);
    if (answers.length > 0 && answers.length !== 8) {
      throw new Error("assessment_answers must contain exactly 8 answers when provided.");
    }

    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    if (!spreadsheet) throw new Error("Bind this script to the destination spreadsheet.");
    const sheet = spreadsheet.getSheetByName(PROPERTY_LAW_SHEET_TAB)
      || spreadsheet.insertSheet(PROPERTY_LAW_SHEET_TAB);
    const headers = ensureHeaders(sheet);
    const idColumn = headers.findIndex((header) => normalizeHeader(header) === "registrationid") + 1;
    if (idColumn < 1) throw new Error("Registration ID column could not be found.");

    const existingRow = findRegistrationRow(sheet, idColumn, registrationId);
    let followupNotes = text(payload.followup_notes);
    if (existingRow && !followupNotes) {
      const notesColumn = headers.findIndex((header) => normalizeHeader(header) === "followupnotes") + 1;
      if (notesColumn > 0) followupNotes = text(sheet.getRange(existingRow, notesColumn).getValue());
    }

    const values = {
      "Registration ID": safeCell(registrationId),
      Name: safeCell(payload.name),
      Email: safeCell(payload.email),
      "Mobile Number": safeCell(payload.mobile),
      "Followup Notes": safeCell(followupNotes),
      "Years of Practice": safeCell(payload.yearsOfPractice || payload.years_of_practice),
      "Professional Status": safeCell(payload.professional_status),
      "Advisor Call Requested": safeCell(payload.advisor_call_requested),
      "Preferred Call Time": safeCell(payload.preferred_call_time),
      "Program Date": safeCell(payload.programm_date),
      "Registered At": safeCell(payload.registered_date),
      "Assessment Score": numberOrBlank(payload.assessment_score),
      "Assessment Total": numberOrBlank(payload.assessment_total),
      "Page Name": safeCell(payload.page_name),
      "IP Address": safeCell(payload.ip_address),
      "UTM Source": safeCell(payload.utm_source),
      "UTM Medium": safeCell(payload.utm_medium),
      "UTM Campaign": safeCell(payload.utm_campaign),
      "UTM Term": safeCell(payload.utm_term),
      "UTM Content": safeCell(payload.utm_content),
    };

    for (let index = 0; index < 8; index += 1) {
      const number = index + 1;
      const answer = answers[index] || {};
      values[`Q${number} Question`] = safeCell(answer.question_text);
      values[`Q${number} Answer`] = safeCell(answer.selected_answer);
    }

    const row = headers.map((header) => {
      const key = Object.keys(values).find(
        (candidate) => normalizeHeader(candidate) === normalizeHeader(header),
      );
      return key ? values[key] : "";
    });

    const targetRow = existingRow || sheet.getLastRow() + 1;
    sheet.getRange(targetRow, 1, 1, headers.length).setValues([row]);
    return jsonResponse({
      success: true,
      created: !existingRow,
      updated: Boolean(existingRow),
      registration_id: registrationId,
      row: targetRow,
    });
  } catch (error) {
    return jsonResponse({ success: false, error: String((error && error.message) || error) });
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}

function ensureHeaders(sheet) {
  if (sheet.getLastRow() === 0 || sheet.getLastColumn() === 0) {
    ensureColumnCapacity(sheet, PROPERTY_LAW_HEADERS.length);
    sheet.getRange(1, 1, 1, PROPERTY_LAW_HEADERS.length).setValues([PROPERTY_LAW_HEADERS]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, PROPERTY_LAW_HEADERS.length).setFontWeight("bold");
    return [...PROPERTY_LAW_HEADERS];
  }

  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0];
  const present = new Set(headers.map(normalizeHeader));
  const missing = PROPERTY_LAW_HEADERS.filter((header) => !present.has(normalizeHeader(header)));
  if (missing.length) {
    const startColumn = headers.length + 1;
    ensureColumnCapacity(sheet, headers.length + missing.length);
    sheet.getRange(1, startColumn, 1, missing.length).setValues([missing]).setFontWeight("bold");
    headers.push(...missing);
  }
  return headers;
}

function findRegistrationRow(sheet, idColumn, registrationId) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return 0;
  const values = sheet.getRange(2, idColumn, lastRow - 1, 1).getDisplayValues();
  const target = text(registrationId).trim();
  for (let index = 0; index < values.length; index += 1) {
    if (text(values[index][0]).trim() === target) return index + 2;
  }
  return 0;
}

function ensureColumnCapacity(sheet, requiredColumns) {
  const missing = requiredColumns - sheet.getMaxColumns();
  if (missing > 0) sheet.insertColumnsAfter(sheet.getMaxColumns(), missing);
}

function readPayload(event) {
  const raw = event && event.postData && event.postData.contents;
  if (raw) {
    try {
      return Object.assign({}, (event && event.parameter) || {}, JSON.parse(raw));
    } catch (_) {
      // Backend sends URL-encoded fields, which Apps Script exposes in parameter.
    }
  }
  return (event && event.parameter) || {};
}

function readAssessmentAnswers(value) {
  if (Array.isArray(value)) return value;
  if (typeof value !== "string" || !value.trim()) return [];
  try {
    const parsed = JSON.parse(value);
    if (!Array.isArray(parsed)) throw new Error();
    return parsed;
  } catch (_) {
    throw new Error("assessment_answers must be valid JSON.");
  }
}

function normalizeHeader(value) { return text(value).toLowerCase().replace(/[^a-z0-9]/g, ""); }
function numberOrBlank(value) {
  if (value === "" || value === null || value === undefined) return "";
  const number = Number(value);
  return Number.isFinite(number) ? number : "";
}
function text(value) { return value === null || value === undefined ? "" : String(value); }
function safeCell(value) {
  const output = text(value);
  return /^[=+@-]/.test(output) ? `'${output}` : output;
}
function jsonResponse(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}
