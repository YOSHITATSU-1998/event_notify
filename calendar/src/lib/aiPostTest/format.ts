const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

function toJstParts(date: Date) {
  const jst = new Date(date.getTime() + JST_OFFSET_MS);
  return {
    year: jst.getUTCFullYear(),
    month: String(jst.getUTCMonth() + 1).padStart(2, '0'),
    day: String(jst.getUTCDate()).padStart(2, '0'),
    hours: String(jst.getUTCHours()).padStart(2, '0'),
    minutes: String(jst.getUTCMinutes()).padStart(2, '0'),
    seconds: String(jst.getUTCSeconds()).padStart(2, '0'),
  };
}

/**
 * 日時を JST (+09:00) の秒精度 ISO 8601 文字列へ変換する。
 */
export function formatJstIso(input: Date | string): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) {
    throw new Error('Invalid date value');
  }

  const p = toJstParts(date);
  return `${p.year}-${p.month}-${p.day}T${p.hours}:${p.minutes}:${p.seconds}+09:00`;
}

/**
 * 日時をスマホ画面表示用の JST（秒まで）文字列へ変換する。
 */
export function formatJstDisplay(input: Date | string): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) {
    return '-';
  }

  const p = toJstParts(date);
  return `${p.year}/${p.month}/${p.day} ${p.hours}:${p.minutes}:${p.seconds} JST`;
}
