import { Op, literal } from "sequelize";

const SOURCE_GROUPS = {
  instagram: { label: "Instagram", regex: "(instagram|instagr[.]am|(^|[^a-z])ig([^a-z]|$))", sources: ["instagram", "instagram.com", "instagr.am", "ig"] },
  facebook: { label: "Facebook", regex: "(facebook|fb[.]com|fb[.]me|(^|[^a-z])(fb|fbook|meta|messenger)([^a-z]|$))", sources: ["facebook", "facebook.com", "fb", "fb.com", "fb.me", "fbook", "meta", "messenger", "meta_ads"] },
  youtube: { label: "YouTube", regex: "(youtube|youtu[.]be|(^|[^a-z])yt([^a-z]|$))", sources: ["youtube", "youtube.com", "youtu.be", "yt"] },
  google: { label: "Google", regex: "google", sources: ["google", "google.com", "google_ads"] },
  tiktok: { label: "TikTok", regex: "(^|[^a-z])(tiktok|tt|tik-tok|bytedance)([^a-z]|$)", sources: ["tiktok", "tt", "tik-tok", "bytedance"] },
  snapchat: { label: "Snapchat", regex: "(^|[^a-z])(snap|snapchat)([^a-z]|$)", sources: ["snap", "snapchat"] },
  x: { label: "X", regex: "((^|[^a-z])(x|twitter)([^a-z]|$)|t[.]co)", sources: ["x", "x.com", "twitter", "twitter.com", "t.co"] },
  linkedin: { label: "LinkedIn", regex: "(linkedin|lnkd[.]in)", sources: ["linkedin", "linkedin.com", "lnkd.in"] },
  pinterest: { label: "Pinterest", regex: "(pinterest|pin[.]it)", sources: ["pinterest", "pinterest.com", "pin.it"] },
  reddit: { label: "Reddit", regex: "(reddit|redd[.]it)", sources: ["reddit", "reddit.com", "redd.it"] },
  whatsapp: { label: "WhatsApp", regex: "(whatsapp|wa[.]me)", sources: ["whatsapp", "whatsapp.com", "wa.me"] },
  bing: { label: "Bing", regex: "bing|microsoft", sources: ["bing", "microsoft"] },
  yandex: { label: "Yandex", regex: "yandex", sources: ["yandex"] },
  direct: { label: "Direct", regex: "^(direct|[(]direct[)])$", sources: ["direct", "(direct)"] },
};

export const normalizeAttributionSource = (value) => {
  const normalized = String(value || "").trim().toLowerCase();
  if (!normalized || normalized === "null") return null;
  for (const [key, group] of Object.entries(SOURCE_GROUPS)) {
    if (group.sources.includes(normalized) || new RegExp(group.regex, "i").test(normalized)) return key;
  }
  return normalized;
};

export const attributionSourceLabel = (key) => SOURCE_GROUPS[key]?.label || key;

export const getLandingPageSourceKey = (sourceProvider, metadata = {}) => {
  const candidates = [sourceProvider, metadata.source_page, metadata.source_key]
    .map((value) => String(value || "").trim())
    .filter(Boolean);
  return candidates.find((value) => value.startsWith("birthwave_")) || candidates[0] || "";
};

export const isBirthwaveLandingPageSource = (sourceKey) =>
  String(sourceKey || "").startsWith("birthwave_") && sourceKey !== "birthwave_website";

export const attributionSourceWhere = (key) => {
  const group = SOURCE_GROUPS[key];
  if (!group) return null;
  const utmExpression = literal(`LOWER(JSON_UNQUOTE(JSON_EXTRACT(integration_metadata, '$.utm_source'))) REGEXP '${group.regex}'`);
  return { [Op.or]: [{ source: { [Op.in]: group.sources } }, { [Op.and]: [utmExpression] }] };
};

export const utmSourceGroupWhere = (key) => {
  const group = SOURCE_GROUPS[key];
  if (!group) return null;
  return literal(`LOWER(JSON_UNQUOTE(JSON_EXTRACT(integration_metadata, '$.utm_source'))) REGEXP '${group.regex}'`);
};

export const websiteSourceOnlyWhere = () => literal("((COALESCE(source_provider, '') NOT REGEXP '^birthwave_' OR source_provider = 'birthwave_website') AND (COALESCE(JSON_UNQUOTE(JSON_EXTRACT(integration_metadata, '$.source_page')), '') NOT REGEXP '^birthwave_' OR JSON_UNQUOTE(JSON_EXTRACT(integration_metadata, '$.source_page')) = 'birthwave_website') AND (COALESCE(JSON_UNQUOTE(JSON_EXTRACT(integration_metadata, '$.source_key')), '') NOT REGEXP '^birthwave_' OR JSON_UNQUOTE(JSON_EXTRACT(integration_metadata, '$.source_key')) = 'birthwave_website'))");

export const landingPageSourceWhere = (sourceProvider = null) => sourceProvider
  ? (() => {
      const escaped = `'${String(sourceProvider).replaceAll("'", "''")}'`;
      return { [Op.or]: [{ source_provider: sourceProvider }, { [Op.and]: [literal(`JSON_UNQUOTE(JSON_EXTRACT(integration_metadata, '$.source_page')) = ${escaped}`)] }, { [Op.and]: [literal(`JSON_UNQUOTE(JSON_EXTRACT(integration_metadata, '$.source_key')) = ${escaped}`)] }] };
    })()
  : { [Op.or]: [{ source_provider: { [Op.like]: "birthwave\\_%" } }, { [Op.and]: [literal("JSON_UNQUOTE(JSON_EXTRACT(integration_metadata, '$.source_page')) REGEXP '^birthwave_'")] }, { [Op.and]: [literal("JSON_UNQUOTE(JSON_EXTRACT(integration_metadata, '$.source_key')) REGEXP '^birthwave_'")] }] };

export const attributionSourceGroupKeys = Object.keys(SOURCE_GROUPS);
