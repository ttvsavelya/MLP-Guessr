const IMAGE_FOLDER = "assets/characters/";
const CATALOG_URL = "assets/characters/characters.json";
const MAX_MISTAKES = 3;

const DIFFICULTIES = {
    easy: { clues: 43, label: "Лёгкая", bonus: 0 },
    medium: { clues: 37, label: "Средняя", bonus: 100 },
    hard: { clues: 31, label: "Сложная", bonus: 200 },
    expert: { clues: 26, label: "Эксперт", bonus: 300 },
    linsunya: { clues: 20, label: "Линсуня", bonus: 500 }
};

const boardElement = document.getElementById("sudoku-board");
const pickerElement = document.getElementById("character-picker");
const messageElement = document.getElementById("message");
const timerElement = document.getElementById("timer");
const progressElement = document.getElementById("progress");
const mistakesElement = document.getElementById("mistakes");
const difficultyElement = document.getElementById("difficulty");
const gameOverModal = document.getElementById("game-over-modal");
const finalTimeElement = document.getElementById("final-time");
const finalMistakesElement = document.getElementById("final-mistakes");
const restartAfterLossButton = document.getElementById("restart-after-loss");
const SAVE_KEY = "mlp_sudoku_active_game";
const pauseOverlay = document.getElementById("pause-overlay");
const confirmNewGameModal = document.getElementById("confirm-new-game-modal");

let activeDifficulty = difficultyElement.value;
let pendingDifficulty = null;
let isGenerating = false;
let allCharacters = [];
let activeCharacters = [];
let cellImages = [];
let solution = [];
let puzzle = [];
let currentBoard = [];
let selectedCell = null;
let mistakes = 0;
let seconds = 0;
let timerId = null;
let gameFinished = false;
let ratingSaved = false;
let lockedCells = [];
let isPaused = false;
let isRestoringGame = false;
let autoSaveId = null;

// Сохраняем текущее состояние игры на устройстве.
function saveActiveGame() {
    if (gameFinished || !currentBoard.length) return;

    const savedGame = {
        version: 1,

        currentBoard: currentBoard.map(row => [...row]),
        puzzle: puzzle.map(row => [...row]),
        solution: solution.map(row => [...row]),

        lockedCells: lockedCells.map(row => [...row]),

        activeCharacters: activeCharacters.map(character => ({
            name: character.name,
            file: character.file
        })),

        difficulty: difficultyElement.value,
        mistakes,
        seconds,

        selectedCell: selectedCell
            ? { ...selectedCell }
            : null,

        savedAt: Date.now()
    };

    try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(savedGame));
    } catch (error) {
        console.error("Не удалось сохранить игру:", error);
    }
}

// Удаляем сохранённую игру.
function deleteSavedGame() {
    localStorage.removeItem(SAVE_KEY);
}

// Загружаем сохранённую игру.
function loadSavedGame() {
    try {
        const rawData = localStorage.getItem(SAVE_KEY);

        if (!rawData) return false;

        const savedGame = JSON.parse(rawData);

        if (
            savedGame.version !== 1 ||
            !Array.isArray(savedGame.currentBoard) ||
            savedGame.currentBoard.length !== 9 ||
            !Array.isArray(savedGame.solution) ||
            savedGame.solution.length !== 9 ||
            !Array.isArray(savedGame.puzzle) ||
            savedGame.puzzle.length !== 9 ||
            !Array.isArray(savedGame.lockedCells) ||
            savedGame.lockedCells.length !== 9 ||
            !Array.isArray(savedGame.activeCharacters) ||
            savedGame.activeCharacters.length !== 9
        ) {
            deleteSavedGame();
            return false;
        }

        const validGrid = grid =>
            grid.every(row =>
                Array.isArray(row) &&
                row.length === 9
            );

        if (
            !validGrid(savedGame.currentBoard) ||
            !validGrid(savedGame.solution) ||
            !validGrid(savedGame.puzzle) ||
            !validGrid(savedGame.lockedCells)
        ) {
            deleteSavedGame();
            return false;
        }

        currentBoard = savedGame.currentBoard.map(row => [...row]);
        puzzle = savedGame.puzzle.map(row => [...row]);
        solution = savedGame.solution.map(row => [...row]);
        lockedCells = savedGame.lockedCells.map(row => [...row]);

        activeCharacters = savedGame.activeCharacters;

        mistakes = Number(savedGame.mistakes) || 0;
        seconds = Number(savedGame.seconds) || 0;

        selectedCell = savedGame.selectedCell || null;

        difficultyElement.value = savedGame.difficulty;
        activeDifficulty = savedGame.difficulty;

        gameFinished = false;
        ratingSaved = false;
        isPaused = true;

        return true;

    } catch (error) {
        console.error("Ошибка восстановления игры:", error);
        deleteSavedGame();
        return false;
    }
}

// Отдельный поток для генерации судоку.
const sudokuWorker = new Worker("js/sudoku-worker.js");

let generationRequestId = 0;
let activeGenerationResolve = null;

// Получаем результат от Worker.
sudokuWorker.addEventListener("message", event => {
    const { id, result, error } = event.data;

    // Игнорируем устаревшие запросы.
    if (id !== generationRequestId) return;

    const resolve = activeGenerationResolve;
    activeGenerationResolve = null;

    if (error) {
        console.error("Ошибка генерации судоку:", error);
        resolve?.(null);
        return;
    }

    resolve?.(result);
});

// Обрабатываем ошибки самого Worker.
sudokuWorker.addEventListener("error", event => {
    console.error("Ошибка Web Worker:", event.message);

    activeGenerationResolve?.(null);
    activeGenerationResolve = null;
});

// Отправляем задачу в отдельный поток.
function generatePuzzleInWorker(clueCount) {
    // Если уже шла генерация, отменяем ожидание старого запроса.
    activeGenerationResolve?.(null);

    const id = ++generationRequestId;

    return new Promise(resolve => {
        activeGenerationResolve = resolve;

        sudokuWorker.postMessage({
            id,
            clueCount
        });
    });
}


function shuffle(array) {
    const result = [...array];

    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
    }

    return result;
}

async function loadCharacterCatalog() {
    const response = await fetch(CATALOG_URL, { cache: "no-store" });
    if (!response.ok) throw new Error(`Не удалось загрузить каталог персонажей: ${response.status}`);

    const catalog = await response.json();
    if (!Array.isArray(catalog) || catalog.length < 9) {
        throw new Error("В каталоге должно быть не менее девяти персонажей.");
    }

    allCharacters = catalog.filter(character =>
        character && typeof character.name === "string" && typeof character.file === "string"
    );

    if (allCharacters.length < 9) {
        throw new Error("В characters.json найдено меньше девяти корректных записей.");
    }
}

function chooseActiveCharacters() {
    activeCharacters = shuffle(allCharacters).slice(0, 9);
}

function countSolutions(grid, limit = 2) {
    let bestCell = null;
    let bestCandidates = null;

    for (let row = 0; row < 9; row++) {
        for (let col = 0; col < 9; col++) {
            if (grid[row][col] !== 0) continue;

            const candidates = [];
            for (let value = 1; value <= 9; value++) {
                if (isSafe(grid, row, col, value)) candidates.push(value);
            }

            if (candidates.length === 0) return 0;
            if (!bestCandidates || candidates.length < bestCandidates.length) {
                bestCell = { row, col };
                bestCandidates = candidates;
            }
            if (candidates.length === 1) break;
        }
        if (bestCandidates && bestCandidates.length === 1) break;
    }

    if (!bestCell) return 1;

    let total = 0;
    const { row, col } = bestCell;

    for (const value of bestCandidates) {
        grid[row][col] = value;
        total += countSolutions(grid, limit - total);
        grid[row][col] = 0;
        if (total >= limit) return total;
    }

    return total;
}

// Линсуня строится на проверенной уникальной 17-клеточной задаче.
// Добавляем ещё 3 подсказки и случайно меняем цифры, строки и столбцы:
// итог всегда содержит ровно 20 стартовых персонажей и одно решение.
function generateLinsunyaPuzzle() {
    const basePuzzle = [
        [0,0,0,0,0,0,0,1,0],
        [4,0,0,0,0,0,0,0,0],
        [0,2,0,0,0,0,0,0,0],
        [0,0,0,0,5,0,4,0,7],
        [0,0,8,0,0,0,3,0,0],
        [0,0,1,0,9,0,0,0,0],
        [3,0,0,4,0,0,2,0,0],
        [0,5,0,1,0,0,0,0,0],
        [0,0,0,8,0,6,0,0,0]
    ];
    const baseSolution = [
        [6,9,3,7,8,4,5,1,2],
        [4,8,7,5,1,2,9,3,6],
        [1,2,5,9,6,3,8,7,4],
        [9,3,2,6,5,1,4,8,7],
        [5,6,8,2,4,7,3,9,1],
        [7,4,1,3,9,8,6,2,5],
        [3,1,9,4,7,5,2,6,8],
        [8,5,6,1,2,9,7,4,3],
        [2,7,4,8,3,6,1,5,9]
    ];

    const digitMap = [0, ...shuffle([1,2,3,4,5,6,7,8,9])];
    const rowOrder = shuffle([0,1,2]).flatMap(band =>
        shuffle([0,1,2]).map(offset => band * 3 + offset)
    );
    const colOrder = shuffle([0,1,2]).flatMap(stack =>
        shuffle([0,1,2]).map(offset => stack * 3 + offset)
    );
    const transpose = Math.random() < 0.5;

    function transform(grid) {
        return rowOrder.map(row => colOrder.map(col => {
            const value = transpose ? grid[col][row] : grid[row][col];
            return value === 0 ? 0 : digitMap[value];
        }));
    }

    const solutionGrid = transform(baseSolution);
    const puzzleGrid = transform(basePuzzle);
    const emptyPositions = shuffle(
        puzzleGrid.flatMap((row, rowIndex) => row
            .map((value, colIndex) => value === 0 ? { row: rowIndex, col: colIndex } : null)
            .filter(Boolean))
    );

    for (const position of emptyPositions.slice(0, 3)) {
        puzzleGrid[position.row][position.col] = solutionGrid[position.row][position.col];
    }

    return { solution: solutionGrid, puzzle: puzzleGrid };
}

function createBoard() {
    boardElement.innerHTML = "";
    cellImages = [];

    for (let row = 0; row < 9; row++) {
        for (let col = 0; col < 9; col++) {
            const cell = document.createElement("button");

            cell.type = "button";
            cell.className = "sudoku-cell";
            cell.dataset.row = row;
            cell.dataset.col = col;

            cell.setAttribute(
                "aria-label",
                `Строка ${row + 1}, столбец ${col + 1}`
            );

            // Создаём изображение один раз.
            const image = document.createElement("img");
            image.alt = "";
            image.hidden = true;

            cell.appendChild(image);
            cellImages.push(image);

            cell.addEventListener("click", () => {
                handleCellClick(row, col);
            });

            boardElement.appendChild(cell);
        }
    }
}

function createCharacterPicker() {
    pickerElement.innerHTML = "";

    activeCharacters.forEach((character, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "character-option";
        button.title = character.name;
        button.setAttribute("aria-label", character.name);
        button.dataset.value = String(index + 1);

        const image = document.createElement("img");
        image.src = IMAGE_FOLDER + character.file;
        image.alt = character.name;

        const remaining = document.createElement("span");
        remaining.className = "remaining";
        remaining.textContent = "9";

        button.append(image, remaining);
        button.addEventListener("click", () => placeCharacter(index + 1));
        pickerElement.appendChild(button);
    });
}

function countCharacterOnBoard(value) {
    return currentBoard.flat().filter(cellValue => cellValue === value).length;
}

function renderPicker() {
    [...pickerElement.children].forEach((button, index) => {
        const value = index + 1;
        const remaining = Math.max(0, 9 - countCharacterOnBoard(value));

        button.classList.remove("active");
        button.disabled = gameFinished || isPaused || remaining === 0;
        button.classList.toggle("depleted", remaining === 0);
        button.querySelector(".remaining").textContent = String(remaining);
    });
}

function renderBoard() {
    const cells = boardElement.children;

    for (let index = 0; index < 81; index++) {
        const row = Math.floor(index / 9);
        const col = index % 9;

        const cell = cells[index];
        const image = cellImages[index];

        const value = currentBoard[row][col];

        const isSelected =
            selectedCell?.row === row &&
            selectedCell?.col === col;

        const isRelated = selectedCell && (
            selectedCell.row === row ||
            selectedCell.col === col ||
            (
                Math.floor(selectedCell.row / 3) === Math.floor(row / 3) &&
                Math.floor(selectedCell.col / 3) === Math.floor(col / 3)
            )
        );

        // Обновляем оформление клетки.
        cell.classList.toggle("given", puzzle[row][col] !== 0);
        cell.classList.toggle("selected", isSelected);
        cell.classList.toggle(
            "related",
            Boolean(isRelated) && !isSelected
        );

        cell.classList.remove("same-character", "conflict");

        // Подсветка одинаковых персонажей.
        if (
            selectedCell &&
            value !== 0 &&
            value === currentBoard[selectedCell.row][selectedCell.col]
        ) {
            cell.classList.add("same-character");
        }

        // Обновляем изображение только при необходимости.
        if (value === 0) {
            image.style.display = "none";
        } else {
            const character = activeCharacters[value - 1];

            if (image.dataset.characterFile !== character.file) {
                image.src = IMAGE_FOLDER + character.file;
                image.alt = character.name;
                image.dataset.characterFile = character.file;
            }

            image.style.display = "block";
        }
         
    }

    updateProgress();
    renderPicker();
}

function updateProgress() {
    const filled = currentBoard.flat().filter(value => value !== 0).length;
    progressElement.textContent = `${filled} / 81`;
    mistakesElement.textContent = `${mistakes} / ${MAX_MISTAKES}`;
}

function handleCellClick(row, col) {
    if (gameFinished || isPaused) return;

    selectedCell = { row, col };
    renderBoard();

    messageElement.textContent = puzzle[row][col] !== 0
        ? "Это начальная клетка — её нельзя изменить."
        : "Клетка выбрана. Теперь нажми на персонажа.";
}

function placeCharacter(value) {
    if (gameFinished || isPaused) return;

    if (!selectedCell) {
        messageElement.textContent = "Сначала выбери клетку!";
        return;
    }

    const { row, col } = selectedCell;

    if (puzzle[row][col] !== 0) {
        messageElement.textContent = "Выбери пустую клетку!";
        return;
    }

    if (lockedCells[row][col]) {
        messageElement.textContent = "Эта клетка уже заблокирована!";
        return;
    }

    if (currentBoard[row][col] === value) return;

    // Не разрешаем использовать больше девяти копий одного персонажа.
    if (countCharacterOnBoard(value) >= 9) {
        messageElement.textContent = `Персонаж ${activeCharacters[value - 1].name} уже использован 9 раз.`;
        renderPicker();
        return;
    }

    currentBoard[row][col] = value;

    if (value !== solution[row][col]) {
        mistakes++;
        messageElement.textContent = "Не совсем правильно! Попробуй другого персонажа.";
        renderBoard();

        if (mistakes >= MAX_MISTAKES) {
            gameOver();
            return;
        }
    } else {
        messageElement.textContent = `Верно! Это ${activeCharacters[value - 1].name}.`;
        renderBoard();
        lockedCells[row][col] = true;
    }

    if (isBoardComplete()) finishGame();
}

function isBoardComplete() {
    return currentBoard.every((row, rowIndex) =>
        row.every((value, colIndex) => value === solution[rowIndex][colIndex])
    );
}

function eraseSelectedCell() {
    if (!selectedCell || gameFinished || isPaused) return;

    const { row, col } = selectedCell;
    if (puzzle[row][col] !== 0) {
        messageElement.textContent = "Начальные клетки нельзя стирать.";
        return;
    }

    if (lockedCells[row][col]) {
        messageElement.textContent = "Эту клетку нельзя очистить!";
        return;
    }

    currentBoard[row][col] = 0;
    renderBoard();
    messageElement.textContent = "Клетка очищена.";
}

function checkGame() {
    if (gameFinished || isPaused) return;

    let empty = 0;
    let wrong = 0;

    for (let row = 0; row < 9; row++) {
        for (let col = 0; col < 9; col++) {
            if (currentBoard[row][col] === 0) empty++;
            else if (currentBoard[row][col] !== solution[row][col]) wrong++;
        }
    }

    if (empty > 0) {
        messageElement.textContent = `Ещё остались пустые клетки: ${empty}.`;
    } else if (wrong > 0) {
        messageElement.textContent = `Есть неправильные клетки: ${wrong}. Продолжай!`;
    } else {
        finishGame();
    }
}

function formatTime(totalSeconds) {
    const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, "0");
    const secondsPart = (totalSeconds % 60).toString().padStart(2, "0");
    return `${minutes}:${secondsPart}`;
}

// Запускаем таймер, не сбрасывая накопленное время.
function startTimer() {
    clearInterval(timerId);

    timerElement.textContent = formatTime(seconds);

    timerId = setInterval(() => {
        seconds++;
        timerElement.textContent = formatTime(seconds);
    }, 1000);
}

// Останавливаем таймер.
function stopTimer() {
    clearInterval(timerId);
    timerId = null;
}

// Ставим игру на паузу.
function pauseGame() {
    if (gameFinished || isPaused) return;

    saveActiveGame();

    isPaused = true;
    stopTimer();

    pauseOverlay.hidden = false;

    renderPicker();
}

// Продолжаем игру.
function resumeGame() {
    if (gameFinished || !isPaused) return;

    isPaused = false;
    pauseOverlay.hidden = true;

    renderPicker();
    startTimer();
}

// Выходим в главное меню, сохраняя прогресс.
function quitGame() {
    if (!gameFinished && currentBoard.length === 9) {
        saveActiveGame();
    }

    isPaused = true;
    stopTimer();

    window.location.href = "index.html";
}

function calculateSudokuPoints() {
    let timePoints = 300;
    if (seconds <= 10 * 60) timePoints = 1000;
    else if (seconds <= 15 * 60) timePoints = 750;
    else if (seconds <= 20 * 60) timePoints = 500;

    const difficulty = DIFFICULTIES[difficultyElement.value];
    return timePoints + difficulty.bonus;
}

async function saveSudokuResult(won, points = 0) {
    if (ratingSaved) return;
    ratingSaved = true;

    try {
        await window.saveGameResult("sudoku", points);
        if (won) {
            messageElement.textContent += ` В рейтинг добавлено ${points} очков.`;
        }
    } catch (error) {
        console.error("Не удалось сохранить результат Sudoku:", error);
        messageElement.textContent += " Не удалось сохранить рейтинг в Firebase.";
    }
}

function finishGame() {
    if (gameFinished) return;

    gameFinished = true;
    stopTimer();
    deleteSavedGame();
    clearInterval(timerId);
    selectedCell = null;
    renderPicker();

    const points = calculateSudokuPoints();
    messageElement.textContent = `Победа! Судоку решено за ${formatTime(seconds)}. Ошибок: ${mistakes}. Счёт: +${points}.`;
    saveSudokuResult(true, points);
}

function gameOver() {
    if (gameFinished) return;

    gameFinished = true;
    stopTimer();
    deleteSavedGame();
    clearInterval(timerId);
    finalTimeElement.textContent = formatTime(seconds);
    finalMistakesElement.textContent = `${mistakes} / ${MAX_MISTAKES}`;
    renderPicker();
    gameOverModal.hidden = false;
    saveSudokuResult(false, 0);
}

// Запрашиваем подтверждение перед потерей прогресса.
function requestNewGame(targetDifficulty = difficultyElement.value) {
    if (isGenerating) return;

    const hasActiveGame =
        currentBoard.length === 9 && !gameFinished;

    if (hasActiveGame) {
        pendingDifficulty = targetDifficulty;
        confirmNewGameModal.hidden = false;
        return;
    }

    startNewGame(targetDifficulty);
}

// Подтверждаем новую игру.
function confirmNewGame() {
    if (pendingDifficulty === null) return;

    const targetDifficulty = pendingDifficulty;

    pendingDifficulty = null;
    confirmNewGameModal.hidden = true;

    startNewGame(targetDifficulty);
}

// Отменяем новую игру.
function cancelNewGame() {
    pendingDifficulty = null;

    confirmNewGameModal.hidden = true;

    difficultyElement.value = activeDifficulty;
}

async function startNewGame(targetDifficulty) {
    if (allCharacters.length < 9 || isGenerating) return;

    isGenerating = true;

    const previousPausedState = isPaused;

    stopTimer();
    isPaused = true;

    pauseOverlay.hidden = true;
    gameOverModal.hidden = true;

    difficultyElement.value = targetDifficulty;

    const settings = DIFFICULTIES[targetDifficulty];

    messageElement.textContent = "Создаём новую головоломку…";

    try {
        const generated = targetDifficulty === "linsunya"
            ? generateLinsunyaPuzzle()
            : await generatePuzzleInWorker(settings.clues);

        if (!generated) {
            messageElement.textContent =
                "Не удалось создать головоломку. Попробуй ещё раз.";

            isPaused = previousPausedState;

            if (!gameFinished && !isPaused) {
                startTimer();
            } else if (!gameFinished) {
                pauseOverlay.hidden = false;
            }

            return;
        }

        // Новая игра успешно создана — теперь можно заменить старую.
        deleteSavedGame();

        chooseActiveCharacters();

        solution = generated.solution;
        puzzle = generated.puzzle.map(row => [...row]);
        currentBoard = generated.puzzle.map(row => [...row]);

        lockedCells = puzzle.map(row =>
            row.map(value => value !== 0)
        );

        mistakes = 0;
        seconds = 0;

        selectedCell = null;
        ratingSaved = false;
        gameFinished = false;
        isPaused = false;

        activeDifficulty = targetDifficulty;

        const emptyCells = [];

        for (let row = 0; row < 9; row++) {
            for (let col = 0; col < 9; col++) {
                if (puzzle[row][col] === 0) {
                    emptyCells.push({ row, col });
                }
            }
        }

        selectedCell =
            emptyCells[Math.floor(Math.random() * emptyCells.length)] || null;

        createBoard();
        createCharacterPicker();
        renderBoard();

        timerElement.textContent = formatTime(seconds);

        startTimer();

        messageElement.textContent =
            `Новая игра: ${settings.label.toLowerCase()} уровень. Удачи!`;

    } catch (error) {
        console.error("Ошибка создания новой игры:", error);

        messageElement.textContent =
            "Произошла ошибка при создании игры.";

        isPaused = previousPausedState;

        if (!gameFinished && !isPaused) {
            startTimer();
        } else if (!gameFinished) {
            pauseOverlay.hidden = false;
        }

    } finally {
        isGenerating = false;
    }
}

// Пытаемся сохранить игру при уходе приложения в фон.
// Автоматически ставим игру на паузу при уходе в фон.
document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
        if (!gameFinished && !isPaused) {
            saveActiveGame();

            isPaused = true;
            stopTimer();

            pauseOverlay.hidden = false;
            renderPicker();
        }
    }
});

// Дополнительное сохранение при закрытии страницы.
window.addEventListener("pagehide", () => {
    if (!gameFinished && currentBoard.length === 9) {
        saveActiveGame();

        isPaused = true;
        stopTimer();
    }
});

// Дополнительная попытка сохранения при закрытии страницы.
window.addEventListener("pagehide", () => {
    if (!gameFinished) {
        saveActiveGame();
    }
});

// Резервное сохранение раз в 30 секунд.
function startAutoSave() {
    clearInterval(autoSaveId);

    autoSaveId = setInterval(() => {
        if (!gameFinished && !isPaused) {
            saveActiveGame();
        }
    }, 30000);
}

async function initializeSudoku() {
    try {
        await window.ensurePlayerName();
        await loadCharacterCatalog();

        const restored = loadSavedGame();

        if (restored) {
            createBoard();
            createCharacterPicker();
            renderBoard();

            timerElement.textContent = formatTime(seconds);

            pauseOverlay.hidden = false;

            messageElement.textContent =
                "Предыдущая игра восстановлена. Нажми «Продолжить».";

            startAutoSave();

            return;
        }

        await startNewGame(difficultyElement.value);
        startAutoSave();

    } catch (error) {
        console.error(error);

        messageElement.textContent =
            "Не удалось загрузить игру. Проверь каталог персонажей и подключение к Firebase.";
    }
}

document.getElementById("new-game").addEventListener(
    "click",
    () => requestNewGame()
);

document.getElementById("pause-game").addEventListener(
    "click",
    pauseGame
);

document.getElementById("resume-game").addEventListener(
    "click",
    resumeGame
);

document.getElementById("quit-game").addEventListener(
    "click",
    quitGame
);

document.getElementById("confirm-new-game").addEventListener(
    "click",
    confirmNewGame
);

document.getElementById("cancel-new-game").addEventListener(
    "click",
    cancelNewGame
);

restartAfterLossButton.addEventListener(
    "click",
    () => requestNewGame()
);

document.getElementById("erase").addEventListener(
    "click",
    eraseSelectedCell
);

document.getElementById("check").addEventListener(
    "click",
    checkGame
);

// Смена сложности тоже считается началом новой игры.
difficultyElement.addEventListener("change", () => {
    requestNewGame(difficultyElement.value);
});

// Сохраняем игру перед переходом на главную.
document.getElementById("back-to-menu").addEventListener("click", () => {
    if (!gameFinished && currentBoard.length === 9) {
        saveActiveGame();

        isPaused = true;
        stopTimer();
    }
});

initializeSudoku();
