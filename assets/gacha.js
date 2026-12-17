// Shared engine for the "life gacha" games. A game is a list of stages; each stage
// picks one weighted option with a short slot-reel animation. The chance of the whole
// result is the product of each pick's chance, which sets the rarity rank.
(function () {
  const { el, url, save, load } = DD;
  const AI_NOTE = "（AI製・完全バイブコーディング）";

  // "Top X%": the share of all possible lives that are at least as rare as this one.
  // Worked out by listing every combination once (a few thousand at most).
  function rarityTable(stages) {
    let probs = [1];
    for (const s of stages) {
      const total = s.options.reduce((a, o) => a + o[1], 0);
      const next = [];
      for (const p of probs) for (const o of s.options) next.push(p * (o[1] / total));
      probs = next;
    }
    return probs.sort((a, b) => a - b);
  }
  function topShare(table, p) {
    let sum = 0;
    for (const q of table) {
      if (q > p * (1 + 1e-9)) break;
      sum += q;
    }
    return sum;
  }
  function rankFor(top) {
    if (top <= 0.01) return "SSR";
    if (top <= 0.05) return "SR";
    if (top <= 0.25) return "R";
    return "N";
  }
  function pct(p) {
    const v = p * 100;
    if (v >= 10) return v.toFixed(0) + "%";
    if (v >= 1) return v.toFixed(1) + "%";
    if (v >= 0.01) return v.toFixed(2) + "%";
    return v.toFixed(4) + "%";
  }

  function roll(stage) {
    const total = stage.options.reduce((a, o) => a + o[1], 0);
    let r = Math.random() * total;
    for (const o of stage.options) {
      r -= o[1];
      if (r < 0) return { text: o[0], p: o[1] / total };
    }
    const last = stage.options[stage.options.length - 1];
    return { text: last[0], p: last[1] / total };
  }

  window.runGacha = function (game) {
    const app = document.getElementById("app");
    document.title = game.title;
    DD.shell(game.id);
    const stats = load(game.id + ":stats") || { rolls: 0, best: null };
    const table = rarityTable(game.stages);

    intro();

    function intro() {
      app.replaceChildren(
        el("div", { class: "box" },
          el("div", { class: "meta" }, game.tag + " · " + AI_NOTE),
          el("h1", {}, game.title),
          el("p", {}, game.lead),
          el("div", { class: "reels" }, game.stages.map((s) => el("div", { class: "reel" }, el("span", { class: "reel-label" }, s.label), el("span", { class: "reel-value muted" }, "？")))),
          el("button", { class: "btn btn-block", style: "margin-top:16px", onclick: spin }, game.button),
          stats.rolls ? el("p", { class: "meta center", style: "margin-top:10px" }, `これまで${stats.rolls}回 / 最高レア：${stats.best || "-"}`) : null
        ),
        DD.otherGames(game.id)
      );
    }

    async function spin() {
      const picks = game.stages.map(roll);
      const values = [...app.querySelectorAll(".reel-value")];
      const btn = app.querySelector(".btn-block");
      btn.disabled = true;
      let skip = false;
      const skipBtn = el("button", { class: "btn btn-outline btn-block", style: "margin-top:8px", onclick: () => (skip = true) }, "スキップ");
      btn.after(skipBtn);

      for (let i = 0; i < picks.length; i++) {
        const v = values[i];
        v.classList.remove("muted");
        v.parentElement.classList.add("spinning");
        const opts = game.stages[i].options;
        const end = Date.now() + 650;
        while (!skip && Date.now() < end) {
          v.textContent = opts[Math.floor(Math.random() * opts.length)][0];
          await new Promise((r) => setTimeout(r, 55));
        }
        v.textContent = picks[i].text;
        v.parentElement.classList.remove("spinning");
        v.parentElement.classList.add("landed");
        if (!skip) await new Promise((r) => setTimeout(r, 180));
      }
      await new Promise((r) => setTimeout(r, skip ? 0 : 350));
      result(picks);
    }

    function result(picks) {
      const p = picks.reduce((a, x) => a * x.p, 1);
      const top = topShare(table, p);
      const rank = rankFor(top);
      const order = ["N", "R", "SR", "SSR"];
      stats.rolls++;
      if (!stats.best || order.indexOf(rank) > order.indexOf(stats.best)) stats.best = rank;
      save(game.id + ":stats", stats);

      const texts = picks.map((x) => x.text);
      const summary = game.summary(texts);
      const ending = game.ending ? game.ending(texts, rank) : "";
      const shareText = [
        `${game.title}回したら`,
        `【${rank}】${summary}`,
        `レア度：上位${pct(top)}`,
        game.dare,
        DD.gameUrl(game.id),
        game.tag,
        AI_NOTE
      ].join("\n");

      app.replaceChildren(
        el("div", { class: "box center" },
          el("div", { class: "meta" }, game.title + " · " + stats.rolls + "回目"),
          el("div", { class: "rank rank-" + rank }, rank),
          el("h2", {}, summary),
          ending ? el("p", {}, ending) : null,
          el("p", {}, el("strong", {}, `レア度：上位${pct(top)}`)),
          el("p", { class: "meta" }, `この組み合わせがぴったり出る確率：${pct(p)}`),
          el("div", { class: "reels", style: "text-align:left" },
            game.stages.map((s, i) => el("div", { class: "reel landed" },
              el("span", { class: "reel-label" }, s.label),
              el("span", { class: "reel-value" }, picks[i].text),
              el("span", { class: "reel-p" }, pct(picks[i].p))))
          ),
          el("div", { class: "actions center" },
            el("button", { class: "btn", onclick: () => { intro(); spin(); } }, "もう一回まわす")
          ),
          DD.shareButtons(shareText),
          el("div", { class: "share-preview" }, shareText)
        ),
        DD.otherGames(game.id)
      );
    }
  };
})();
