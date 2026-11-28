/**
 * Manages the Arabic RTL HUD, Governorate Map menu, Story Drawer,
 * Traveler's Journal, Star Counter, Fun Actions, and Logical Interactive Puzzles.
 */
export class GameUI {
  constructor(callbacks) {
    this.cb = callbacks;
    this.toastTimer = null;
    this.currentPuzzle = null;
    this.orderSelection = [];
    this.matchSelection = [];

    this.els = {
      titleScreen: document.getElementById("title-screen"),
      levelGrid: document.getElementById("level-grid"),
      hudTop: document.getElementById("hud-top"),
      hudBottom: document.getElementById("hud-bottom"),
      hudLevelName: document.getElementById("hud-level-name"),
      hudLevelSub: document.getElementById("hud-level-sub"),
      hudObjectiveText: document.getElementById("hud-objective-text"),
      hudStories: document.getElementById("hud-stories"),
      hudPuzzles: document.getElementById("hud-puzzles"),
      hudStars: document.getElementById("hud-stars"),
      hudModeIcon: document.getElementById("hud-mode-icon"),
      hudModeTitle: document.getElementById("hud-mode-title"),
      hudModeHint: document.getElementById("hud-mode-hint"),
      btnToggleMode: document.getElementById("btn-toggle-mode"),
      btnActionFun: document.getElementById("btn-action-fun"),
      hudSpeed: document.getElementById("hud-speed"),
      hudZoneNote: document.getElementById("hud-zone-note"),
      hudNextDist: document.getElementById("hud-next-dist"),
      interactPrompt: document.getElementById("interact-prompt"),
      interactText: document.getElementById("interact-text"),
      btnInteract: document.getElementById("btn-interact"),
      storyModal: document.getElementById("story-modal"),
      storyTag: document.getElementById("story-tag"),
      storyTitle: document.getElementById("story-title"),
      storyBody: document.getElementById("story-body"),
      storyClueBox: document.getElementById("story-clue-box"),
      storyClueText: document.getElementById("story-clue-text"),
      puzzleModal: document.getElementById("puzzle-modal"),
      puzzleTitle: document.getElementById("puzzle-title"),
      puzzleDesc: document.getElementById("puzzle-desc"),
      puzzleCluesList: document.getElementById("puzzle-clues-list"),
      puzzleArea: document.getElementById("puzzle-interactive-area"),
      puzzleFeedback: document.getElementById("puzzle-feedback"),
      journalModal: document.getElementById("journal-modal"),
      journalTitle: document.getElementById("journal-title"),
      journalEntries: document.getElementById("journal-entries"),
      songsModal: document.getElementById("songs-modal"),
      songsList: document.getElementById("songs-list"),
      completeModal: document.getElementById("complete-modal"),
      completeTitle: document.getElementById("complete-title"),
      completeSummary: document.getElementById("complete-summary"),
      completeNext: document.getElementById("complete-next"),
      toast: document.getElementById("toast"),
      btnMusic: document.getElementById("btn-music"),
      hudMusicTitle: document.getElementById("hud-music-title"),
      btnSound: document.getElementById("btn-sound"),
    };

    this._bindEvents();
  }

  _bindEvents() {
    document.getElementById("btn-menu").onclick = () => this.showTitleScreen(true);
    document.getElementById("btn-journal").onclick = () => this.cb.onOpenJournal();
    document.getElementById("btn-songs").onclick = () => this.cb.onOpenSongs();
    document.getElementById("btn-toggle-mode").onclick = () => this.cb.onToggleMode();
    document.getElementById("btn-action-fun").onclick = () => this.cb.onFunAction();
    document.getElementById("btn-interact").onclick = () => this.cb.onInteract();
    document.getElementById("btn-music").onclick = () => {
      const enabled = this.cb.onToggleMusic();
      this.els.btnMusic.style.opacity = enabled ? "1" : "0.55";
      this.els.btnMusic.firstChild.textContent = enabled ? "🎵 " : "🔇 ";
    };
    document.getElementById("btn-sound").onclick = () => {
      const muted = this.cb.onToggleSound();
      this.els.btnSound.textContent = muted ? "🔇" : "🔊";
    };

    document.getElementById("story-close").onclick = () => this.closeModals();
    document.getElementById("story-continue").onclick = () => this.closeModals();
    document.getElementById("puzzle-close").onclick = () => this.closeModals();
    document.getElementById("journal-close").onclick = () => this.closeModals();
    document.getElementById("songs-close").onclick = () => this.closeModals();
    document.getElementById("complete-stay").onclick = () => this.closeModals();
    document.getElementById("complete-next").onclick = () => {
      this.closeModals();
      this.cb.onNextLevel();
    };

    document.getElementById("puzzle-reset").onclick = () => {
      if (this.currentPuzzle) this._renderPuzzleUI(this.currentPuzzle);
    };
    document.getElementById("puzzle-submit").onclick = () => this._submitPuzzle();

    document.querySelectorAll("#touch-controls button").forEach((btn) => {
      const code = btn.dataset.key;
      btn.addEventListener("pointerdown", () => this.cb.onVirtualKey(code, true));
      btn.addEventListener("pointerup", () => this.cb.onVirtualKey(code, false));
      btn.addEventListener("pointerleave", () => this.cb.onVirtualKey(code, false));
    });
  }

  isModalOpen() {
    return (
      !this.els.storyModal.classList.contains("hidden") ||
      !this.els.puzzleModal.classList.contains("hidden") ||
      !this.els.journalModal.classList.contains("hidden") ||
      !this.els.songsModal.classList.contains("hidden") ||
      !this.els.completeModal.classList.contains("hidden") ||
      this.els.titleScreen.classList.contains("active")
    );
  }

  closeModals() {
    this.els.storyModal.classList.add("hidden");
    this.els.puzzleModal.classList.add("hidden");
    this.els.journalModal.classList.add("hidden");
    this.els.songsModal.classList.add("hidden");
    this.els.completeModal.classList.add("hidden");
    this.currentPuzzle = null;
  }

  renderLevelGrid(levels, completedLevels) {
    this.els.levelGrid.innerHTML = "";
    levels.forEach((lvl) => {
      const done = completedLevels.has(lvl.id);
      const card = document.createElement("div");
      card.className = `level-card ${done ? "completed" : ""}`;
      card.innerHTML = `
        <div class="lvl-top">
          <span>المحطة ${lvl.order}</span>
          <span>${done ? "مكتملة ✅" : "ابدأ الرحلة ⬅"}</span>
        </div>
        <h3>${lvl.name}</h3>
        <div class="muted">${lvl.subtitle}</div>
        <p>${lvl.cardDesc}</p>
        <div class="lvl-modes">
          ${lvl.modes.map((m) => `<span class="mode-chip">${m}</span>`).join("")}
        </div>
      `;
      card.onclick = () => {
        this.showTitleScreen(false);
        this.cb.onSelectLevel(lvl.id);
      };
      this.els.levelGrid.appendChild(card);
    });
  }

  showTitleScreen(show) {
    if (show) {
      this.closeModals();
      this.els.titleScreen.classList.add("active");
      this.els.hudTop.classList.add("hidden");
      this.els.hudBottom.classList.add("hidden");
    } else {
      this.els.titleScreen.classList.remove("active");
      this.els.hudTop.classList.remove("hidden");
      this.els.hudBottom.classList.remove("hidden");
    }
  }

  setLevelHeader(level, storiesDone, puzzlesDone, starsDone) {
    this.els.hudLevelName.textContent = level.name;
    this.els.hudLevelSub.textContent = level.subtitle;
    this.els.hudObjectiveText.textContent = level.objective;
    this.updateProgress(
      storiesDone,
      level.stories.length,
      puzzlesDone,
      level.puzzles.length,
      starsDone,
      (level.stars || []).length
    );
  }

  setMusicTitle(title) {
    if (this.els.hudMusicTitle && title) {
      this.els.hudMusicTitle.textContent = title;
    }
  }

  updateProgress(sDone, sTotal, pDone, pTotal, starDone, starTotal) {
    this.els.hudStories.textContent = `${sDone}/${sTotal}`;
    this.els.hudPuzzles.textContent = `${pDone}/${pTotal}`;
    this.els.hudStars.textContent = `${starDone}/${starTotal}`;
  }

  updateModeHUD(mode, kmh, inWalkZone, nearestDist) {
    if (mode === "car") {
      this.els.hudModeIcon.textContent = "🚙";
      this.els.hudModeTitle.textContent = "وضع القيادة";
      this.els.hudModeHint.textContent = "اضغط F للنزول عند المواقع الأثرية";
      this.els.btnToggleMode.innerHTML = "ترجّل <kbd>F</kbd>";
      this.els.btnActionFun.innerHTML = "📣 زامور <kbd>H</kbd>";
    } else {
      this.els.hudModeIcon.textContent = "🚶";
      this.els.hudModeTitle.textContent = "السير على الأقدام";
      this.els.hudModeHint.textContent = "عد إلى سيارتك واضغط F للقيادة";
      this.els.btnToggleMode.innerHTML = "اركب السيارة <kbd>F</kbd>";
      this.els.btnActionFun.innerHTML = "🦘 اقفز <kbd>Space</kbd>";
    }
    this.els.hudSpeed.textContent = `${kmh} كم/س`;
    this.els.hudZoneNote.textContent = inWalkZone ? "منطقة مشاة أثرية" : "حركة حرة";
    this.els.hudNextDist.textContent =
      nearestDist !== null ? `📍 أقرب هدف: ${Math.round(nearestDist)} م` : "✅ كل الشواهد مكتشفة!";
  }

  setInteractPrompt(visible, text = "") {
    if (visible) {
      this.els.interactText.textContent = text;
      this.els.interactPrompt.classList.remove("hidden");
    } else {
      this.els.interactPrompt.classList.add("hidden");
    }
  }

  showToast(msg, duration = 3400) {
    this.els.toast.textContent = msg;
    this.els.toast.classList.remove("hidden");
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.els.toast.classList.add("hidden");
    }, duration);
  }

  openStory(story) {
    this.closeModals();
    this.els.storyTag.textContent = story.tag;
    this.els.storyTitle.textContent = story.title;
    this.els.storyBody.innerHTML = story.paragraphs.map((p) => `<p>${p}</p>`).join("");
    if (story.clue) {
      this.els.storyClueBox.classList.remove("hidden");
      this.els.storyClueText.textContent = story.clue;
    } else {
      this.els.storyClueBox.classList.add("hidden");
    }
    this.els.storyModal.classList.remove("hidden");
  }

  openPuzzle(puzzle, levelStories, discoveredSet) {
    this.closeModals();
    this.currentPuzzle = puzzle;
    this.els.puzzleTitle.textContent = puzzle.title;
    this.els.puzzleDesc.textContent = puzzle.desc;
    this.els.puzzleFeedback.classList.add("hidden");

    this.els.puzzleCluesList.innerHTML = "";
    const relevant = levelStories.filter((s) => puzzle.cluesNeeded.includes(s.id));
    relevant.forEach((s) => {
      const li = document.createElement("li");
      if (discoveredSet.has(s.id)) {
        li.textContent = `${s.title}: ${s.clue}`;
      } else {
        li.innerHTML = `<span class="muted">🔒 لم تستكشف «${s.title}» بعد — ابحث عن الشاهد الذهبي القريب لتقرأ القصة!</span>`;
      }
      this.els.puzzleCluesList.appendChild(li);
    });

    this._renderPuzzleUI(puzzle);
    this.els.puzzleModal.classList.remove("hidden");
  }

  _renderPuzzleUI(puzzle) {
    this.els.puzzleArea.innerHTML = "";
    this.els.puzzleFeedback.classList.add("hidden");

    if (puzzle.type === "order") {
      this.orderSelection = [];
      const slotsDiv = document.createElement("div");
      slotsDiv.className = "puzzle-slots";
      for (let i = 0; i < puzzle.solution.length; i++) {
        const slot = document.createElement("div");
        slot.className = "slot-box";
        slot.dataset.idx = i;
        slot.innerHTML = `<span class="slot-label">الترتيب ${i + 1}</span><span class="muted">اختر من الأسفل</span>`;
        slot.onclick = () => {
          this.orderSelection = this.orderSelection.slice(0, i);
          this._refreshOrderUI(puzzle, slotsDiv, choicesDiv);
        };
        slotsDiv.appendChild(slot);
      }

      const choicesDiv = document.createElement("div");
      choicesDiv.className = "puzzle-choices";
      puzzle.items.forEach((item) => {
        const btn = document.createElement("button");
        btn.className = "choice-btn";
        btn.dataset.id = item.id;
        btn.textContent = item.label;
        btn.onclick = () => {
          if (this.orderSelection.length < puzzle.solution.length && !this.orderSelection.includes(item.id)) {
            this.orderSelection.push(item.id);
            this._refreshOrderUI(puzzle, slotsDiv, choicesDiv);
          }
        };
        choicesDiv.appendChild(btn);
      });

      this.els.puzzleArea.append(slotsDiv, choicesDiv);
    } else if (puzzle.type === "match") {
      const allAnswers = [
        ...puzzle.pairs.map((p) => p.answer),
        ...(puzzle.distractors || []),
      ].sort(() => Math.random() - 0.5);

      this.matchSelection = new Array(puzzle.pairs.length).fill("");
      puzzle.pairs.forEach((pair, idx) => {
        const row = document.createElement("div");
        row.className = "match-row";

        const label = document.createElement("div");
        label.textContent = pair.prompt;

        const arrow = document.createElement("span");
        arrow.className = "muted";
        arrow.textContent = "⬅";

        const select = document.createElement("select");
        select.className = "match-select";
        const defOpt = document.createElement("option");
        defOpt.value = "";
        defOpt.textContent = "— اختر الاستنتاج المنطقي —";
        select.appendChild(defOpt);

        allAnswers.forEach((ans) => {
          const opt = document.createElement("option");
          opt.value = ans;
          opt.textContent = ans;
          select.appendChild(opt);
        });
        select.onchange = () => {
          this.matchSelection[idx] = select.value;
        };

        row.append(label, arrow, select);
        this.els.puzzleArea.appendChild(row);
      });
    }
  }

  _refreshOrderUI(puzzle, slotsDiv, choicesDiv) {
    const slots = slotsDiv.querySelectorAll(".slot-box");
    slots.forEach((slot, idx) => {
      const pickedId = this.orderSelection[idx];
      if (pickedId) {
        const found = puzzle.items.find((x) => x.id === pickedId);
        slot.classList.add("filled");
        slot.innerHTML = `<span class="slot-label">الترتيب ${idx + 1}</span><strong>${found.label}</strong>`;
      } else {
        slot.classList.remove("filled");
        slot.innerHTML = `<span class="slot-label">الترتيب ${idx + 1}</span><span class="muted">اختر من الأسفل</span>`;
      }
    });

    choicesDiv.querySelectorAll(".choice-btn").forEach((btn) => {
      btn.disabled = this.orderSelection.includes(btn.dataset.id);
    });
  }

  _submitPuzzle() {
    if (!this.currentPuzzle) return;
    const p = this.currentPuzzle;
    let solved = false;

    if (p.type === "order") {
      if (this.orderSelection.length < p.solution.length) {
        this._showPuzzleFeedback(false, "أكمل ملء جميع الخانات بالترتيب أولاً!");
        return;
      }
      solved = p.solution.every((val, i) => this.orderSelection[i] === val);
    } else if (p.type === "match") {
      if (this.matchSelection.some((v) => !v)) {
        this._showPuzzleFeedback(false, "اختر استنتاجاً لكل سؤال أولاً!");
        return;
      }
      solved = p.pairs.every((pair, i) => this.matchSelection[i] === pair.answer);
    }

    if (solved) {
      this._showPuzzleFeedback(true, p.successMsg);
      this.cb.onPuzzleSolved(p);
      setTimeout(() => {
        if (!this.els.puzzleModal.classList.contains("hidden")) {
          this.closeModals();
        }
      }, 1900);
    } else {
      this._showPuzzleFeedback(false, "ليس تماماً! راجع تلميحات القصص في دفتر الرحالة وحاول مجدداً.");
      this.cb.onPuzzleError();
    }
  }

  _showPuzzleFeedback(ok, msg) {
    this.els.puzzleFeedback.textContent = msg;
    this.els.puzzleFeedback.className = `puzzle-feedback ${ok ? "success" : "error"}`;
    this.els.puzzleFeedback.classList.remove("hidden");
  }

  openJournal(level, discoveredStories) {
    this.closeModals();
    this.els.journalTitle.textContent = `دفتر الرحالة — ${level.name}`;
    this.els.journalEntries.innerHTML = "";

    const found = level.stories.filter((s) => discoveredStories.has(s.id));
    if (found.length === 0) {
      this.els.journalEntries.innerHTML = `<p class="muted">لم تسجل أي قصة بعد في هذه المحافظة. اقترب من الأعمدة المضيئة الذهبية واضغط (E) لقراءة حكايات المكان!</p>`;
    } else {
      found.forEach((s) => {
        const div = document.createElement("div");
        div.className = "journal-item";
        div.innerHTML = `<h4>📖 ${s.title}</h4><p>${s.paragraphs[0]}</p><p style="color:#a9db8f;margin-top:6px;">🔑 ${s.clue}</p>`;
        this.els.journalEntries.appendChild(div);
      });
    }
    this.els.journalModal.classList.remove("hidden");
  }

  openSongsModal(levels, customTracks, onSelectAudioFile) {
    this.closeModals();
    this.els.songsList.innerHTML = "";
    levels.forEach((lvl) => {
      const song = lvl.anghamiSong;
      const custom = customTracks[lvl.id];
      const item = document.createElement("div");
      item.className = "journal-item";
      item.innerHTML = `
        <h4>${lvl.name}</h4>
        <p>${song ? `🎵 ${song.title}` : lvl.subtitle}</p>
        ${custom ? `<p style="color:#a9db8f;font-size:0.84rem;">✅ ملف محلي مُحمّل: ${custom.title}</p>` : ""}
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
          ${song ? `<a class="hud-btn small accent" href="${song.url}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;">🎧 استمع على أنغامي</a>` : ""}
          ${song && song.extraUrl ? `<a class="hud-btn small accent" href="${song.extraUrl}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;">🎧 ${song.extraTitle}</a>` : ""}
          <label class="hud-btn small" style="cursor:pointer;">
            📂 اختر ملف صوتي من جهازك
            <input type="file" accept="audio/*" style="display:none;" />
          </label>
        </div>
      `;
      const input = item.querySelector('input[type="file"]');
      input.onchange = (e) => {
        const file = e.target.files?.[0];
        if (file) {
          onSelectAudioFile(lvl.id, file);
          this.openSongsModal(levels, customTracks, onSelectAudioFile);
        }
      };
      this.els.songsList.appendChild(item);
    });
    this.els.songsModal.classList.remove("hidden");
  }

  showLevelComplete(level, hasNext) {
    this.closeModals();
    this.els.completeTitle.textContent = `أتممت استكشاف ${level.name}!`;
    this.els.completeSummary.textContent = level.completeSummary;
    this.els.completeNext.style.display = hasNext ? "inline-block" : "none";
    this.els.completeModal.classList.remove("hidden");
  }
}
