// Scans an uploaded college ID card image using Claude Vision when configured.
// Always leaves final admin role approval to the platform owner so a forged image
// cannot grant administrator privileges by itself.
const Anthropic = (() => {
  const mod = require('@anthropic-ai/sdk');
  return mod.default || mod;
})();
const { extractJson, MODEL, MOCK } = require('./ai');

const ADMIN_ROLE_PATTERN = /\b(admin|administrator|principal|vice[\s-]?principal|dean|registrar|director|hod|head\s+of\s+department|controller|management|trustee|chancellor|proctor|coordinator|warden)\b/i;

function normalizeText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function compareName(extractedName, applicantName) {
  const extracted = normalizeText(extractedName);
  const applicant = normalizeText(applicantName);
  if (!extracted) return 'unknown';
  if (!applicant) return 'unknown';
  if (extracted === applicant || extracted.includes(applicant) || applicant.includes(extracted)) {
    return 'match';
  }
  const applicantTokens = applicant.split(' ').filter((t) => t.length >= 2);
  const extractedTokens = new Set(extracted.split(' ').filter((t) => t.length >= 2));
  if (!applicantTokens.length) return 'unknown';
  const overlap = applicantTokens.filter((t) => extractedTokens.has(t)).length;
  if (overlap === applicantTokens.length) return 'match';
  if (overlap > 0) return 'partial';
  return 'mismatch';
}

function compareCollege(extractedCollege, collegeName) {
  if (!collegeName) return 'unassigned';
  const extracted = normalizeText(extractedCollege);
  const target = normalizeText(collegeName);
  if (!extracted) return 'unknown';
  if (extracted === target || extracted.includes(target) || target.includes(extracted)) {
    return 'match';
  }
  const targetTokens = target.split(' ').filter((t) => t.length >= 3 && !['college', 'university', 'institute', 'school', 'of', 'the', 'and'].includes(t));
  if (!targetTokens.length) return 'unknown';
  const overlap = targetTokens.filter((t) => extracted.includes(t)).length;
  if (overlap >= Math.ceil(targetTokens.length / 2)) return 'partial';
  return 'mismatch';
}

function compareEmail(extractedEmail, applicantEmail) {
  const extracted = String(extractedEmail || '').trim().toLowerCase();
  const applicant = String(applicantEmail || '').trim().toLowerCase();
  if (!extracted) return 'not_listed';
  return extracted === applicant ? 'match' : 'mismatch';
}

function parseDataUrl(dataUrl) {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(String(dataUrl || ''));
  if (!match) return null;
  const buffer = Buffer.from(match[2], 'base64');
  return { mediaType: match[1], base64: match[2], bytes: buffer.length };
}

async function scanIdCard({ dataUrl, applicantName, applicantEmail, collegeName = null }) {
  const parsed = parseDataUrl(dataUrl);
  const scannedAt = new Date().toISOString();
  const imageInfo = parsed
    ? { mime: parsed.mediaType, bytes: parsed.bytes }
    : { mime: 'unknown', bytes: 0 };

  if (!parsed) {
    return {
      status: 'mismatch',
      mode: 'validation_only',
      scanned_at: scannedAt,
      image_info: imageInfo,
      extracted: null,
      checks: {
        is_id_card: false,
        admin_role_detected: false,
        name_match: 'unknown',
        college_match: collegeName ? 'unknown' : 'unassigned',
        email_match: 'not_listed',
      },
      warnings: ['Uploaded file could not be parsed as a JPEG, PNG, or WebP image.'],
      summary: 'Invalid image format.',
      requires_owner_approval: true,
    };
  }

  if (MOCK || !process.env.ANTHROPIC_API_KEY) {
    const warnings = [
      MOCK
        ? 'Live AI Vision scanning is paused because AI_MOCK=1 is enabled in server/.env.'
        : 'Live AI Vision scanning is unavailable because ANTHROPIC_API_KEY is not set in server/.env.',
    ];
    if (!collegeName) {
      warnings.push('No college domain is linked yet. Platform owner should assign a college when approving.');
    }
    return {
      status: 'needs_manual_review',
      mode: 'unconfigured',
      scanned_at: scannedAt,
      image_info: imageInfo,
      extracted: null,
      checks: {
        is_id_card: null,
        admin_role_detected: null,
        name_match: 'pending_ocr',
        college_match: collegeName ? 'pending_ocr' : 'unassigned',
        email_match: 'pending_ocr',
      },
      warnings,
      summary: 'ID image verified for file integrity and encrypted securely. Set ANTHROPIC_API_KEY and AI_MOCK=0 in server/.env to enable full automatic ID card OCR scanning.',
      requires_owner_approval: true,
    };
  }

  try {
    const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
    const response = await client.messages.create({
      model: MODEL,
      max_tokens: 1200,
      system:
        'You inspect uploaded college/institution ID cards for administrator application review. ' +
        'Read ALL visible text carefully across the entire card. Do not invent or guess obscured fields. ' +
        'Reply ONLY with a valid JSON object matching this exact schema:\n' +
        '{\n' +
        '  "is_id_card": boolean,\n' +
        '  "full_name": string | null,\n' +
        '  "institution_name": string | null,\n' +
        '  "role_title": string | null,\n' +
        '  "id_number": string | null,\n' +
        '  "department": string | null,\n' +
        '  "email_on_card": string | null,\n' +
        '  "valid_until": string | null,\n' +
        '  "admin_role_detected": boolean,\n' +
        '  "raw_text": string,\n' +
        '  "confidence": number,\n' +
        '  "warnings": string[]\n' +
        '}\n' +
        'confidence must be an integer from 0 to 100 reflecting readability and certainty that this is a genuine, unedited photo of a physical or official digital ID card. ' +
        'Set admin_role_detected true only if the card shows an administrative/leadership title (e.g., Admin, Administrator, Principal, Vice Principal, Dean, Registrar, Director, HOD, Controller, Trustee, Management).',
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image',
              source: {
                type: 'base64',
                media_type: parsed.mediaType,
                data: parsed.base64,
              },
            },
            {
              type: 'text',
              text:
                'Scan the entire uploaded image and extract all ID card fields and readable text. ' +
                'Flag blurry areas, cropping, screenshots, stock photos, or signs of tampering in warnings.',
            },
          ],
        },
      ],
    });

    const text = response.content
      .filter((block) => block.type === 'text')
      .map((block) => block.text)
      .join('\n')
      .trim();
    const raw = extractJson(text);

    const extracted = {
      is_id_card: Boolean(raw.is_id_card),
      full_name: raw.full_name ? String(raw.full_name).trim().slice(0, 150) : null,
      institution_name: raw.institution_name ? String(raw.institution_name).trim().slice(0, 200) : null,
      role_title: raw.role_title ? String(raw.role_title).trim().slice(0, 120) : null,
      id_number: raw.id_number ? String(raw.id_number).trim().slice(0, 80) : null,
      department: raw.department ? String(raw.department).trim().slice(0, 120) : null,
      email_on_card: raw.email_on_card ? String(raw.email_on_card).trim().slice(0, 254) : null,
      valid_until: raw.valid_until ? String(raw.valid_until).trim().slice(0, 60) : null,
      raw_text: raw.raw_text ? String(raw.raw_text).trim().slice(0, 4000) : '',
      confidence: Math.max(0, Math.min(100, Math.round(Number(raw.confidence) || 0))),
    };

    const roleText = `${extracted.role_title || ''} ${extracted.raw_text}`;
    const adminRoleDetected = Boolean(raw.admin_role_detected) || ADMIN_ROLE_PATTERN.test(roleText);
    const nameMatch = compareName(extracted.full_name, applicantName);
    const collegeMatch = compareCollege(extracted.institution_name, collegeName);
    const emailMatch = compareEmail(extracted.email_on_card, applicantEmail);

    const warnings = Array.isArray(raw.warnings)
      ? raw.warnings.map((w) => String(w).trim().slice(0, 200)).filter(Boolean).slice(0, 10)
      : [];

    if (!extracted.is_id_card) warnings.push('The uploaded image does not appear to be an ID card.');
    if (!adminRoleDetected) warnings.push('No administrator/leadership designation was clearly detected on the card.');
    if (nameMatch === 'mismatch') warnings.push(`Name on card ("${extracted.full_name}") does not match account name ("${applicantName}").`);
    if (nameMatch === 'unknown') warnings.push('Could not read the cardholder name clearly.');
    if (emailMatch === 'mismatch') warnings.push(`Email on card ("${extracted.email_on_card}") does not match account email.`);
    if (collegeMatch === 'mismatch') warnings.push(`Institution on card ("${extracted.institution_name}") does not match "${collegeName}".`);
    if (!collegeName) warnings.push('No college domain is linked yet. Platform owner should assign a college when approving.');

    let status = 'needs_manual_review';
    if (!extracted.is_id_card || nameMatch === 'mismatch' || emailMatch === 'mismatch') {
      status = 'mismatch';
    } else if (
      extracted.is_id_card &&
      adminRoleDetected &&
      (nameMatch === 'match' || nameMatch === 'partial') &&
      extracted.confidence >= 70 &&
      collegeMatch !== 'mismatch'
    ) {
      status = 'passed_precheck';
    }

    const summary =
      status === 'passed_precheck'
        ? `ID card scan passed automated pre-check (${extracted.confidence}% confidence). Waiting for platform owner confirmation.`
        : status === 'mismatch'
          ? 'ID card scan detected mismatches or an invalid card image. Manual review is required.'
          : `ID card scan extracted details (${extracted.confidence}% confidence), but manual review is needed.`;

    return {
      status,
      mode: 'claude_vision',
      model: MODEL,
      scanned_at: scannedAt,
      image_info: imageInfo,
      extracted,
      checks: {
        is_id_card: extracted.is_id_card,
        admin_role_detected: adminRoleDetected,
        name_match: nameMatch,
        college_match: collegeMatch,
        email_match: emailMatch,
      },
      warnings,
      summary,
      requires_owner_approval: true,
    };
  } catch (err) {
    console.error('[ID scan error]', err.status || '', err.message);
    return {
      status: 'needs_manual_review',
      mode: 'error',
      scanned_at: scannedAt,
      image_info: imageInfo,
      extracted: null,
      checks: {
        is_id_card: null,
        admin_role_detected: null,
        name_match: 'error',
        college_match: collegeName ? 'error' : 'unassigned',
        email_match: 'error',
      },
      warnings: ['Automatic AI Vision scan could not finish. The encrypted ID image is saved for manual owner review.'],
      summary: 'Automatic ID scan unavailable right now; saved for manual review.',
      requires_owner_approval: true,
    };
  }
}

module.exports = { scanIdCard, compareName, compareCollege };
