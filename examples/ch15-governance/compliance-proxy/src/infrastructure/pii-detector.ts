import { PiiMatch, PiiPattern } from "../domain/types";

export class PiiDetector {
  private readonly patterns: Array<{ name: string; regex: RegExp }>;

  constructor(patterns: PiiPattern[]) {
    this.patterns = patterns.map((p) => ({
      name: p.name,
      regex: new RegExp(p.regex, "gi"),
    }));
  }

  detect(text: string): PiiMatch[] {
    const matches: PiiMatch[] = [];
    for (const pattern of this.patterns) {
      pattern.regex.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = pattern.regex.exec(text)) !== null) {
        matches.push({ type: pattern.name, value: match[0] });
      }
    }
    return matches;
  }
}
