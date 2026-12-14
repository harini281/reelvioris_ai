import { describe, expect, it } from "vitest";
import { addScene, applyClaudeScript, createProject, createWithClaude, duplicateProject, isPlaceholder, moveScene, pushVersion, removeScene, renderProblems, restoreVersion, retime, setSceneLength, toSrt, total } from "@/lib/project";
import { templateRewrite } from "@/lib/templates";

const base = () => createProject({ prompt: "Three strange facts about octopus hearts", dur: 30, lang: "en", style: "facts", visual: "cinematic", subStyle: "pop", music: "ambient" });

describe("project operations", () => {
  it("creates a project in the classic format with an honest template source", () => {
    const p = base();
    expect(p).toMatchObject({ status: "CREATED", ver: 1, lang: "en", dur: 30, subPos: "low", source: "template", mode: "manual" });
    expect(p.id).toMatch(/^p[a-z0-9]+$/);
    expect(p.title).toBe("Strange facts about octopus hearts: the facts nobody told you");
    expect(total(p)).toBe(30);
    expect(p.scenes.filter((s) => isPlaceholder(s.narration))).toHaveLength(3);
    expect(renderProblems(p).some((x) => /placeholder/.test(x.text))).toBe(true);
  });

  it("retimes scenes end to end after length changes and moves", () => {
    let p = setSceneLength(base(), 0, 10);
    expect(p.scenes[0]).toMatchObject({ start: 0, end: 10 });
    expect(p.scenes[1].start).toBe(10);
    p = moveScene(p, 0, 1);
    expect(p.scenes[1].name).toBe("Hook");
    expect(p.scenes[0].start).toBe(0);
    expect(moveScene(p, 0, -1)).toBe(p);
    expect(setSceneLength(p, 0, 999).scenes[0].end - setSceneLength(p, 0, 999).scenes[0].start).toBe(60);
    expect(retime([{ name: "a", start: 5, end: 5, narration: "", visual: "" }])[0]).toMatchObject({ start: 0, end: 1 });
  });

  it("adds a fact before the ending and refuses to remove the last scene", () => {
    const p = addScene(base());
    expect(p.scenes.at(-2)?.name).toBe("Fact 4");
    expect(p.scenes.at(-1)?.name).toBe("Ending");
    let q = base();
    while (q.scenes.length > 1) q = removeScene(q, 0);
    expect(removeScene(q, 0)).toBe(q);
  });

  it("keeps versions and restores them without losing the current draft", () => {
    const p = pushVersion(base());
    expect(p.ver).toBe(2);
    const edited = { ...p, scenes: p.scenes.map((s) => ({ ...s, narration: "changed" })) };
    const r = restoreVersion(edited, 1);
    expect(r.scenes[0].narration).toBe(base().scenes[0].narration);
    expect(r.versions?.at(-1)?.scenes[0].narration).toBe("changed");
    expect(r.ver).toBe(3);
  });

  it("applies Claude's script like the classic studio and keeps the old script", () => {
    const p = applyClaudeScript(base(), { title: "Octopus hearts", scenes: [
      { name: "Hook", seconds: 4, narration: "Octopuses have three hearts.", visual: "Octopus" },
      { name: "Strange bit", seconds: 20, narration: "Two pump blood to the gills [verify].", visual: "Gills" },
      { name: "Ending", seconds: 6, narration: "Follow for more.", visual: "Ocean" },
    ] });
    expect(p.scenes.map((s) => [s.name, s.start, s.end])).toEqual([["Hook", 0, 4], ["Fact 1", 4, 24], ["Ending", 24, 30]]);
    expect(p).toMatchObject({ title: "Octopus hearts", source: "claude", ver: 2 });
    expect(p.versions).toHaveLength(1);
    expect(renderProblems(p).some((x) => /\[verify\]/.test(x.text))).toBe(true);
    const fresh = createWithClaude({ prompt: "x y z", dur: 30, lang: "en", style: "facts", visual: "cinematic", subStyle: "pop", music: "none" }, { scenes: [{ name: "Hook", seconds: 30, narration: "a", visual: "b" }] });
    expect(fresh).toMatchObject({ ver: 1, versions: [], source: "claude" });
  });

  it("exports SRT with five-word cues inside each scene", () => {
    const p = { ...base(), scenes: retime([{ name: "Hook", start: 0, end: 4, narration: "one two three four five six seven", visual: "" }]) };
    expect(toSrt(p)).toBe("1\n00:00:00,000 --> 00:00:02,000\none two three four five\n\n2\n00:00:02,000 --> 00:00:04,000\nsix seven\n");
  });

  it("flags what the renderer rejects", () => {
    const p = base();
    const long = { ...p, scenes: retime(Array.from({ length: 31 }, (_, i) => ({ name: `Fact ${i}`, start: 0, end: 7, narration: "x", visual: "" }))) };
    const errs = renderProblems(long).filter((x) => x.level === "error").map((x) => x.text);
    expect(errs).toEqual(["Use at most 30 scenes.", "Videos can be at most 3 minutes long."]);
  });

  it("duplicates with a new id and a copy title", () => {
    const p = base(), d = duplicateProject(p);
    expect(d.id).not.toBe(p.id);
    expect(d.title).toBe(`${p.title} (copy)`);
    expect(duplicateProject(d).title).toBe(`${p.title} (copy)`);
  });

  it("cycles template alternatives for the hook only through fixed lines", () => {
    const p = base();
    const a = templateRewrite(p, 0);
    expect(a.narration).toBe("Stop scrolling. Strange facts about octopus hearts is stranger than you think.");
    expect(a.v).toBe(1);
  });
});
