/** Judges an example's "Check Store APIs" result from the text it shows (or logs). */
export function judgeApiCheck(text) {
  const summary = text.match(/API check: (\d+) passed, (\d+) failed/);
  if (!summary)
    return { result: "FAIL", detail: "the example showed no API check result" };
  const [line, passed, failed] = summary;
  if (Number(passed) > 0 && Number(failed) === 0)
    return { result: "PASS", detail: line };
  const reasons = [...new Set(text.match(/❌ \w+[^\n]*: [^\n]+/g) ?? [])];
  return { result: "FAIL", detail: [line, ...reasons].join("; ") };
}
