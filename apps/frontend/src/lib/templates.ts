/**
 * Script templates, copied verbatim from the classic studio so both studios produce the same drafts.
 * {t} = topic, {T} = topic with a capital first letter, {n} = fact number, {a} = angle line.
 * A template draft contains placeholder facts. The UI always labels it as a template.
 */
import type { Lang, Project, Scene } from "@/types/project";

export interface LangTemplates {
  name: string; native: string; tts: string;
  hook: string[]; end: string[]; angles: string[];
  fact: string; label: { Hook: string; Fact: string; Ending: string };
  title: string; desc: string;
}

export const TEMPLATES: Record<Lang, LangTemplates> = {
  "en": {
    "name": "English",
    "native": "English",
    "tts": "en-US",
    "hook": [
      "What if everything you knew about {t} was only half the story?",
      "Stop scrolling. {T} is stranger than you think.",
      "People still argue about {t}. Here is why."
    ],
    "end": [
      "Which one surprised you most? Follow for more about {t}.",
      "Comment the one you did not know. More on {t} soon.",
      "Save this and send it to someone curious about {t}."
    ],
    "angles": [
      "Most people have never heard this one.",
      "This one still puzzles experts.",
      "Here is where it gets strange.",
      "Nobody has fully explained this yet.",
      "And this might be the strangest of all.",
      "This one changed how scientists think."
    ],
    "fact": "Fact {n}. {a} A sourced claim about {t} goes here once the research agent is connected.",
    "label": {
      "Hook": "Hook",
      "Fact": "Fact",
      "Ending": "Ending"
    },
    "title": "{T}: the facts nobody told you",
    "desc": "A quick look at {t}. Every claim in this Short is checked against the sources listed below.\n\nSources:\n1. Added by the research agent"
  },
  "si": {
    "name": "Sinhala",
    "native": "සිංහල",
    "tts": "si-LK",
    "hook": [
      "{t} ගැන ඔබ දන්නා සියල්ල කතාවෙන් භාගයක් පමණක් නම්?",
      "නවතින්න. {t} ඔබ හිතනවාට වඩා අමුතුයි.",
      "{t} ගැන අදටත් විවාද තියෙනවා. මෙන්න හේතුව."
    ],
    "end": [
      "ඔබව වැඩියෙන්ම පුදුම කළේ කුමක්ද? {t} ගැන තවත් දේ සඳහා Follow කරන්න.",
      "ඔබ නොදැන සිටි එක Comment කරන්න. {t} ගැන තවත් ඉක්මනින්.",
      "මෙය Save කර {t} ගැන කුතුහලයෙන් සිටින කෙනෙකුට යවන්න."
    ],
    "angles": [
      "බොහෝ දෙනා මෙය අහලාවත් නැහැ.",
      "මෙය අදටත් විශේෂඥයින්ව ව්‍යාකූල කරනවා.",
      "මෙතැන් සිට දේවල් අමුතු වෙනවා.",
      "මෙයට තවමත් කිසිවෙක් සම්පූර්ණ පැහැදිලි කිරීමක් දී නැහැ.",
      "සමහරවිට මෙය තමයි සියල්ලටම වඩා අමුතුම එක."
    ],
    "fact": "කරුණ {n}. {a} {t} ගැන මූලාශ්‍ර සහිත කරුණක් පර්යේෂණ ඒජන්තය සම්බන්ධ වූ පසු මෙහි එයි.",
    "label": {
      "Hook": "ආරම්භය",
      "Fact": "කරුණ",
      "Ending": "අවසානය"
    },
    "title": "{t}: කිසිවෙක් නොකියූ කරුණු",
    "desc": "{t} පිළිබඳ කෙටි විමසීමක්. මෙම Short එකේ සෑම කරුණක්ම පහත මූලාශ්‍ර සමඟ පරීක්ෂා කර ඇත.\n\nමූලාශ්‍ර:\n1. පර්යේෂණ ඒජන්තය විසින් එකතු කෙරේ"
  },
  "ta": {
    "name": "Tamil",
    "native": "தமிழ்",
    "tts": "ta-IN",
    "hook": [
      "{t} பற்றி உங்களுக்குத் தெரிந்தது எல்லாம் பாதிக் கதை மட்டும்தான் என்றால்?",
      "நில்லுங்கள். {t} நீங்கள் நினைப்பதை விட விசித்திரமானது.",
      "{t} பற்றி இன்னும் விவாதங்கள் நடக்கின்றன. ஏன் என்று பாருங்கள்."
    ],
    "end": [
      "இவற்றில் எது உங்களை அதிகம் ஆச்சரியப்படுத்தியது? {t} பற்றி மேலும் அறிய Follow செய்யுங்கள்.",
      "உங்களுக்குத் தெரியாததை Comment செய்யுங்கள். {t} பற்றி விரைவில் மேலும்.",
      "இதை Save செய்து {t} பற்றி ஆர்வமுள்ள ஒருவருக்கு அனுப்புங்கள்."
    ],
    "angles": [
      "பெரும்பாலானோர் இதைக் கேள்விப்பட்டதே இல்லை.",
      "இது இன்றும் நிபுணர்களைக் குழப்புகிறது.",
      "இங்கிருந்துதான் விஷயம் விசித்திரமாகிறது.",
      "இதற்கு இதுவரை யாரும் முழு விளக்கம் தரவில்லை.",
      "இதுதான் எல்லாவற்றிலும் மிக விசித்திரமானதாக இருக்கலாம்."
    ],
    "fact": "உண்மை {n}. {a} {t} பற்றிய ஆதாரத்துடன் கூடிய தகவல், ஆய்வு முகவர் இணைக்கப்பட்டதும் இங்கே வரும்.",
    "label": {
      "Hook": "தொடக்கம்",
      "Fact": "உண்மை",
      "Ending": "முடிவு"
    },
    "title": "{t}: யாரும் சொல்லாத உண்மைகள்",
    "desc": "{t} பற்றிய ஒரு சிறு பார்வை. இந்த Short-இல் உள்ள ஒவ்வொரு தகவலும் கீழே உள்ள ஆதாரங்களுடன் சரிபார்க்கப்பட்டது.\n\nஆதாரங்கள்:\n1. ஆய்வு முகவரால் சேர்க்கப்படும்"
  }
};

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const fill = (tpl: string, t: string, extra: Record<string, string | number> = {}) =>
  tpl.replaceAll("{T}", cap(t)).replaceAll("{t}", t).replace(/\{(\w)\}/g, (m, k) => (k in extra ? String(extra[k]) : m));

const WORDS: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7 };
const LOCALN: [string, number][] = [["දෙක", 2], ["තුන", 3], ["හතර", 4], ["පහ", 5], ["இரண்டு", 2], ["மூன்று", 3], ["நான்கு", 4], ["ஐந்து", 5]];

export const detectLang = (t: string): Lang => (/[\u0D80-\u0DFF]/.test(t) ? "si" : /[\u0B80-\u0BFF]/.test(t) ? "ta" : "en");

export function topicOf(p: string): string {
  const t = String(p)
    .replace(/^(please\s+)?(create|make|generate|produce)\s+(me\s+)?(a|an)?\s*/i, "")
    .replace(/\b\d+\s*-?\s*(second|sec)s?\b/i, "")
    .replace(/\b(mystery|mysterious|facts?|stories|story|horror|comedy)\s+(?=(youtube\s+)?(video|short)s?\b)/i, "")
    .replace(/\b(youtube|video|short|shorts|reel)\b/gi, "")
    .replace(/\s+/g, " ").trim()
    .replace(/^(about|on|of)\s+/i, "")
    .replace(/^(\d+|two|three|four|five|six|seven)\s+/i, "")
    .replace(/[.?!]+$/, "");
  return t || "an unusual topic";
}

export function countOf(p: string, dur: number): number {
  const s = String(p), m = s.match(/\b([2-7]|two|three|four|five|six|seven)\b/i);
  let n = 3;
  if (m) n = WORDS[m[1].toLowerCase()] || +m[1];
  else for (const [w, v] of LOCALN) if (s.includes(w)) { n = v; break; }
  const capN = dur <= 30 ? 3 : dur <= 45 ? 4 : 5;
  return Math.max(2, Math.min(n, capN));
}

export function factText(lang: Lang, n: number, variant: number, topic: string) {
  const L = TEMPLATES[lang];
  return fill(L.fact, topic, { n, a: L.angles[(n - 1 + variant) % L.angles.length] });
}

/** Same timing rules as the classic studio: hook 8 percent, ending 15 percent, facts share the rest. */
export function buildScenes(prompt: string, dur: number, lang: Lang): Scene[] {
  const L = TEMPLATES[lang], topic = topicOf(prompt), n = countOf(prompt, dur);
  const hook = Math.max(3, Math.round(dur * 0.08)), end = Math.max(5, Math.round(dur * 0.15));
  const per = (dur - hook - end) / n;
  const sc: Scene[] = [];
  let t = 0;
  const push = (name: string, len: number, narration: string, visual: string) => {
    const s = Math.round(t); t += len;
    sc.push({ name, start: s, end: Math.round(t), narration, visual, v: 0 });
  };
  push("Hook", hook, fill(L.hook[0], topic), "Dramatic establishing shot, slow push in");
  for (let i = 0; i < n; i++) push(`Fact ${i + 1}`, per, factText(lang, i + 1, 0, topic), `Close up visual for fact ${i + 1}, slow pan and zoom`);
  push("Ending", end, fill(L.end[0], topic), "Closing montage, title card and follow prompt");
  sc[sc.length - 1].end = dur;
  return sc;
}

export function buildMeta(topic: string, style: string, lang: Lang): Project["meta"] {
  const L = TEMPLATES[lang];
  const words = topic.toLowerCase().split(/\W+/).filter((w) => w.length > 3).slice(0, 5);
  return {
    title: fill(L.title, topic).slice(0, 100),
    desc: `${fill(L.desc, topic)}\n\n#shorts #${style}`,
    tags: [...new Set([...words, style, "shorts", "facts", L.name.toLowerCase()])].join(", "),
    thumb: "",
  };
}

/** Template alternative for one scene (the classic "Rewrite" button). Cycles through fixed lines. */
export function templateRewrite(p: Project, i: number): Scene {
  const s = p.scenes[i], topic = topicOf(p.prompt), L = TEMPLATES[langOf(p)];
  const v = (s.v ?? 0) + 1;
  const arr = s.name === "Hook" ? L.hook : s.name === "Ending" ? L.end : null;
  const narration = arr ? fill(arr[v % arr.length], topic) : factText(langOf(p), parseInt(s.name.replace(/\D/g, "")) || 1, v, topic);
  return { ...s, v, narration };
}

export const langOf = (p: Pick<Project, "lang">): Lang => (p.lang === "si" || p.lang === "ta" ? p.lang : "en");

export function sceneLabel(p: Pick<Project, "lang">, s: Pick<Scene, "name">): string {
  const L = TEMPLATES[langOf(p)].label, m = s.name.match(/^Fact (\d+)/);
  return m ? `${L.Fact} ${m[1]}` : (L as Record<string, string>)[s.name] ?? s.name;
}
