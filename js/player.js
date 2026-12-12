/*
 * Общий выбор ника и запись рейтинга.
 * sessionStorage сохраняет ник между страницами в одной вкладке браузера.
 */
(() => {
    const STORAGE_KEY = "mlp_player_name";
    let pendingResolve = null;

    function readName() {
        try {
            return sessionStorage.getItem(STORAGE_KEY) || "";
        } catch (error) {
            return "";
        }
    }

    function saveName(name) {
        try {
            sessionStorage.setItem(STORAGE_KEY, name);
        } catch (error) {
            console.warn("Не удалось сохранить ник в sessionStorage:", error);
        }
    }

    function createNameDialog() {
        if (document.getElementById("player-name-overlay")) return;

        const overlay = document.createElement("div");
        overlay.id = "player-name-overlay";
        overlay.className = "player-name-overlay";
        overlay.innerHTML = `
            <section class="player-name-card" role="dialog" aria-modal="true" aria-labelledby="player-name-title">
                <p class="player-name-eyebrow">FRIENDSHIP IS MAGIC</p>
                <h2 id="player-name-title">Кто сегодня играет?</h2>
                <p>Выбери ник. Он будет использоваться в Guessr и Sudoku до закрытия этой вкладки.</p>
                <label for="player-name-select">Игрок</label>
                <select id="player-name-select">
                    <option value="Савеляляля">Савеляляля</option>
                    <option value="Линсуляляля">Линсуляляля</option>
                    <option value="custom">Свой выбор</option>
                </select>
                <input id="player-name-custom" type="text" maxlength="20" placeholder="Введи свой ник" autocomplete="nickname" hidden>
                <p id="player-name-error" class="player-name-error" aria-live="polite"></p>
                <button id="player-name-confirm" type="button">Начать играть</button>
            </section>
        `;
        document.body.appendChild(overlay);

        const select = overlay.querySelector("#player-name-select");
        const customInput = overlay.querySelector("#player-name-custom");
        const error = overlay.querySelector("#player-name-error");
        const confirm = overlay.querySelector("#player-name-confirm");

        select.addEventListener("change", () => {
            const custom = select.value === "custom";
            customInput.hidden = !custom;
            if (custom) customInput.focus();
            error.textContent = "";
        });

        confirm.addEventListener("click", () => {
            const name = select.value === "custom"
                ? customInput.value.trim().replace(/\s+/g, " ")
                : select.value;

            if (!name || name.length < 2 || name.length > 20) {
                error.textContent = "Ник должен содержать от 2 до 20 символов.";
                return;
            }

            saveName(name);
            overlay.remove();
            if (pendingResolve) {
                pendingResolve(name);
                pendingResolve = null;
            }
        });

        customInput.addEventListener("keydown", event => {
            if (event.key === "Enter") confirm.click();
        });
    }

    window.ensurePlayerName = function ensurePlayerName() {
        const existingName = readName();
        if (existingName) return Promise.resolve(existingName);

        createNameDialog();
        return new Promise(resolve => {
            pendingResolve = resolve;
        });
    };

    window.getPlayerName = readName;

    window.saveGameResult = async function saveGameResult(game, points, details = {}) {
        const name = await window.ensurePlayerName();
        if (!window.db) throw new Error("Firebase не инициализирован.");

        const playerId = encodeURIComponent(name).replace(/%/g, "_");
        const playerRef = window.db.collection("playerRatings").doc(playerId);
        const scoreField = game === "guessr" ? "guessrScore" : "sudokuScore";
        const numericPoints = Math.max(0, Math.floor(Number(points) || 0));

        await window.db.runTransaction(async transaction => {
            const snapshot = await transaction.get(playerRef);
            const current = snapshot.exists ? snapshot.data() : {};
            transaction.set(playerRef, {
                name,
                guessrScore: Number(current.guessrScore) || 0,
                sudokuScore: Number(current.sudokuScore) || 0,
                [scoreField]: (Number(current[scoreField]) || 0) + numericPoints,
                updatedAt: Date.now()
            }, { merge: true });
        });

        return { name, points: numericPoints };
    };
})();
