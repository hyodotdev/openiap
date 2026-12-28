/** Judges an example's "Check Store APIs" result, which must report `expected` checks, from the text it shows (or logs). */
export function judgeApiCheck(text, expected) {
  const summary = text.match(/API check: (\d+) passed, (\d+) failed/);
  if (!summary)
    return { result: "FAIL", detail: "the example showed no API check result" };
  const [line, passed, failed] = summary;
  const ran = Number(passed) + Number(failed);
  if (ran !== expected)
    return { result: "FAIL", detail: `${line}; ${expected} checks expected` };
  if (Number(failed) === 0) return { result: "PASS", detail: line };
  const reasons = [...new Set(text.match(/❌ \w+[^\n]*: [^\n]+/g) ?? [])];
  return { result: "FAIL", detail: [line, ...reasons].join("; ") };
}
