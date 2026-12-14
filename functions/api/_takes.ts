// Shared by the takes API and the MCP server. Files starting with "_" are never routed.

export interface TakeDetail {
  flubs?: { ms: number; near?: string }[];
  words?: [number, string][]; // [ms from start, word] as the prompter followed the script
  // An audio-only voiceover recorded over this video. `section` is set when it covers one timed section of the script.
  narration?: { video: string; enhanced?: string; video_url?: string; start_ms: number; section?: number; sections?: number; section_cue_ms?: number };
  // A camera take recorded with this video. With a layout, the take is the video itself with the speaker's face on it
  // ("corner": a bubble; "stacked": 9:16, video on top, face below) and their voice. Without one (older takes) the video isn't in it.
  guide?: { video: string; video_url?: string; start_ms: number; layout?: "corner" | "stacked"; section?: number; sections?: number; section_cue_ms?: number };
}

const MAX_DETAIL = 400_000;

export function cleanTake(o: any) {
  const str = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
  const num = (v: unknown) => Math.max(0, Math.round(Number(v) || 0));
  const flubs = (Array.isArray(o?.flubs) ? o.flubs : []).slice(0, 200).map((f: any) => ({ ms: num(f?.ms), near: str(f?.near, 120) || undefined }));
  const words = (Array.isArray(o?.words) ? o.words : []).slice(0, 20000)
    .filter((w: any) => Array.isArray(w)).map((w: any) => [num(w[0]), str(w[1], 40)] as [number, string]);
  const narration = o?.narration && typeof o.narration === "object" ? { video: str(o.narration.video, 255), start_ms: num(o.narration.start_ms),
        ...(str(o.narration.enhanced, 255) ? { enhanced: str(o.narration.enhanced, 255) } : {}),
        ...(/^https?:\/\//i.test(str(o.narration.video_url, 2000)) ? { video_url: str(o.narration.video_url, 2000) } : {}),
        ...(num(o.narration.section) ? { section: num(o.narration.section), sections: num(o.narration.sections), section_cue_ms: num(o.narration.section_cue_ms) } : {}) } : undefined;
  const g = o?.guide && typeof o.guide === "object" && !narration ? o.guide : null;
  const guide = g ? { video: str(g.video, 255), start_ms: num(g.start_ms),
        ...(["corner", "stacked"].includes(g.layout) ? { layout: g.layout } : {}),
        ...(/^https?:\/\//i.test(str(g.video_url, 2000)) ? { video_url: str(g.video_url, 2000) } : {}),
        ...(num(g.section) ? { section: num(g.section), sections: num(g.sections), section_cue_ms: num(g.section_cue_ms) } : {}) } : undefined;
  let detail = JSON.stringify({ flubs, words, narration, guide });
  if (detail.length > MAX_DETAIL) detail = JSON.stringify({ flubs, words: [], narration, guide });
  return {
    script_id: str(o?.script_id, 40) || null,
    title: str(o?.title, 120) || "Take",
    n: num(o?.n) || 1,
    filename: str(o?.filename, 255),
    folder: str(o?.folder, 255) || null,
    duration_ms: num(o?.duration_ms),
    size: num(o?.size) || null,
    kept: o?.kept ? 1 : 0,
    detail,
  };
}

export const clock = (ms: number) => {
  const s = ms / 1000;
  return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
};

// Plain-text description of one take, written for an editing agent.
export function describeTake(t: any, full: boolean) {
  const d: TakeDetail = (() => { try { return JSON.parse(t.detail || "{}"); } catch { return {}; } })();
  const flubs = d.flubs || [];
  const where = t.folder
    ? `in the folder the user picked for takes (named "${t.folder}")`
    : "in the user's Downloads folder";
  const lines = [
    `${t.id} · ${t.title} · take ${t.n}${Number(t.kept) ? " · ★ keeper" : ""} · ${clock(Number(t.duration_ms))} · ${new Date(Number(t.created_at)).toISOString().slice(0, 16).replace("T", " ")} UTC`,
    `File: "${t.filename}" ${where}${t.size ? `, ${(Number(t.size) / 1e6).toFixed(1)} MB` : ""}.`,
    d.narration ? `Narration: an audio-only voiceover recorded while the video "${d.narration.video}" played muted. It starts at ${clock(d.narration.start_ms)} into that video, so place the audio there. ${d.narration.video_url ? `The video was played from this link: ${d.narration.video_url}` : "The video is the user's own file, probably in the same folder or where they keep their recordings."} Flub and word times below are from the start of the audio. A notes file with the same name ending .json sits beside the audio when it was saved to a folder.` : "",
    d.narration?.enhanced ? `Enhanced audio: "${d.narration.enhanced}" sits beside it, with noise removed, the voice evened out and loudness set to -16 LUFS. Use the enhanced file unless the user asks for the original; both start at the same moment.` : "",
    d.narration?.section ? `Section: this take starts at section ${d.narration.section} of ${d.narration.sections} in the script, whose cue is ${clock(d.narration.section_cue_ms || 0)} in the video.` : "",
    d.guide?.layout ? `Voice and face over a video: this take is already finished. It is the video "${d.guide.video}" ${d.guide.layout === "stacked" ? "on top of a 9:16 frame with the speaker's camera below it" : "with the speaker's face in a round bubble in the corner"}, and the speaker's voice. It starts ${clock(d.guide.start_ms)} into that video.` : "",
    d.guide && !d.guide.layout ? `Guide video: a camera take filmed while the video "${d.guide.video}" played muted as a guide (the guide is not in the take). The take starts at ${clock(d.guide.start_ms)} into that video${d.guide.section ? `, at section ${d.guide.section} of ${d.guide.sections} (cue ${clock(d.guide.section_cue_ms || 0)})` : ""}.${d.guide.video_url ? ` The video was played from this link: ${d.guide.video_url}` : ""}` : "",
    t.script_id ? `Script id: ${t.script_id}` : "",
    t.short_state === "requested" ? "The user pressed Make short on this take: they want it made into a finished short. When you start, set it to working with update_short; when it's finished, set it to done with a note saying where the file is." : "",
    t.short_state === "working" ? "A short is being made from this take." : "",
    t.short_state === "done" ? `A short was made from this take.${t.short_note ? " " + t.short_note : ""}` : "",
    t.short_state === "failed" ? `Making a short from this take failed.${t.short_note ? " " + t.short_note : ""}` : "",
    flubs.length ? `Flubs marked: ${flubs.length}` : "No flubs marked.",
  ].filter(Boolean);
  if (!full) return lines.join("\n");
  if (flubs.length) {
    lines.push("", "Flubs (the speaker pressed a key just after tripping up, so the mistake is in the few seconds before each time):");
    for (const f of flubs) lines.push(`- ${clock(f.ms)}${f.near ? ` near "${f.near}"` : ""}`);
  }
  if (d.words?.length) {
    lines.push("", "Rough word timings (when the prompter saw each script word reach the reading line; voice recognition lags by about half a second). Use them to find sections, not for frame-accurate cuts:");
    let line = "";
    for (const [ms, w] of d.words) {
      const cell = `[${clock(ms)}] ${w} `;
      if (line.length + cell.length > 110) { lines.push(line.trimEnd()); line = ""; }
      line += cell;
    }
    if (line) lines.push(line.trimEnd());
  }
  return lines.join("\n");
}
