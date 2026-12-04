const $ = s => document.querySelector(s);
const el = (t, props = {}, ...kids) => {
  const e = document.createElement(t);
  Object.assign(e, props);
  kids.forEach(k => { if (k !== null && k !== undefined && k !== false) e.append(k); });
  return e; // textContent / DOM nodes only: XSS-safe
};

const api = async (path, method = "GET", body) => {
  const t0 = performance.now();
  const r = await fetch("/api" + path, {
    method,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", "X-Requested-With": "fetch" },
    body: body ? JSON.stringify(body) : undefined
  });
  const d = await r.json().catch(() => ({ success: false, error: "Unexpected server response." }));
  if (debugOn()) console.debug(`[CodeScan] ${method} /api${path} -> ${r.status} (${Math.round(performance.now() - t0)} ms)`, d);
  if (!r.ok) throw new Error(d.error || "Request failed.");
  return d;
};

let toastTimer = null;
const toast = m => {
  const t = $("#toast");
  t.textContent = m;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 3000);
};

let mode = "login";
const LANGS = {
  python: "Python", javascript: "JavaScript", typescript: "TypeScript", html: "HTML", css: "CSS",
  java: "Java", c: "C", cpp: "C++", csharp: "C#", go: "Go", php: "PHP", ruby: "Ruby",
  rust: "Rust", kotlin: "Kotlin", swift: "Swift", sql: "SQL", bash: "Bash"
};
const SAMPLES = {
  python: 'def add_item(item, bucket=[]):\n    bucket.append(item)\n    return bucket\n\n\nage = input("Enter age: ")\nif int(age) > 18:\n    print("Adult: " + age)\n\ntry:\n    result = 10 / 0\nexcept:\n    pass\n',
  javascript: 'var apiKey = "sk-demo-123456";\nfunction renderUser(el, name) {\n  el.innerHTML = name;\n  if (name == "admin") {\n    return eval(name);\n  }\n  console.log("unreachable");\n}\n',
  typescript: 'function greet(name: string) {\n  var msg = "Hello " + name;\n  if (name == "admin") {\n    return eval(msg);\n  }\n}\n',
  html: '<!doctype html>\n<html>\n<body>\n  <img src="banner.png">\n  <a href="https://example.com" target="_blank">External link</a>\n  <div><span>Unclosed span</div>\n</body>\n</html>\n',
  css: 'body {\n  background-color: #ffffff\n  color: #333333;\n}\n\n.container {\n  width: 100%;\n  padding: 20px;\n  margin: 0 auto\n}\n',
  java: 'public class Demo {\n  public static void main(String[] args) {\n    String role = "admin";\n    if (role == "admin") {\n      System.out.println("ok");\n    }\n    try {\n      Runtime.getRuntime().exec("id");\n    } catch (Exception e) { }\n  }\n}\n',
  c: '#include <stdio.h>\nint main(void) {\n  char buf[16];\n  gets(buf);\n  printf("%s\\n", buf);\n  return 0;\n}\n',
  cpp: '#include <iostream>\n#include <cstdio>\nint main() {\n  char buf[16];\n  strcpy(buf, "hello");\n  std::cout << buf << "\\n";\n  return 0;\n}\n',
  csharp: 'using System;\nclass Demo {\n  static void Main() {\n    try { Console.WriteLine("hi"); }\n    catch (Exception) { }\n  }\n}\n',
  go: 'package main\nimport "fmt"\nfunc main() {\n\t_ = fmt.Sprintf("hi")\n}\n',
  php: '<?php\n$q = $_GET["q"];\necho $q;\n',
  ruby: 'def run(cmd)\n  eval(cmd)\nend\n',
  rust: 'fn main() {\n    let x = Some(5).unwrap();\n    println!("{}", x);\n}\n',
  kotlin: 'fun main() {\n    val x: String? = null\n    println(x!!.length)\n}\n',
  swift: 'let x: Any = "hi"\nlet n = x as! Int\nprint(n)\n',
  sql: 'SELECT * FROM users;\nDELETE FROM sessions;\n',
  bash: '#!/bin/bash\nchmod 777 /tmp/demo\neval "$1"\n'
};

Object.entries(LANGS).forEach(([k, v]) => $("#lang").append(new Option(v, k)));

const scoreColor = n => n >= 75 ? "var(--ok)" : n >= 60 ? "var(--MEDIUM)" : "var(--bad)";
const ratingLabel = n => n >= 90 ? "Excellent" : n >= 75 ? "Good" : n >= 60 ? "Needs Improvement" : n >= 40 ? "Poor" : "Critical";

// Theme toggle (shared between header icon & drawer)
function toggleTheme() {
  const t = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = t;
  localStorage.setItem("theme", t);
}
$("#theme").onclick = toggleTheme;
$("#top-theme").onclick = toggleTheme;

function syncUserBadge(u) {
  const init = u.username.slice(0, 2).toUpperCase();
  $("#who").textContent = u.username;
  $("#who").dataset.i = init;
  const chip = $("#top-user");
  chip.replaceChildren(el("span", { className: "chip-av", textContent: init }), el("span", { textContent: u.username }));
}

function view(v) {
  closeMenu();
  ["auth", "dash", "new", "hist", "set", "prof"].forEach(x => $("#" + x).hidden = x !== v);
  document.body.classList.toggle("auth-mode", v === "auth");
  document.querySelectorAll("[data-v]").forEach(b => b.classList.toggle("active", b.dataset.v === v));
  window.scrollTo(0, 0);
  if (v === "hist") loadHistory();
  if (v === "dash") loadDash();
  if (v === "set") loadSettings();
  if (v === "prof") loadProfile();
}

function setUser(u) {
  $("#nav").hidden = !u;
  $("#topnav").hidden = !u;
  $("#top-user").hidden = !u;
  if (u) {
    syncUserBadge(u);
    $("#lang").value = u.default_language || "python";
    upd();
    view("new");
    paintDebug();
  } else {
    view("auth");
  }
}

document.querySelectorAll("[data-v]").forEach(b => {
  b.onclick = () => { if (!$("#nav").hidden) view(b.dataset.v); };
  if (b.getAttribute("role") === "button") {
    b.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); b.click(); } };
  }
});

$("#showpw").onchange = e => ["#password", "#confirm"].forEach(i => $(i).type = e.target.checked ? "text" : "password");

const T = {
  login: ["Sign In", "Sign in to your CodeScan workspace.", "Sign In"],
  register: ["Create Account", "Set up your account to start reviewing code.", "Create Account"]
};
const setMode = m => {
  mode = m;
  document.querySelectorAll("#authform [data-m]").forEach(e => e.hidden = !e.dataset.m.split(" ").includes(m));
  document.querySelectorAll(".auth-tab").forEach(b => b.classList.toggle("active", b.dataset.go === m));
  [$("#authtitle").textContent, $("#authsub").textContent, $("#submit").textContent] = T[m];
  $("#email").type = m === "login" ? "text" : "email";
  $("#email").placeholder = m === "login" ? "you@company.com or username" : "you@company.com";
  $("#idlbl").textContent = m === "login" ? "Email or username" : "Email";
  document.querySelectorAll("#authform input:not([type=checkbox])").forEach(i => i.required = !i.closest("[data-m]").hidden);
  $("#password").autocomplete = m === "register" ? "new-password" : "current-password";
  $("#autherr").textContent = "";
};
document.querySelectorAll("#authform [data-go]").forEach(b => b.onclick = () => setMode(b.dataset.go));

$("#authform").onsubmit = async e => {
  e.preventDefault();
  const err = $("#autherr"), btn = e.submitter || $("#submit"), v = id => $("#" + id).value.trim();
  err.textContent = "";
  btn.disabled = true;
  try {
    if (mode === "register") {
      showLoader("Creating your account…", "Validating details");
      await api("/auth/register", "POST", { username: v("username"), email: v("email"), password: $("#password").value, confirm_password: $("#confirm").value });
      hideLoader();
      const id = v("email");
      $("#authform").reset();
      setMode("login");
      $("#email").value = id;
      toast("Account created. Please sign in.");
    } else {
      showLoader("Signing in…", "Opening your workspace");
      const d = await api("/auth/login", "POST", { identifier: v("email"), password: $("#password").value });
      hideLoader();
      $("#authform").reset();
      setUser(d.user);
    }
  } catch (x) {
    hideLoader();
    err.textContent = x.message;
  } finally {
    btn.disabled = false;
  }
};

$("#logout").onclick = async () => { await api("/auth/logout", "POST"); setUser(null); };

// Code editor helpers: line-number gutter, counts, Tab indent, Ctrl+Enter submit, line jump
function upd() {
  const v = $("#code").value;
  const lineCount = v ? v.split("\n").length : 1;
  $("#counts").textContent = `${v ? lineCount : 0} lines · ${v.length} chars`;
  $("#edlang").textContent = LANGS[$("#lang").value] || $("#lang").value;
  const nums = [];
  for (let i = 1; i <= lineCount; i++) nums.push(i);
  $("#gutter").textContent = nums.join("\n");
  $("#gutter").scrollTop = $("#code").scrollTop;
}
$("#code").oninput = upd;
$("#code").onscroll = () => { $("#gutter").scrollTop = $("#code").scrollTop; };
$("#lang").onchange = () => { $("#edlang").textContent = LANGS[$("#lang").value] || $("#lang").value; };

$("#code").addEventListener("keydown", e => {
  if (e.key === "Tab") {
    e.preventDefault();
    const ta = e.target, start = ta.selectionStart, end = ta.selectionEnd;
    ta.setRangeText("    ", start, end, "end");
    upd();
  } else if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
    e.preventDefault();
    $("#run").click();
  }
});

function jumpToLine(ln) {
  const ta = $("#code"), lines = ta.value.split("\n"), idx = Math.max(0, Math.min(ln - 1, lines.length - 1));
  let pos = 0;
  for (let i = 0; i < idx; i++) pos += lines[i].length + 1;
  const len = lines[idx] ? lines[idx].length : 0;
  ta.scrollIntoView({ behavior: "smooth", block: "center" });
  ta.focus();
  ta.setSelectionRange(pos, pos + len);
  const lineHeight = parseFloat(getComputedStyle(ta).lineHeight) || 20.8;
  ta.scrollTop = Math.max(0, idx * lineHeight - ta.clientHeight / 3);
  $("#gutter").scrollTop = ta.scrollTop;
}

$("#sample").onclick = () => {
  const lang = $("#lang").value;
  $("#code").value = SAMPLES[lang] || SAMPLES.python;
  $("#result").replaceChildren();
  $("#dbgout").replaceChildren();
  $("#status").textContent = "";
  upd();
  toast(`Loaded ${LANGS[lang] || lang} sample snippet`);
};

$("#clear").onclick = () => {
  $("#code").value = "";
  $("#result").replaceChildren();
  $("#dbgout").replaceChildren();
  $("#status").textContent = "";
  upd();
};

$("#run").onclick = async () => {
  const code = $("#code").value;
  if (!code.trim()) return toast("Please enter source code before starting the review.");
  const btn = $("#run");
  btn.disabled = true;
  $("#status").textContent = "";
  showLoader("Analyzing code…", "Running syntax, security, type, and quality checks");
  try {
    const d = await api("/reviews", "POST", { language: $("#lang").value, code });
    hideLoader();
    extras.delete(d.review.id);
    render(d.review);
    showDebug(d.debug);
    $("#status").textContent = d.review.ai_status;
    $("#result").scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (x) {
    hideLoader();
    $("#status").textContent = "";
    toast(x.message);
  } finally {
    btn.disabled = false;
  }
};

function render(r, state = { tab: "findings", filter: "All" }) {
  const out = $("#result");
  out.replaceChildren();
  const sc = [
    ["Overall", r.overall_score],
    ["Security", r.security_score],
    ["Quality", r.quality_score],
    ["Maintainability", r.maintainability_score],
    ["Reliability", r.reliability_score]
  ];

  // 1. Summary & Score Overview
  out.append(el("div", { className: "card" },
    el("div", { className: "res-head" },
      el("div", {},
        el("div", { className: "bar" },
          el("h2", { textContent: `Review #${r.id} — ${LANGS[r.language] || r.language}` }),
          el("span", { className: "rating-pill", textContent: `${ratingLabel(r.overall_score)} · ${r.issue_count} issue${r.issue_count === 1 ? "" : "s"}` })
        ),
        el("p", { textContent: r.summary })
      ),
      el("button", { textContent: "Download PDF", onclick: () => location.href = `/api/reviews/${r.id}/report?format=pdf` })
    ),
    el("div", { className: "scores" }, ...sc.map(([n, v]) =>
      el("div", { className: "score-tile" },
        el("b", { textContent: v, style: `color:${scoreColor(v)}` }),
        el("span", { textContent: n }),
        el("div", { className: "score-bar" }, el("i", { style: `width:${Math.max(4, v)}%;background:${scoreColor(v)}` }))
      )
    ))
  ));

  // 2. Tabbed Results Workspace: Findings FIRST, then Suggested Code, then Run & Output
  const ex = getExtras(r);
  const findingsPane = el("div", { hidden: state.tab !== "findings" });
  const sugPane = el("div", { hidden: state.tab !== "suggested" }, ex.sugCard);
  const runPane = el("div", { hidden: state.tab !== "run" }, ex.runCard);

  const tabBar = el("div", { className: "res-tabs" });
  const setTab = name => {
    state.tab = name;
    findingsPane.hidden = name !== "findings";
    sugPane.hidden = name !== "suggested";
    runPane.hidden = name !== "run";
    tabBar.querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.tab === name));
  };
  const tabBtn = (id, label) => el("button", {
    type: "button",
    textContent: label,
    className: state.tab === id ? "on" : "",
    onclick: () => setTab(id)
  });
  const b1 = tabBtn("findings", `Findings (${r.findings.length})`); b1.dataset.tab = "findings";
  const b2 = tabBtn("suggested", "Suggested Code"); b2.dataset.tab = "suggested"; ex.sugTabBtn = b2;
  const b3 = tabBtn("run", r.language === "html" || r.language === "css" ? "Live Preview" : "Run & Output"); b3.dataset.tab = "run";
  tabBar.append(b1, b2, b3);
  out.append(tabBar, findingsPane, sugPane, runPane);

  // Render Findings Pane
  function drawFindings() {
    findingsPane.replaceChildren();
    const counts = { All: r.findings.length };
    r.findings.forEach(x => {
      counts[x.severity] = (counts[x.severity] || 0) + 1;
      counts[x.category] = (counts[x.category] || 0) + 1;
    });
    const keys = ["All", "CRITICAL", "HIGH", "MEDIUM", "LOW", "INFO", "Security", "Bug", "Quality", "Performance", "Maintainability"]
      .filter(k => k === "All" || counts[k]);
    if (keys.length > 1) {
      const f = el("div", { className: "filters" });
      keys.forEach(n => f.append(el("button", {
        type: "button",
        textContent: `${n} (${counts[n]})`,
        className: n === state.filter ? "on" : "",
        onclick: () => { state.filter = n; drawFindings(); }
      })));
      findingsPane.append(f);
    }

    const list = r.findings.filter(x => state.filter === "All" || x.severity === state.filter || x.category === state.filter);
    if (!list.length) {
      findingsPane.append(el("div", { className: "card" },
        el("p", { className: "muted", style: "margin:0", textContent: r.findings.length ? "No findings match this filter." : "No issues detected. Your code looks clean across all enabled checks." })));
      return;
    }

    list.forEach(x => {
      const card = el("div", { className: `card finding-card sev-${x.severity}` },
        el("div", { className: "finding-head" },
          el("div", { className: "finding-title-wrap" },
            el("span", { className: "badge", textContent: x.severity, style: `background:var(--${x.severity})` }),
            el("span", { className: "finding-title", textContent: x.title })
          ),
          el("div", { className: "finding-meta" },
            el("span", { className: "meta-pill", textContent: x.category }),
            x.line_number ? el("button", { type: "button", className: "line-jump", textContent: `Line ${x.line_number}`, title: "Jump to line in editor", onclick: () => jumpToLine(x.line_number) }) : null,
            el("span", { textContent: `${x.status} · ${Math.round((x.confidence || 0) * 100)}% · ${x.source}` })
          )
        ),
        x.code ? el("pre", { textContent: `${x.line_number ? String(x.line_number).padStart(3, " ") + " | " : ""}${x.code}` }) : null,
        el("div", { className: "finding-details" },
          el("div", { className: "finding-row" }, el("b", { textContent: "Why" }), el("span", { textContent: x.explanation })),
          el("div", { className: "finding-row" }, el("b", { textContent: "Impact" }), el("span", { textContent: x.impact })),
          el("div", { className: "finding-row" }, el("b", { textContent: "Recommendation" }), el("span", { textContent: x.recommendation }))
        )
      );
      if (x.suggested_fix) {
        card.append(el("details", { className: "fix-box" },
          el("summary", { textContent: "View suggested fix" }),
          el("pre", { textContent: x.suggested_fix })
        ));
      }
      findingsPane.append(card);
    });
  }
  drawFindings();
}

const extras = new Map();
function showRun(box, d, code) {
  box.replaceChildren();
  if (d.kind === "preview") {
    const f = el("iframe", { className: "preview" });
    f.setAttribute("sandbox", "");
    f.srcdoc = d.html || code;
    box.append(el("p", { className: "muted", textContent: d.html ? "Sandboxed preview on a sample page (scripts disabled):" : "Sandboxed live preview (scripts disabled):" }), f);
    return;
  }
  if (d.kind !== "ran") return box.append(el("p", { className: "muted", textContent: d.message }));
  const bad = d.phase === "compile";
  box.append(el("p", {
    className: bad ? "err" : "muted",
    textContent: bad ? `Compilation failed (exit ${d.exit_code})` : `Exit code ${d.exit_code} · ${d.duration_ms} ms${d.timed_out ? " · timed out" : ""}`
  }));
  if (d.stdout) box.append(el("pre", { textContent: d.stdout }));
  if (d.stderr) box.append(el("pre", { className: "stderr", textContent: d.stderr }));
  if (!d.stdout && !d.stderr) box.append(el("p", { className: "muted", textContent: "(no output)" }));
  if (debugOn() && d.steps) {
    box.append(el("div", { className: "card dbg" }, el("b", { textContent: "Execution steps" }),
      ...d.steps.map(s => el("p", { textContent: `${s.step}: ${s.cmd} → exit ${s.exit}, ${s.ms} ms${s.timed_out ? " (timed out)" : ""}` }))));
  }
}

function getExtras(r) {
  if (extras.has(r.id)) return extras.get(r.id);
  let suggested = null, unchanged = false;
  const sugCard = el("div", { className: "card" }, el("h3", { textContent: "Suggested Code" }), el("p", { className: "muted", textContent: "Preparing suggested code…" }));
  const res = el("div");
  const runCard = el("div", { className: "card" }, el("h3", { textContent: r.language === "html" || r.language === "css" ? "Preview" : "Code Execution" }),
    el("p", { className: "muted", textContent: r.language === "html" || r.language === "css" ? "Render a sandboxed preview of your HTML or CSS." : "Run the original or suggested code against your local toolchain." }));

  const runOrig = el("button", { type: "button", textContent: "▶ Run original" });
  const runSug = el("button", { type: "button", textContent: "▶ Run suggested", disabled: true, title: "Preparing suggested code…" });
  const exec = async (btn, get) => {
    const code = get();
    if (!code) return;
    btn.disabled = true;
    res.replaceChildren(el("p", { className: "muted", textContent: "Running…" }));
    try { showRun(res, await api("/run", "POST", { language: r.language, code }), code); }
    catch (x) { res.replaceChildren(el("p", { className: "err", textContent: x.message })); }
    finally { btn.disabled = false; }
  };
  runOrig.onclick = () => exec(runOrig, () => r.source_code);
  runSug.onclick = () => exec(runSug, () => suggested);
  runCard.append(el("div", { className: "row" }, runOrig, runSug), res);

  const entry = { sugCard, runCard, sugTabBtn: null };
  api(`/reviews/${r.id}/suggestion`).then(s => {
    suggested = s.code;
    unchanged = Boolean(s.unchanged);
    sugCard.replaceChildren(el("h3", { textContent: "Suggested Code" }));
    if (unchanged) {
      runSug.disabled = true;
      runSug.textContent = "▶ Run suggested (no changes)";
      runSug.title = "No automatic changes were made";
      if (entry.sugTabBtn) entry.sugTabBtn.textContent = "Suggested Code (No changes)";
      return sugCard.append(
        el("p", { className: "muted", textContent: "No automatic correction is available for these findings. Review the recommendations in the Findings tab." }),
        s.note ? el("p", { className: "muted", textContent: s.note }) : null
      );
    }
    runSug.disabled = false;
    runSug.title = "Execute the suggested code";
    if (entry.sugTabBtn) entry.sugTabBtn.textContent = `Suggested Code (${s.score_before} → ${s.score_after})`;

    sugCard.append(
      el("p", {}, el("strong", { textContent: s.source === "ai" ? "AI-enhanced fixes" : "Automatic fixes" }), ` · static score ${s.score_before} → ${s.score_after}`),
      s.note ? el("p", { className: "muted", textContent: s.note }) : null,
      s.changes.length ? el("ul", {}, ...s.changes.map(c => el("li", { textContent: c }))) : null
    );

    const codePre = el("pre", { textContent: s.code });
    const diffPre = el("pre", {}, ...s.diff.split("\n").map(l => el("div", { className: /^\+(?!\+\+)/.test(l) ? "add" : /^-(?!--)/.test(l) ? "del" : "", textContent: l || " " })));
    diffPre.hidden = true;
    const seg = el("div", { className: "seg-tabs" });
    const bCode = el("button", { type: "button", textContent: "Suggested code", className: "on" });
    const bDiff = el("button", { type: "button", textContent: "Diff vs original" });
    bCode.onclick = () => { codePre.hidden = false; diffPre.hidden = true; bCode.classList.add("on"); bDiff.classList.remove("on"); };
    bDiff.onclick = () => { codePre.hidden = true; diffPre.hidden = false; bDiff.classList.add("on"); bCode.classList.remove("on"); };
    seg.append(bCode, bDiff);

    sugCard.append(seg, codePre, diffPre,
      el("div", { className: "row" },
        el("button", { type: "button", textContent: "Copy code", onclick: () => navigator.clipboard.writeText(s.code).then(() => toast("Copied to clipboard")) }),
        el("button", { type: "button", className: "primary", textContent: "Load into editor", onclick: () => {
          view("new");
          $("#code").value = s.code;
          $("#lang").value = r.language;
          upd();
          toast("Loaded into editor. Click Review Code to re-analyze.");
        } })
      )
    );
  }).catch(x => {
    runSug.disabled = true;
    sugCard.append(el("p", { className: "err", textContent: x.message }));
  });

  extras.set(r.id, entry);
  return entry;
}

async function openReview(id) {
  try {
    const x = await api("/reviews/" + id);
    view("new");
    $("#code").value = x.review.source_code;
    $("#lang").value = x.review.language;
    $("#dbgout").replaceChildren();
    $("#status").textContent = x.review.ai_status || "";
    upd();
    render(x.review);
  } catch (err) {
    toast(err.message);
  }
}

function reviewRow(r, onDeleted) {
  return el("div", { className: "list-row" },
    el("div", { className: "list-info" },
      el("div", { className: "list-top" },
        el("span", { textContent: `#${r.id} · ${LANGS[r.language] || r.language}` }),
        el("span", { className: "meta-pill", textContent: `Score ${r.overall_score}`, style: `color:${scoreColor(r.overall_score)}` }),
        r.highest_severity && r.highest_severity !== "NONE" ? el("span", { className: "badge", textContent: r.highest_severity, style: `background:var(--${r.highest_severity})` }) : null
      ),
      el("div", { className: "list-sub", textContent: `${r.issue_count} issue${r.issue_count === 1 ? "" : "s"} · ${new Date(r.created_at).toLocaleString()}${r.summary ? " · " + r.summary.slice(0, 90) : ""}` })
    ),
    el("div", { className: "list-actions" },
      el("button", { type: "button", textContent: "Open", onclick: () => openReview(r.id) }),
      el("button", { type: "button", textContent: "PDF", onclick: () => location.href = `/api/reviews/${r.id}/report?format=pdf` }),
      onDeleted ? el("button", { type: "button", className: "ghost-danger", textContent: "Delete", onclick: async () => {
        if (!confirm(`Delete review #${r.id}?`)) return;
        await api("/reviews/" + r.id, "DELETE");
        onDeleted(r.id);
      } }) : null
    )
  );
}

async function loadHistory() {
  const box = $("#histlist");
  box.replaceChildren(el("p", { className: "muted", textContent: "Loading review history…" }));
  try {
    const d = await api("/reviews");
    box.replaceChildren();
    if (!d.reviews.length) {
      return box.append(el("div", { className: "card" },
        el("p", { className: "muted", textContent: "No reviews yet. Run your first code review to see it here." }),
        el("button", { type: "button", className: "primary", textContent: "Start New Review", onclick: () => view("new") })));
    }
    let rows = d.reviews;
    const q = el("input", { placeholder: "Search #id, language, or summary…", style: "flex:1;min-width:200px" });
    const fl = el("select"), fs = el("select"), listCard = el("div", { className: "card" });
    fl.append(new Option("All languages", ""));
    Object.entries(LANGS).forEach(([k, v]) => fl.append(new Option(v, k)));
    fs.append(new Option("Any severity", ""));
    ["CRITICAL", "HIGH", "MEDIUM", "LOW", "INFO", "NONE"].forEach(x => fs.append(new Option(x, x)));

    const draw = () => {
      listCard.replaceChildren();
      const t = q.value.toLowerCase();
      const filtered = rows.filter(r =>
        (!fl.value || r.language === fl.value) &&
        (!fs.value || r.highest_severity === fs.value) &&
        (!t || `#${r.id} ${r.language} ${LANGS[r.language] || ""} ${r.summary}`.toLowerCase().includes(t))
      );
      if (!filtered.length) return listCard.append(el("p", { className: "muted", style: "margin:0", textContent: "No reviews match your filters." }));
      filtered.forEach(r => listCard.append(reviewRow(r, id => { rows = rows.filter(x => x.id !== id); draw(); toast("Review deleted."); })));
    };
    [q, fl, fs].forEach(i => i.oninput = draw);

    box.append(
      el("div", { className: "card" },
        el("div", { className: "row" }, q, fl, fs,
          el("button", { type: "button", className: "ghost-danger", textContent: "Delete all", onclick: async () => {
            if (!rows.length || !confirm("Delete ALL review history? This cannot be undone.")) return;
            await api("/reviews", "DELETE");
            loadHistory();
            toast("All reviews deleted.");
          } })
        )
      ),
      listCard
    );
    draw();
  } catch (x) {
    box.replaceChildren();
    toast(x.message);
  }
}

async function loadDash() {
  const box = $("#dashbox");
  box.replaceChildren(el("p", { className: "muted", textContent: "Loading dashboard…" }));
  try {
    const [d, s] = await Promise.all([api("/dashboard"), api("/ai/status")]);
    box.replaceChildren();
    const tile = (v, l) => el("div", { className: "stat" }, el("b", { textContent: v }), el("span", { textContent: l }));
    box.append(el("div", { className: "stats" },
      tile(d.total, "Total Reviews"),
      tile(d.avg_score ?? "—", "Average Score"),
      tile(d.issues, "Issues Found"),
      tile(d.severity.CRITICAL + d.severity.HIGH, "Critical + High")
    ));

    const max = Math.max(1, ...Object.values(d.severity));
    const bars = el("div", { className: "card" }, el("h3", { textContent: "Issues by Severity" }));
    Object.entries(d.severity).forEach(([k, n]) =>
      bars.append(el("div", { className: "brow" },
        el("span", { textContent: k }),
        el("div", { className: "track" }, el("i", { style: `width:${n / max * 100}%;background:var(--${k})` })),
        el("span", { textContent: n })
      ))
    );

    const langEntries = Object.entries(d.languages);
    const rightCol = el("div", { style: "display:grid;gap:16px" },
      el("div", { className: "card", style: "margin:0" },
        el("h3", { textContent: "Languages Reviewed" }),
        langEntries.length
          ? el("div", { className: "lang-pills" }, ...langEntries.map(([k, n]) => el("span", { className: "lang-pill", textContent: `${LANGS[k] || k} · ${n}` })))
          : el("p", { className: "muted", textContent: "No reviews yet." })
      ),
      el("div", { className: "card", style: "margin:0" },
        el("h3", { textContent: "Analysis & AI Engine" }),
        el("p", { className: "muted", textContent: s.configured ? `AI active (${s.provider} · ${s.model})` : "Static + AST analyzers active. Optional AI review is not configured." }),
        s.configured
          ? el("button", { type: "button", textContent: "Test AI connection", onclick: async e => { const b = e.target; b.disabled = true; try { toast((await api("/ai/test", "POST")).message); } catch (x) { toast(x.message); } b.disabled = false; } })
          : el("details", { className: "fix-box" }, el("summary", { textContent: "How to enable optional AI review" }), el("p", { className: "muted", style: "margin:6px 0 0", textContent: `Set ${s.missing.join(", ")} in .env on the server.` }))
      )
    );

    box.append(el("div", { className: "grid-2" }, bars, rightCol));

    const rec = el("div", { className: "card" }, el("h3", { textContent: "Recent Reviews" }));
    if (!d.recent.length) rec.append(el("p", { className: "muted", textContent: "No reviews yet. Click New Review to analyze your first file." }));
    else d.recent.forEach(r => rec.append(reviewRow(r)));
    box.append(rec);
  } catch (x) {
    box.replaceChildren();
    toast(x.message);
  }
}

async function loadSettings() {
  const box = $("#setbox");
  box.replaceChildren(el("p", { className: "muted", textContent: "Loading settings…" }));
  try {
    const s = await api("/settings");
    box.replaceChildren();
    const u = s.user, field = (l, i) => el("label", {}, el("span", { textContent: l }), i);
    const langSel = () => { const x = el("select"); Object.entries(LANGS).forEach(([k, v]) => x.append(new Option(v, k))); return x; };
    const run = (fn, ok) => async () => { try { await fn(); if (ok) toast(ok); } catch (x) { toast(x.message); } };

    const uname = el("input", { value: u.username }), lang = langSel();
    lang.value = u.default_language;
    const profCard = el("div", { className: "card" },
      el("h3", { textContent: "Account Preferences" }),
      el("p", { className: "muted", textContent: `Email: ${u.email || "not set"} · Member since ${u.created_at.slice(0, 10)} · ${s.total_reviews} total review${s.total_reviews === 1 ? "" : "s"}` }),
      el("div", { className: "row" },
        field("Username", uname),
        field("Default language", lang),
        el("button", { type: "button", className: "primary", style: "align-self:end", textContent: "Save changes", onclick: run(async () => {
          const res = await api("/settings", "PUT", { username: uname.value, default_language: lang.value });
          syncUserBadge(res.user);
        }, "Settings saved") })
      )
    );

    const cur = el("input", { type: "password" }), n1 = el("input", { type: "password" }), n2 = el("input", { type: "password" });
    const pwCard = el("div", { className: "card" },
      el("h3", { textContent: u.has_password ? "Change Password" : "Set a Password" }),
      el("div", { className: "row" },
        ...(u.has_password ? [field("Current password", cur)] : []),
        field("New password", n1),
        field("Confirm new password", n2),
        el("button", { type: "button", className: "primary", style: "align-self:end", textContent: "Update password", onclick: run(async () => {
          if (n1.value !== n2.value) throw new Error("Passwords do not match.");
          await api("/settings/password", "PUT", { current_password: cur.value, new_password: n1.value });
          loadSettings();
        }, "Password updated") })
      )
    );

    const dbgChk = el("input", { type: "checkbox", checked: debugOn() });
    dbgChk.onchange = () => { localStorage.setItem("debug", dbgChk.checked ? "on" : "off"); paintDebug(); };
    const diagCard = el("div", { className: "card" },
      el("h3", { textContent: "Developer Diagnostics" }),
      el("label", { className: "inline" }, dbgChk, "Show compiler commands, analysis timings, and local toolchain matrix on New Review")
    );

    const cf = el("input", { placeholder: "Type DELETE" }), cp = el("input", { type: "password", placeholder: "Password" });
    const dangerCard = el("div", { className: "card danger" },
      el("h3", { textContent: "Danger Zone" }),
      el("div", { className: "list-row" },
        el("div", { className: "list-info" }, el("strong", { textContent: "Clear review history" }), el("span", { className: "list-sub", textContent: "Delete all saved code reviews permanently." })),
        el("button", { type: "button", className: "ghost-danger", textContent: "Delete all reviews", onclick: run(async () => {
          if (!s.total_reviews) return toast("No reviews to delete.");
          if (!confirm("Delete ALL review history? This cannot be undone.")) return;
          await api("/reviews", "DELETE");
          loadSettings();
        }, "All reviews deleted") })
      ),
      el("div", { className: "list-row" },
        el("div", { className: "list-info" }, el("strong", { textContent: "Delete account" }), el("span", { className: "list-sub", textContent: "Permanently remove your account and all reviews." })),
        el("div", { className: "row" }, cf, ...(u.has_password ? [cp] : []),
          el("button", { type: "button", className: "ghost-danger", textContent: "Delete account", onclick: run(async () => {
            await api("/account", "DELETE", { confirm: cf.value, password: cp.value });
            setUser(null);
          }, "Account deleted") })
        )
      )
    );

    box.append(profCard, pwCard, diagCard, dangerCard);
  } catch (x) {
    box.replaceChildren();
    toast(x.message);
  }
}

async function loadProfile() {
  const box = $("#profbox");
  box.replaceChildren(el("p", { className: "muted", textContent: "Loading profile…" }));
  try {
    const [s, d] = await Promise.all([api("/settings"), api("/dashboard")]);
    box.replaceChildren();
    const u = s.user, tile = (v, l) => el("div", { className: "stat" }, el("b", { textContent: v }), el("span", { textContent: l }));
    box.append(
      el("div", { className: "card phead" },
        el("div", { className: "phead-left" },
          el("div", { className: "avatar", textContent: u.username.slice(0, 2).toUpperCase() }),
          el("div", {},
            el("h3", { textContent: u.username, style: "font-size:20px;margin:0 0 4px" }),
            el("p", { className: "muted", style: "margin:0", textContent: `${u.email || "No email"} · Member since ${new Date(u.created_at).toLocaleDateString()}` }),
            el("p", { className: "muted", style: "margin:2px 0 0", textContent: `Default language: ${LANGS[u.default_language] || u.default_language} · Password: ${u.has_password ? "configured" : "not set"}` })
          )
        ),
        el("button", { type: "button", textContent: "Edit in Settings", onclick: () => view("set") })
      ),
      el("div", { className: "stats" },
        tile(d.total, "Reviews"),
        tile(d.avg_score ?? "—", "Average Score"),
        tile(d.best_score ?? "—", "Best Score"),
        tile(d.issues, "Issues Found"),
        tile(d.severity.CRITICAL + d.severity.HIGH, "Critical + High")
      ),
      el("div", { className: "card" },
        el("h3", { textContent: "Languages Reviewed" }),
        Object.keys(d.languages).length
          ? el("div", { className: "lang-pills" }, ...Object.entries(d.languages).map(([k, n]) => el("span", { className: "lang-pill", textContent: `${LANGS[k] || k} · ${n}` })))
          : el("p", { className: "muted", textContent: "No reviews yet." })
      )
    );
    const rec = el("div", { className: "card" }, el("h3", { textContent: "Recent Activity" }));
    if (!d.recent.length) rec.append(el("p", { className: "muted", textContent: "No reviews yet." }));
    else d.recent.forEach(r => rec.append(reviewRow(r)));
    box.append(rec);
  } catch (x) {
    box.replaceChildren();
    toast(x.message);
  }
}

// File import / drag-and-drop
const EXT = { py: "python", js: "javascript", jsx: "javascript", mjs: "javascript", ts: "typescript", tsx: "typescript", java: "java", c: "c", h: "c", cpp: "cpp", cc: "cpp", hpp: "cpp", cs: "csharp", go: "go", php: "php", rb: "ruby", rs: "rust", sh: "bash", kt: "kotlin", swift: "swift", sql: "sql", html: "html", htm: "html", css: "css" };
async function importFile(f) {
  if (!f) return;
  if (f.size > 200000) return toast("File is too large (max 200 KB).");
  const text = await f.text();
  if (text.includes("\0")) return toast("That looks like a binary file, not source code.");
  const l = EXT[f.name.split(".").pop().toLowerCase()];
  $("#code").value = text;
  if (l) $("#lang").value = l;
  upd();
  $("#result").replaceChildren();
  $("#dbgout").replaceChildren();
  $("#status").textContent = "";
  toast(`Imported ${f.name}` + (l ? "" : " — please select language"));
}
$("#import").onclick = () => $("#file").click();
$("#file").onchange = e => { importFile(e.target.files[0]); e.target.value = ""; };
$("#code").ondragover = e => e.preventDefault();
$("#code").ondrop = e => { e.preventDefault(); importFile(e.dataTransfer.files[0]); };

// Instant loader helpers (no artificial sleep)
const showLoader = (title, sub) => { $("#ltitle").textContent = title; $("#lsub").textContent = sub || ""; $("#loader").hidden = false; };
const hideLoader = () => { $("#loader").hidden = true; };

// Drawer & escape key
function openMenu() { $("#drawer").classList.add("open"); $("#scrim").hidden = false; $("#menu").setAttribute("aria-expanded", "true"); const b = $("#nav button"); if (b) b.focus(); }
function closeMenu() { $("#drawer").classList.remove("open"); $("#scrim").hidden = true; $("#menu").setAttribute("aria-expanded", "false"); }
$("#menu").onclick = () => $("#drawer").classList.contains("open") ? closeMenu() : openMenu();
$("#dclose").onclick = $("#scrim").onclick = closeMenu;
document.addEventListener("keydown", e => { if (e.key === "Escape" && $("#drawer").classList.contains("open")) { closeMenu(); $("#menu").focus(); } });

// Diagnostics (off by default, sits neatly below results)
let toolsLoaded = false;
function debugOn() { return localStorage.getItem("debug") === "on"; }
function paintDebug() {
  const on = debugOn(), b = $("#dbgpill");
  b.textContent = "Diagnostics: " + (on ? "ON" : "OFF");
  b.classList.toggle("on", on);
  b.setAttribute("aria-pressed", String(on));
  if (!on) { $("#dbgtools").replaceChildren(); $("#dbgout").replaceChildren(); toolsLoaded = false; }
  else if (!$("#nav").hidden) loadTools();
}
$("#dbgpill").onclick = () => { localStorage.setItem("debug", debugOn() ? "off" : "on"); paintDebug(); };

async function loadTools() {
  if (toolsLoaded) return;
  const box = $("#dbgtools");
  box.replaceChildren(el("p", { className: "muted", textContent: "Checking local toolchains…" }));
  try {
    const d = await api("/debug/status");
    toolsLoaded = true;
    box.replaceChildren();
    const rows = Object.values(d.languages).map(v =>
      el("tr", {},
        el("td", { textContent: v.name }),
        el("td", { textContent: v.engine }),
        el("td", { className: v.check ? "ok" : "muted", textContent: v.check || "—" }),
        el("td", { className: v.run ? "ok" : "muted", title: v.run ? "" : v.hint },
          v.run
            ? `✓ ${v.run_tool}${v.version ? " (" + v.version + ")" : ""}`
            : el("span", {}, "Optional — not installed ", el("small", { className: "muted", textContent: `(${v.hint})` }))
        )
      )
    );
    box.append(el("details", { className: "card dbg" },
      el("summary", { textContent: `Toolchain Matrix (${d.hosted ? "hosted" : "local"} · execution ${d.execution_enabled ? "enabled" : "disabled"} · compiler checks ${d.compiler_checks ? "enabled" : "disabled"} · Python ${d.python})` }),
      el("p", { className: "muted", style: "margin:8px 0 4px", textContent: "Static code review works for all 17 languages without external compilers. Local compilers/runtimes are only needed for Run & Output and live compiler diagnostics." }),
      el("div", { style: "overflow-x:auto" },
        el("table", { className: "tools" },
          el("tr", {}, ...["Language", "Review engine", "Compiler check", "Run"].map(t => el("th", { textContent: t }))),
          ...rows
        )
      )
    ));
  } catch (x) {
    box.replaceChildren();
  }
}

function showDebug(info) {
  const box = $("#dbgout");
  box.replaceChildren();
  if (!debugOn() || !info) return;
  const c = info.compiler || {}, src = Object.entries(info.by_source || {}).map(([k, v]) => `${k}: ${v}`).join(", ");
  const rows = [
    ["Language", LANGS[info.language] || info.language],
    ["Review engine", info.engine],
    ["Analysis time", `${info.analysis_ms} ms`],
    ["Findings", `${info.findings}${src ? " (" + src + ")" : ""}`],
    ["Syntax / compiler errors", info.syntax_errors],
    ["AI status", info.ai],
    ["Compiler check", c.ran ? `${c.cmd} → exit ${c.exit}, ${c.ms} ms, ${c.errors} error(s), ${c.warnings} warning(s)` + (c.skipped ? ` — ignored: ${c.skipped}` : "") : `skipped — ${c.skipped || "n/a"}`]
  ];
  box.append(el("div", { className: "card dbg" }, el("h3", { textContent: "Review Diagnostics" }), ...rows.map(([k, v]) => el("p", {}, el("b", { textContent: k + ": " }), String(v)))));
}

// Theme/vibe picker sync
const VIBE_NAMES = { zine: "Studio", terminal: "Terminal", lofi: "Warm" };
function paintVibe() {
  const v = document.documentElement.dataset.vibe;
  document.querySelectorAll("button[data-vibe]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.vibe === v)));
}
function setVibe(v) {
  const r = document.documentElement;
  r.dataset.vibe = v;
  localStorage.setItem("vibe", v);
  if (!localStorage.getItem("theme")) r.dataset.theme = v === "zine" ? "light" : "dark";
  paintVibe();
  toast("Theme: " + (VIBE_NAMES[v] || v));
}
document.querySelectorAll("button[data-vibe]").forEach(b => b.onclick = () => setVibe(b.dataset.vibe));

setMode("login");
paintVibe();
paintDebug();
upd();
api("/auth/me").then(d => setUser(d.user)).catch(() => setUser(null));
