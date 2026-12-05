import * as THREE from 'three';

/* =====================================================================
   1. CV TEXT  ->  SPOKEN SCRIPT   (pure functions, no page access)
   ===================================================================== */

const HEADINGS = {
  summary: /^(professional\s+|career\s+|personal\s+|executive\s+)?(summary|profile|objective|statement|about(\s+me)?)$/i,
  experience: /^(work\s+|professional\s+|employment\s+|relevant\s+|career\s+)?(experience|employment|history|work\s+history|employment\s+history)$/i,
  education: /^(education|academic\s+(background|qualifications|history)|qualifications|education\s+(and|&)\s+(training|qualifications))$/i,
  skills: /^((key|core|technical|professional|top)\s+)?(skills|competencies|competences|expertise|skills\s+(and|&)\s+(competencies|expertise|tools))$/i,
  other: /^(references|referees|certifications?|certificates|projects|languages|interests|hobbies|awards|achievements|publications|volunteer(ing)?(\s+experience)?|contacts?|personal\s+(details|information)|training|courses)$/i
};

const BULLET = /^\s*([•●▪■◦○*·»>–—-]|\d{1,2}[.)])\s+/;
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const CONTACTISH = /(@|https?:|www\.|linkedin|github\.com|\+?\d[\d\s().-]{7,}\d)/i;
const MONTH = '(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?';
const DATE_RANGE = new RegExp(
  `\\(?\\b(${MONTH}\\s+)?(19|20)\\d{2}\\s*(–|—|-|to)\\s*((${MONTH}\\s+)?(19|20)\\d{2}|present|current|date|now|ongoing)\\b\\)?`, 'gi');
const LONE_DATE = new RegExp(`\\(?\\b(${MONTH}\\s+)?(19|20)\\d{2}\\b\\)?`, 'gi');

function tidy(s) {
  return s.replace(BULLET, '').replace(/\s+/g, ' ').trim();
}

function headingKey(line) {
  const t = tidy(line).replace(/[:\-–—_]+$/, '').trim();
  if (!t || t.length > 42 || t.split(' ').length > 5) return null;
  for (const key of Object.keys(HEADINGS)) if (HEADINGS[key].test(t)) return key;
  return null;
}

function titleCase(s) {
  return s.toLowerCase().replace(/(^|[\s'-])([a-zà-ÿ])/g, (m, a, b) => a + b.toUpperCase());
}

function findName(lines) {
  for (const raw of lines.slice(0, 8)) {
    const t = tidy(raw);
    if (!/^[A-Za-zÀ-ÿ'.\- ]{3,40}$/.test(t)) continue;
    if (/curriculum|vitae|resume|résumé/i.test(t)) continue;
    if (headingKey(t)) continue;
    const words = t.split(' ').length;
    if (words < 2 || words > 4) continue;
    return t === t.toUpperCase() ? titleCase(t) : t;
  }
  return '';
}

function stripDates(s) {
  return s.replace(DATE_RANGE, '').replace(LONE_DATE, '')
    .replace(/\s*[|•·]\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .replace(/(,\s*){2,}/g, ', ')
    .replace(/^[\s,;:–—-]+|[\s,;:–—-]+$/g, '');
}

function firstSentences(text, n, maxChars) {
  const parts = text.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [];
  let out = '';
  for (const p of parts.slice(0, n)) {
    if ((out + p).length > maxChars) break;
    out += p;
  }
  out = out.trim() || text.slice(0, maxChars).trim();
  return /[.!?]$/.test(out) ? out : out + '.';
}

function joinList(items) {
  if (items.length <= 1) return items.join('');
  return items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1];
}

/** Picks short "headline" lines (job titles, schools) out of a section. */
function headlineLines(lines, max) {
  const clean = l => stripDates(tidy(l));
  const usable = l => {
    const c = clean(l);
    return c.length >= 4 && c.length <= 90 && /[a-z]/i.test(c) && !CONTACTISH.test(c);
  };
  let picks = lines.filter(l => !BULLET.test(l) && usable(l));
  if (!picks.length) picks = lines.filter(usable);
  return picks.slice(0, max).map(clean);
}

function parseCV(text) {
  const lines = text.split(/\r?\n/).map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const sections = { preamble: [], summary: [], experience: [], education: [], skills: [], other: [] };
  let current = 'preamble';
  for (const line of lines) {
    const key = headingKey(line);
    if (key) { current = key; continue; }
    sections[current].push(line);
  }
  const email = (text.match(EMAIL) || [''])[0];
  return { name: findName(lines), email, sections, lines };
}

function buildScript(cv) {
  const s = cv.sections;
  const out = [];
  out.push(cv.name ? `Hello, I'm ${cv.name}. Thank you for opening my CV.` : 'Hello, and thank you for opening my CV.');

  const summary = s.summary.filter(l => !CONTACTISH.test(l)).map(tidy).join(' ');
  if (summary.length > 30) out.push('Here is a quick summary. ' + firstSentences(summary, 2, 330));

  const jobs = headlineLines(s.experience, 3);
  if (jobs.length) out.push(`My experience includes ${jobs.join('; ')}.`);

  const schools = headlineLines(s.education, 2);
  if (schools.length) out.push(`On the education side: ${schools.join('; ')}.`);

  const skills = s.skills
    .flatMap(l => tidy(l).split(/[,;|•·]| {2,}|\s-\s/))
    .map(x => x.replace(/^[^:]{0,25}:\s*/, '').trim())
    .filter(x => x.length >= 2 && x.length <= 36)
    .slice(0, 6);
  if (skills.length) out.push(`My key skills include ${joinList(skills)}.`);

  // Nothing recognisable? Fall back to the opening lines of the document.
  if (out.length === 1) {
    const body = cv.lines
      .filter(l => !CONTACTISH.test(l) && tidy(l) !== cv.name && tidy(l).length > 25)
      .map(tidy).join(' ');
    if (body) out.push(firstSentences(body, 3, 420));
  }

  out.push("I would welcome the chance to talk. Thank you for your time.");
  return out.join('\n\n');
}

/* ---------- share-link encoding ---------- */

const EMAIL_STRICT = /^[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}$/i;
const clampInt = (v, max) => (Number.isInteger(v) && v >= 0 && v <= max ? v : 0);

function encodePayload(p, LZ) {
  return LZ.compressToEncodedURIComponent(JSON.stringify(p));
}

/** Shared links are untrusted input: validate everything, never trust types. */
function decodePayload(str, LZ) {
  try {
    const p = JSON.parse(LZ.decompressFromEncodedURIComponent(str));
    if (!p || typeof p.s !== 'string' || !p.s.trim()) return null;
    const k = Array.isArray(p.k) ? p.k : [];
    return {
      n: typeof p.n === 'string' ? p.n.slice(0, 60) : '',
      e: typeof p.e === 'string' && EMAIL_STRICT.test(p.e) ? p.e.slice(0, 80) : '',
      s: p.s.slice(0, 1400),
      k: [clampInt(k[0], 4), clampInt(k[1], 4), clampInt(k[2], 5)],
      p: clampInt(p.p, 2)
    };
  } catch (e) {
    return null;
  }
}

/* ==== END PURE ==== */

/* =====================================================================
   2. READING FILES IN THE BROWSER
   ===================================================================== */

const PDF_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

async function readPdf(buffer) {
  const lib = window.pdfjsLib;
  if (!lib) throw new Error('The PDF reader did not load. Check your connection and reload.');
  lib.GlobalWorkerOptions.workerSrc = PDF_WORKER;
  const pdf = await lib.getDocument({ data: buffer }).promise;
  const lines = [];
  for (let n = 1; n <= Math.min(pdf.numPages, 6); n++) {
    const page = await pdf.getPage(n);
    const content = await page.getTextContent();
    const items = content.items
      .filter(i => i.str && i.str.trim())
      .map(i => ({ str: i.str, x: i.transform[4], y: i.transform[5], w: i.width || 0 }))
      .sort((a, b) => (Math.abs(a.y - b.y) > 4 ? b.y - a.y : a.x - b.x));
    let line = '', lastY = null, lastEnd = 0;
    for (const it of items) {
      if (lastY !== null && Math.abs(it.y - lastY) > 4) { lines.push(line); line = ''; }
      else if (line && it.x - lastEnd > 1.5) line += ' ';
      line += it.str;
      lastY = it.y; lastEnd = it.x + it.w;
    }
    if (line) lines.push(line);
  }
  return lines.join('\n');
}

async function readFile(file) {
  const ext = file.name.split('.').pop().toLowerCase();
  if (file.size > 8 * 1024 * 1024) throw new Error('That file is over 8 MB. Please use a smaller one.');
  if (ext === 'pdf' || file.type === 'application/pdf') return readPdf(await file.arrayBuffer());
  if (ext === 'docx') {
    if (!window.mammoth) throw new Error('The Word reader did not load. Check your connection and reload.');
    const res = await window.mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    return res.value;
  }
  if (ext === 'txt' || file.type.startsWith('text/')) return file.text();
  throw new Error('Please use a PDF, DOCX or TXT file.');
}

/* =====================================================================
   3. THE 3D AVATAR  (built from primitives, so there is no model to host)
   ===================================================================== */

const SKIN = ['#f6d3b3', '#e0ac7e', '#b97a4f', '#8a5633', '#5c3a21'];
const HAIR = ['#1b1b1f', '#4a2f1d', '#a5682a', '#d8b35a', '#8d8d93'];
const SHIRT = ['#2f6fed', '#0f9d76', '#d9483b', '#7a4be0', '#f2a516', '#2b2f3a'];
const PITCH = [{ label: 'Deeper', value: 0.8 }, { label: 'Neutral', value: 1 }, { label: 'Higher', value: 1.25 }];

function createAvatar(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  camera.position.set(0, 0, 7.9);
  camera.lookAt(0, 0, 0);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x30324a, 1.25));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(2.5, 3, 5);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x8fa8ff, 0.9);
  rim.position.set(-4, 2, -3);
  scene.add(rim);

  const skin = new THREE.MeshStandardMaterial({ color: SKIN[1], roughness: 0.62 });
  const hairMat = new THREE.MeshStandardMaterial({ color: HAIR[0], roughness: 0.85 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: SHIRT[0], roughness: 0.8 });
  const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x16161c, roughness: 0.4 });
  const mouthMat = new THREE.MeshStandardMaterial({ color: 0x5a1a22, roughness: 0.6 });

  const mesh = (geo, mat, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    return m;
  };

  const root = new THREE.Group();
  scene.add(root);

  // --- body ---
  const torso = mesh(new THREE.SphereGeometry(1.45, 48, 32), shirtMat, 0, -1.9, 0);
  torso.scale.set(1.15, 0.8, 0.7);
  root.add(torso);
  const collar = mesh(new THREE.TorusGeometry(0.4, 0.09, 16, 40), white, 0, -0.8, 0);
  collar.rotation.x = Math.PI / 2;
  root.add(collar);
  root.add(mesh(new THREE.CylinderGeometry(0.33, 0.36, 0.7, 32), skin, 0, -0.55, 0));

  // --- head ---
  const head = new THREE.Group();
  head.position.y = 0.6;
  root.add(head);

  const skull = mesh(new THREE.SphereGeometry(1, 64, 48), skin);
  skull.scale.set(0.92, 1.05, 0.95);
  head.add(skull);

  const hair = mesh(new THREE.SphereGeometry(1.05, 64, 32, 0, Math.PI * 2, 0, Math.PI / 2), hairMat);
  hair.scale.set(0.93, 1.06, 0.97);
  hair.rotation.x = -0.5;
  head.add(hair);

  for (const side of [-1, 1]) {
    const ear = mesh(new THREE.SphereGeometry(0.18, 24, 16), skin, side * 0.9, 0, 0);
    ear.scale.set(0.6, 1, 0.7);
    head.add(ear);
  }

  const eyes = [];
  for (const side of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(side * 0.33, 0.14, 0.8);
    const ball = mesh(new THREE.SphereGeometry(0.15, 32, 24), white);
    ball.scale.z = 0.6;
    const pupil = mesh(new THREE.SphereGeometry(0.075, 24, 16), dark, 0, 0, 0.065);
    pupil.scale.z = 0.5;
    eye.add(ball, pupil);
    eye.userData.pupil = pupil;
    head.add(eye);
    eyes.push(eye);

    const brow = mesh(new THREE.BoxGeometry(0.28, 0.055, 0.06), hairMat, side * 0.33, 0.4, 0.84);
    brow.rotation.z = side * -0.1;
    head.add(brow);
  }

  const nose = mesh(new THREE.SphereGeometry(0.1, 24, 16), skin, 0, -0.08, 0.95);
  nose.scale.set(0.9, 1.1, 1);
  head.add(nose);

  const mouth = mesh(new THREE.SphereGeometry(0.21, 32, 24), mouthMat, 0, -0.44, 0.83);
  mouth.scale.set(1, 0.12, 0.35);
  head.add(mouth);

  // --- state ---
  let speaking = false, open = 0, kick = 0;
  let nextBlink = 2, blinkT = -1;
  const look = { x: 0, y: 0 };
  const clock = new THREE.Clock();
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // keep the whole head visible on narrow, tall screens
    camera.position.z = camera.aspect < 0.8 ? 7.9 * (0.8 / camera.aspect) : 7.9;
    camera.updateProjectionMatrix();
  }
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas);
  window.addEventListener('resize', resize);
  resize();

  window.addEventListener('pointermove', e => {
    look.x = (e.clientX / window.innerWidth) * 2 - 1;
    look.y = (e.clientY / window.innerHeight) * 2 - 1;
  }, { passive: true });

  function frame() {
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    const sway = reduce ? 0 : 1;

    // head + body idle motion
    head.rotation.y = sway * Math.sin(t * 0.6) * 0.1 + look.x * 0.22;
    head.rotation.x = sway * Math.sin(t * 0.9) * 0.025 + look.y * 0.1 + (speaking ? sway * Math.sin(t * 5.2) * 0.02 : 0);
    head.rotation.z = sway * Math.sin(t * 0.45) * 0.025;
    torso.scale.y = 0.8 + sway * Math.sin(t * 1.6) * 0.008;

    // eyes follow the pointer a little, and blink
    for (const eye of eyes) {
      eye.userData.pupil.position.x = look.x * 0.035;
      eye.userData.pupil.position.y = -look.y * 0.03;
    }
    if (blinkT < 0 && t > nextBlink) blinkT = 0;
    let lid = 1;
    if (blinkT >= 0) {
      blinkT += dt;
      lid = Math.max(0.08, Math.abs(1 - blinkT / 0.07));
      if (blinkT > 0.14) { blinkT = -1; lid = 1; nextBlink = t + 2.5 + Math.random() * 3; }
    }
    for (const eye of eyes) eye.scale.y = lid;

    // mouth: speech synthesis gives no audio signal, so we drive it procedurally
    kick = Math.max(0, kick - dt * 5);
    let target = 0;
    if (speaking) {
      const syll = Math.abs(Math.sin(t * 11.3));
      const phrase = 0.55 + 0.45 * Math.sin(t * 3.7 + 1.3);
      target = Math.min(1, 0.12 + 0.8 * syll * phrase + kick * 0.4);
    }
    open += (target - open) * Math.min(1, dt * 22);
    mouth.scale.y = 0.12 + open * 0.75;
    mouth.scale.x = 1 - open * 0.22;

    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  return {
    setSpeaking(v) { speaking = v; },
    kick() { kick = 1; },
    setLook(k) {
      skin.color.set(SKIN[k[0]] || SKIN[1]);
      hairMat.color.set(HAIR[k[1]] || HAIR[0]);
      shirtMat.color.set(SHIRT[k[2]] || SHIRT[0]);
    }
  };
}

/* =====================================================================
   4. VOICE  (the browser's built-in speech synthesis – free, no API key)
   ===================================================================== */

function createNarrator({ onStart, onSentence, onWord, onEnd }) {
  const synth = window.speechSynthesis;
  let token = 0, active = false, timer = null;
  let current = null; // keep a reference so the utterance is not garbage-collected mid-speech

  if (synth) { synth.getVoices(); synth.onvoiceschanged = () => synth.getVoices(); }

  function pickVoice() {
    const voices = synth.getVoices();
    const lang = (navigator.language || 'en').toLowerCase();
    return voices.find(v => v.lang && v.lang.toLowerCase() === lang && v.lang.toLowerCase().startsWith('en'))
      || voices.find(v => v.lang && v.lang.toLowerCase().startsWith('en'))
      || null;
  }

  function finish(my) {
    if (my !== token) return;
    active = false;
    onEnd();
  }

  function stop() {
    token++;
    clearTimeout(timer);
    if (synth) synth.cancel();
    if (active) { active = false; onEnd(); }
  }

  function speak(text, pitch) {
    stop();
    const sentences = (text.match(/[^.!?\n]+[.!?]*/g) || []).map(s => s.trim()).filter(Boolean);
    if (!sentences.length) return;
    const my = ++token;
    active = true;
    onStart();
    let i = 0;

    const next = () => {
      if (my !== token) return;
      if (i >= sentences.length) return finish(my);
      const sentence = sentences[i++];
      onSentence(sentence);

      if (!synth) { // no speech support: still show captions, at reading pace
        timer = setTimeout(next, 900 + sentence.length * 55);
        return;
      }
      const u = new SpeechSynthesisUtterance(sentence);
      const voice = pickVoice();
      if (voice) { u.voice = voice; u.lang = voice.lang; } else { u.lang = 'en-US'; }
      u.pitch = pitch;
      u.rate = 1;
      u.onboundary = onWord;
      u.onend = next;
      u.onerror = e => {
        if (my !== token) return;
        if (e.error === 'interrupted' || e.error === 'canceled') return;
        next();
      };
      current = u;
      synth.speak(u);
    };
    next();
  }

  window.addEventListener('pagehide', () => { if (synth) synth.cancel(); });
  return { speak, stop, isActive: () => active, supported: !!synth };
}

/* =====================================================================
   5. THE PAGE
   ===================================================================== */

const $ = id => document.getElementById(id);
const show = (el, on = true) => el.classList.toggle('hidden', !on);

const avatar = createAvatar($('avatar'));
const caption = $('caption');
const state = { k: [1, 0, 0], p: 1 };
let activeButton = null, idleLabel = '';

const narrator = createNarrator({
  onStart() { avatar.setSpeaking(true); },
  onSentence(s) { caption.textContent = s; },
  onWord() { avatar.kick(); },
  onEnd() {
    avatar.setSpeaking(false);
    caption.textContent = '';
    if (activeButton) activeButton.textContent = idleLabel;
    activeButton = null;
  }
});

function togglePlay(button, text, pitch, labelAfter) {
  const wasMine = narrator.isActive() && activeButton === button;
  narrator.stop();
  if (wasMine) return;
  if (!text.trim()) return;
  activeButton = button;
  idleLabel = labelAfter;
  button.textContent = '■ Stop';
  narrator.speak(text, pitch);
}

/* ---------- view mode ---------- */

function startViewer(data) {
  show($('creator'), false);
  show($('viewer'));
  avatar.setLook(data.k);
  $('viewerTitle').textContent = data.n ? `Meet ${data.n}` : 'A quick introduction';
  $('tagline').textContent = 'Sent to you with TalkCV';
  document.title = data.n ? `${data.n} – TalkCV` : 'TalkCV';
  if (data.e) {
    $('viewerEmail').href = 'mailto:' + encodeURIComponent(data.e).replace('%40', '@');
    $('viewerEmail').textContent = data.n ? `✉ Email ${data.n.split(' ')[0]}` : '✉ Send an email';
    show($('viewerEmail'));
  }
  const btn = $('viewerPlay');
  // Browsers block sound until the visitor taps, so playback always starts from this button.
  btn.addEventListener('click', () => togglePlay(btn, data.s, PITCH[data.p].value, '↻ Play again'));
}

/* ---------- create mode ---------- */

function setStatus(msg, kind = '') {
  $('status').textContent = msg;
  $('status').className = 'status ' + kind;
}

function updateCount() {
  $('count').textContent = `${$('script').value.length} / 1400`;
}

function gotoStep2(name, email, script) {
  $('name').value = name;
  $('email').value = email;
  $('script').value = script.slice(0, 1400);
  updateCount();
  show($('step1'), false);
  show($('step2'));
  show($('step3'), false);
}

async function handleFile(file) {
  if (!file) return;
  setStatus('Reading your CV…');
  try {
    const text = await readFile(file);
    if (text.replace(/\s/g, '').length < 40) {
      throw new Error('No readable text found (it may be a scanned image). You can write the script yourself instead.');
    }
    const cv = parseCV(text);
    setStatus('');
    gotoStep2(cv.name, cv.email, buildScript(cv));
  } catch (err) {
    setStatus(err && err.message ? err.message : 'Could not read that file.', 'err');
  }
}

function buildSwatches(container, colours, index, label) {
  colours.forEach((c, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch';
    b.style.background = c;
    b.setAttribute('aria-label', `${label} ${i + 1}`);
    b.setAttribute('aria-pressed', String(state.k[index] === i));
    b.addEventListener('click', () => {
      state.k[index] = i;
      [...container.children].forEach((el, j) => el.setAttribute('aria-pressed', String(j === i)));
      avatar.setLook(state.k);
      show($('step3'), false); // link is now out of date
    });
    container.appendChild(b);
  });
}

function startCreator() {
  avatar.setLook(state.k);
  buildSwatches($('swSkin'), SKIN, 0, 'Skin tone');
  buildSwatches($('swHair'), HAIR, 1, 'Hair colour');
  buildSwatches($('swShirt'), SHIRT, 2, 'Shirt colour');

  PITCH.forEach((p, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = p.label;
    b.setAttribute('aria-pressed', String(state.p === i));
    b.addEventListener('click', () => {
      state.p = i;
      [...$('segPitch').children].forEach((el, j) => el.setAttribute('aria-pressed', String(j === i)));
      show($('step3'), false);
    });
    $('segPitch').appendChild(b);
  });

  const drop = $('drop');
  $('file').addEventListener('change', e => handleFile(e.target.files[0]));
  ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => handleFile(e.dataTransfer.files[0]));

  $('manual').addEventListener('click', () =>
    gotoStep2('', '', "Hello, I'm [your name]. Thank you for opening my CV.\n\n[Say what you do and what you are best at.]\n\nI would welcome the chance to talk. Thank you for your time."));

  $('restart').addEventListener('click', () => {
    narrator.stop();
    $('file').value = '';
    setStatus('');
    show($('step2'), false);
    show($('step3'), false);
    show($('step1'));
  });

  $('script').addEventListener('input', () => { updateCount(); show($('step3'), false); });
  $('name').addEventListener('input', () => show($('step3'), false));
  $('email').addEventListener('input', () => show($('step3'), false));

  $('preview').addEventListener('click', () =>
    togglePlay($('preview'), $('script').value, PITCH[state.p].value, '▶ Preview'));

  $('create').addEventListener('click', () => {
    const script = $('script').value.trim();
    if (!script) { $('script').focus(); return; }
    const email = $('email').value.trim();
    const payload = {
      n: $('name').value.trim(),
      e: EMAIL_STRICT.test(email) ? email : '',
      s: script,
      k: state.k,
      p: state.p
    };
    const url = location.origin + location.pathname + '#v=' + encodePayload(payload, window.LZString);
    $('link').value = url;
    $('open').href = url;
    $('copy').textContent = 'Copy link';
    show($('share'), !!navigator.share);
    show($('step3'));
    $('step3').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });

  $('copy').addEventListener('click', async () => {
    const input = $('link');
    try {
      await navigator.clipboard.writeText(input.value);
    } catch (e) {
      input.select();
      document.execCommand('copy');
    }
    $('copy').textContent = 'Copied ✓';
  });

  $('share').addEventListener('click', () => {
    const name = $('name').value.trim();
    navigator.share({
      title: name ? `${name} – talking CV` : 'My talking CV',
      text: 'Tap to hear a short introduction:',
      url: $('link').value
    }).catch(() => {});
  });
}

/* ---------- start ---------- */

function boot() {
  const match = location.hash.match(/^#v=(.+)$/);
  const data = match && window.LZString ? decodePayload(match[1], window.LZString) : null;
  if (data) {
    startViewer(data);
  } else {
    startCreator();
    if (match) setStatus('That link is broken or incomplete. You can create a new one below.', 'err');
  }
}

// Opening a shared link while already on the page should switch modes cleanly.
window.addEventListener('hashchange', () => location.reload());
boot();
