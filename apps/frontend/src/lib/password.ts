/** Mirrors the server's rules in apps/api/app/security.py so people see problems before submitting. */
const COMMON = new Set(["password", "password1", "123456789", "1234567890", "qwerty123", "reelforge", "letmein123", "iloveyou1"]);

export interface Strength {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  problems: string[];
}

export function passwordStrength(pw: string, email = ""): Strength {
  const problems: string[] = [];
  const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length;
  if (pw.length < 10) problems.push("Use at least 10 characters.");
  if (pw.length > 128) problems.push("Use at most 128 characters.");
  if (classes < 3) problems.push("Mix at least three of: lowercase, uppercase, numbers, symbols.");
  if (COMMON.has(pw.toLowerCase())) problems.push("This password is too common.");
  const local = email.split("@")[0]?.toLowerCase();
  if (local && local.length > 3 && pw.toLowerCase().includes(local)) problems.push("Do not include your email name in the password.");
  let score = 0;
  if (pw.length >= 10) score++;
  if (pw.length >= 14) score++;
  if (classes >= 3) score++;
  if (classes === 4 && pw.length >= 12) score++;
  if (problems.length) score = Math.min(score, 1);
  const labels = ["Too weak", "Weak", "Fair", "Strong", "Very strong"];
  return { score: score as Strength["score"], label: pw ? labels[score] : "", problems };
}
