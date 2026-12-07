// Converts the "Compose" plain-text markup and pasted JSON into a document:
// { date?, blocks: [ ... ] }

export function parseCompose(src) {
  const lines = String(src || '').replace(/\r/g, '').split('\n');
  const blocks = [];
  let para = [];
  let blankRun = 0;
  const flushPara = () => {
    if (para.length) blocks.push({ type: 'paragraph', text: para.join(' ') });
    para = [];
  };
  let date;

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const line = raw.trim();

    if (!line) {
      flushPara();
      blankRun++;
      if (blankRun >= 2) blocks.push({ type: 'spacer', lines: 1 });
      continue;
    }
    blankRun = 0;

    let m;
    if ((m = /^date\s*:\s*(.*)$/i.exec(line)) && blocks.length === 0 && !para.length) { date = m[1]; continue; }
    if (line === '---' || line === '===') { flushPara(); blocks.push({ type: 'pagebreak' }); continue; }
    if ((m = /^#\s+(.*)$/.exec(line))) { flushPara(); blocks.push({ type: 'heading', level: 1, text: m[1], align: 'center' }); continue; }
    if ((m = /^##\s+(.*)$/.exec(line))) { flushPara(); blocks.push({ type: 'heading', level: 2, text: m[1] }); continue; }
    if ((m = /^@\s*(.*)$/.exec(line))) {
      flushPara();
      const items = m[1].split('|').map((s) => {
        const k = s.indexOf(':');
        return k < 0 ? { label: '', value: s.trim() } : { label: s.slice(0, k).trim(), value: s.slice(k + 1).trim().replace(/^-\s*/, ''), sep: ' : ' };
      });
      blocks.push({ type: 'fields', items });
      continue;
    }
    if ((m = /^\$(>|\^)?\s*(.*)$/.exec(line))) {
      flushPara();
      blocks.push({ type: 'equation', text: m[2], align: m[1] === '>' ? 'right' : m[1] === '^' ? 'center' : 'left' });
      continue;
    }
    if (line.startsWith('|')) {
      flushPara();
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        const r = lines[i].trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
        if (!r.every((c) => /^:?-{2,}:?$/.test(c))) rows.push(r);
        i++;
      }
      i--;
      const [columns, ...body] = rows;
      blocks.push({ type: 'table', columns, rows: body });
      continue;
    }
    if (/^([-*•])\s+/.test(line) || /^\d+[.)]\s+/.test(line)) {
      flushPara();
      const numbered = /^\d+[.)]\s+/.test(line);
      const items = [];
      while (i < lines.length) {
        const l = lines[i].trim();
        const mm = numbered ? /^\d+[.)]\s+(.*)$/.exec(l) : /^[-*•]\s+(.*)$/.exec(l);
        if (!mm) break;
        items.push(mm[1]);
        i++;
      }
      i--;
      blocks.push({ type: 'list', style: numbered ? 'number' : 'bullet', items });
      continue;
    }
    para.push(line);
  }
  flushPara();
  return { date, blocks };
}

export function parseJSON(src) {
  let s = String(src || '').trim();
  // tolerate ```json fences and leading prose from AI tools
  const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(s);
  if (fence) s = fence[1].trim();
  const first = s.search(/[{[]/);
  if (first > 0) s = s.slice(first);
  try {
    let doc = JSON.parse(s);
    if (Array.isArray(doc)) doc = { blocks: doc };
    if (doc.document && doc.document.blocks) doc = { ...doc.document, ...doc, blocks: doc.document.blocks };
    if (!Array.isArray(doc.blocks)) throw new Error('Missing "blocks" array.');
    const allowed = new Set(['heading', 'title', 'paragraph', 'fields', 'list', 'equation', 'table', 'spacer', 'pagebreak']);
    const warnings = [];
    doc.blocks.forEach((b, i) => {
      if (!b || typeof b !== 'object') { warnings.push(`Block ${i + 1} is not an object.`); return; }
      if (!b.type) b.type = 'paragraph';
      if (!allowed.has(String(b.type).toLowerCase())) warnings.push(`Block ${i + 1}: unknown type "${b.type}" (rendered as paragraph).`);
    });
    return { doc, warnings };
  } catch (e) {
    const m = /position (\d+)/.exec(e.message);
    if (m) {
      const pos = +m[1];
      const before = s.slice(0, pos);
      const line = before.split('\n').length;
      const col = pos - before.lastIndexOf('\n');
      throw new Error(`${e.message.replace(/ in JSON at position \d+.*/, '')} — line ${line}, column ${col}`);
    }
    throw e;
  }
}

export const TEMPLATE = {
  _instructions: 'Fill "blocks" in order, top to bottom. Allowed types: heading, paragraph, fields, list, equation, table, spacer, pagebreak. Inline: x^2 or x^{n+1} superscript, H_{2}O subscript, __underline__, ~~scratched out~~. Keep text plain — no markdown headings inside strings.',
  date: '07/12/2026',
  blocks: [
    { type: 'heading', level: 1, text: 'Assignment # 01', align: 'center' },
    { type: 'fields', items: [{ label: 'Name', value: 'Your Name' }] },
    { type: 'fields', items: [{ label: 'Class', value: 'BSE-5B' }, { label: 'Roll No', value: '00-000000-000' }] },
    { type: 'spacer', lines: 1 },
    { type: 'heading', level: 2, text: 'Task 01 :-', underline: false },
    { type: 'equation', text: 'FV = 100,000 x (1 + 0.10)^3 = Rs 133,100' },
    { type: 'equation', text: ':: FV = PV x (1 + r)^n', align: 'right' },
    {
      type: 'table',
      columns: ['Year', 'Opening Balance', 'Interest at 10%', 'Closing Balance'],
      rows: [['1', '100,000', '10,000', '110,000'], ['2', '110,000', '11,000', '121,000'], ['3', '121,000', '12,100', '133,100']],
      widths: [1, 3, 3, 3],
      align: ['center', 'left', 'left', 'left'],
      headerGap: true,
      rowLines: false,
    },
    { type: 'paragraph', text: 'Write each paragraph as one string. It wraps onto the ruled lines automatically.' },
    { type: 'list', style: 'number', items: ['First point', 'Second point'] },
    { type: 'pagebreak' },
    { type: 'heading', level: 2, text: 'Task 02 :-' },
    { type: 'paragraph', text: 'Continue on a new page.' },
  ],
};

export const AI_PROMPT = `You are formatting text for a handwriting renderer. Convert the content I give you into JSON that follows this exact schema. Output ONLY the JSON, no commentary.

Schema:
{
  "date": "optional string written in the Date field of page 1",
  "blocks": [ ...blocks in reading order... ]
}

Block types:
- {"type":"heading","level":1,"text":"...","align":"center"}   // page title (level 1, centred)
- {"type":"heading","level":2,"text":"Task 01 :-","underline":false}  // section label
- {"type":"fields","items":[{"label":"Name","value":"..."},{"label":"Class","value":"..."}]}  // label:value pairs on ONE line, spread in columns
- {"type":"paragraph","text":"...","indent":0}   // one string per paragraph; it wraps automatically
- {"type":"equation","text":"PV = FV / (1 + r)^n","align":"left|center|right"}  // one line of maths
- {"type":"list","style":"number|bullet|dash|alpha|roman","items":["...","..."]}
- {"type":"table","columns":["Col A","Col B"],"rows":[["a1","b1"],["a2","b2"]],"widths":[1,2],"align":["left","center"],"headerGap":true,"rowLines":false}
- {"type":"spacer","lines":1}   // skip ruled lines
- {"type":"pagebreak"}

Inline formatting inside any text: x^2 or x^{n+1} for superscripts, H_{2}O for subscripts, __text__ to underline, ~~text~~ for a scratched-out mistake.
Rules: keep numbers and symbols exactly as given; split long answers into several paragraphs; keep tables to at most 6 columns with short cell text; never invent content.

My content:
`;
