const CHARACTERS = [
    { name: "Apple Bloom", file: "apple_bloom.png" },
    { name: "Applejack", file: "apple_jack.png" },
    { name: "Autumn Blaze", file: "autumn_blaze.png" },
    { name: "Buttercup", file: "buttercup.png" },
    { name: "Discord", file: "discord.png" },
    { name: "Spike", file: "spike.png" },
    { name: "Starlight Glimmer", file: "starlight_glimmer.png" },
    { name: "Sunset Shimmer", file: "sunset_shimmer.png" },
    { name: "Twilight Sparkle", file: "twilight_sparkle.png" }
];

const IMAGE_FOLDER = "assets/characters/";

const DIFFICULTIES = {
    easy:   { clues: 43, label: "Лёгкая" },
    medium: { clues: 37, label: "Средняя" },
    hard:   { clues: 31, label: "Сложная" },
    expert: { clues: 26, label: "Эксперт" }
};

const boardElement = document.getElementById("sudoku-board");
const pickerElement = document.getElementById("character-picker");
const messageElement = document.getElementById("message");
const timerElement = document.getElementById("timer");
const progressElement = document.getElementById("progress");
const mistakesElement = document.getElementById("mistakes");
const difficultyElement = document.getElementById("difficulty");

// Элементы окна окончания игры
const gameOverModal = document.getElementById("game-over-modal");
const finalTimeElement = document.getElementById("final-time");
const finalMistakesElement = document.getElementById("final-mistakes");
const restartAfterLossButton = document.getElementById("restart-after-loss");

let solution = [];
let puzzle = [];
let currentBoard = [];
let selectedCharacter = null;
let selectedCell = null;
let mistakes = 0;
let seconds = 0;
let timerId = null;
let gameFinished = false;

function shuffle(array) {
    const result = [...array];

    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
    }

    return result;
}

function isSafe(grid, row, col, value) {
    for (let i = 0; i < 9; i++) {
        if (grid[row][i] === value) return false;
        if (grid[i][col] === value) return false;
    }

    const boxRow = Math.floor(row / 3) * 3;
    const boxCol = Math.floor(col / 3) * 3;

    for (let r = boxRow; r < boxRow + 3; r++) {
        for (let c = boxCol; c < boxCol + 3; c++) {
            if (grid[r][c] === value) return false;
        }
    }

    return true;
}

function fillGrid(grid) {
    let emptyCell = null;

    // Ищем следующую пустую клетку.
    for (let row = 0; row < 9 && !emptyCell; row++) {
        for (let col = 0; col < 9; col++) {
            if (grid[row][col] === 0) {
                emptyCell = { row, col };
                break;
            }
        }
    }

    // Если пустых клеток нет, поле заполнено.
    if (!emptyCell) return true;

    const { row, col } = emptyCell;

    // Перебираем персонажей в случайном порядке.
    for (const value of shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9])) {
        if (isSafe(grid, row, col, value)) {
            grid[row][col] = value;

            if (fillGrid(grid)) return true;

            grid[row][col] = 0;
        }
    }

    return false;
}

function countSolutions(grid, limit = 2) {
    let bestCell = null;
    let bestCandidates = null;

    // Выбираем пустую клетку с наименьшим числом возможных значений.
    for (let row = 0; row < 9; row++) {
        for (let col = 0; col < 9; col++) {
            if (grid[row][col] !== 0) continue;

            const candidates = [];

            for (let value = 1; value <= 9; value++) {
                if (isSafe(grid, row, col, value)) {
                    candidates.push(value);
                }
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

function generatePuzzle(clueCount) {
    const solved = Array.from({ length: 9 }, () => Array(9).fill(0));
    fillGrid(solved);

    const generated = solved.map(row => [...row]);
    const positions = shuffle(
        Array.from({ length: 81 }, (_, index) => index)
    );

    let removed = 0;
    const targetRemovals = 81 - clueCount;

    for (const position of positions) {
        if (removed >= targetRemovals) break;

        const row = Math.floor(position / 9);
        const col = position % 9;
        const oldValue = generated[row][col];

        generated[row][col] = 0;

        // Оставляем удаление только тогда, когда решение единственное.
        const testGrid = generated.map(line => [...line]);
        if (countSolutions(testGrid) === 1) {
            removed++;
        } else {
            generated[row][col] = oldValue;
        }
    }

    return {
        solution: solved,
        puzzle: generated
    };
}

function createBoard() {
    boardElement.innerHTML = "";

    for (let row = 0; row < 9; row++) {
        for (let col = 0; col < 9; col++) {
            const cell = document.createElement("button");
            cell.type = "button";
            cell.className = "sudoku-cell";
            cell.dataset.row = row;
            cell.dataset.col = col;
            cell.setAttribute("aria-label", `Строка ${row + 1}, столбец ${col + 1}`);

            cell.addEventListener("click", () => handleCellClick(row, col));
            boardElement.appendChild(cell);
        }
    }
}

function createCharacterPicker() {
    pickerElement.innerHTML = "";

    CHARACTERS.forEach((character, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "character-option";
        button.title = character.name;
        button.setAttribute("aria-label", character.name);
        button.dataset.value = index + 1;

        const image = document.createElement("img");
        image.src = IMAGE_FOLDER + character.file;
        image.alt = character.name;

        const remaining = document.createElement("span");
        remaining.className = "remaining";
        remaining.textContent = "9";

        button.append(image, remaining);

        button.addEventListener("click", () => {
           if (gameFinished) return;

           selectedCharacter = index + 1;

           placeCharacter(index + 1);
        });

        pickerElement.appendChild(button);
    });
}

function renderPicker() {
    [...pickerElement.children].forEach((button, index) => {
        const value = index + 1;
        button.classList.toggle("active", selectedCharacter === value);

        // Считаем только правильно установленных персонажей
        let placedCorrectly = 0;

        for (let row = 0; row < 9; row++) {
            for (let col = 0; col < 9; col++) {
                if (
                    currentBoard[row][col] === value &&
                    solution[row][col] === value
                ) {
                    placedCorrectly++;
                } 
            }
        }

        const remaining = Math.max(0, 9 - placedCorrectly);

        button.querySelector(".remaining").textContent = remaining;
    });
}

function renderBoard() {
    const cells = [...boardElement.children];

    cells.forEach((cell, index) => {
        const row = Math.floor(index / 9);
        const col = index % 9;
        const value = currentBoard[row][col];

        cell.innerHTML = "";
        cell.classList.toggle("given", puzzle[row][col] !== 0);
        cell.classList.toggle("selected", selectedCell?.row === row && selectedCell?.col === col);

        const isRelated = selectedCell &&
            (selectedCell.row === row ||
             selectedCell.col === col ||
             (Math.floor(selectedCell.row / 3) === Math.floor(row / 3) &&
              Math.floor(selectedCell.col / 3) === Math.floor(col / 3)));

        cell.classList.toggle("related", Boolean(isRelated) && !(selectedCell?.row === row && selectedCell?.col === col));
        cell.classList.remove("same-character", "conflict");

        if (selectedCell && value !== 0 && value === currentBoard[selectedCell.row][selectedCell.col]) {
            cell.classList.add("same-character");
        }

        if (value !== 0) {
            const image = document.createElement("img");
            image.src = IMAGE_FOLDER + CHARACTERS[value - 1].file;
            image.alt = CHARACTERS[value - 1].name;
            cell.appendChild(image);
        }
    });

    updateProgress();
    renderPicker();
}

function updateProgress() {
    const filled = currentBoard.flat().filter(value => value !== 0).length;
    progressElement.textContent = `${filled} / 81`;
    mistakesElement.textContent = mistakes;
}

function handleCellClick(row, col) {
    if (gameFinished) return;

    // Запоминаем выбранную клетку
    selectedCell = { row, col };

    renderBoard();

    if (puzzle[row][col] !== 0) {
        messageElement.textContent = "Это начальная клетка — её нельзя изменить.";
    } else {
        messageElement.textContent = "Клетка выбрана. Теперь выбери персонажа.";
    }
}

function placeCharacter(value) {
    // Если игра закончена, ничего не делаем
    if (gameFinished) return;

    // Проверяем, выбрана ли клетка
    if (!selectedCell) {
        messageElement.textContent = "Сначала выбери клетку!";
        return;
    }

    const { row, col } = selectedCell;

    // Начальные клетки нельзя менять
    if (puzzle[row][col] !== 0) {
        messageElement.textContent = "Выбери пустую клетку!";
        return;
    }

    // Не засчитываем повторное нажатие
    // на уже установленного персонажа
    if (currentBoard[row][col] === value) {
        return;
    }

    // Устанавливаем персонажа
    currentBoard[row][col] = value;

    // Проверяем правильность
    if (value !== solution[row][col]) {
        mistakes++;

        mistakesElement.textContent = mistakes;

        messageElement.textContent =
            "Не совсем правильно! Попробуй другого персонажа.";

        renderBoard();

        // Если допущено три ошибки — заканчиваем игру
        if (mistakes >= 3) {
            gameOver();
            return;
        }

    } else {
        messageElement.textContent =
            `Верно! Это ${CHARACTERS[value - 1].name}.`;

        renderBoard();
    }

    // Проверяем победу
    if (isBoardComplete()) {
        finishGame();
    }
}

function isBoardComplete() {
    return currentBoard.every((row, rowIndex) =>
        row.every((value, colIndex) => value === solution[rowIndex][colIndex])
    );
}

function eraseSelectedCell() {
    if (!selectedCell || gameFinished) return;

    const { row, col } = selectedCell;

    if (puzzle[row][col] !== 0) {
        messageElement.textContent = "Начальные клетки нельзя стирать.";
        return;
    }

    currentBoard[row][col] = 0;
    renderBoard();
    messageElement.textContent = "Клетка очищена.";
}

function checkGame() {
    if (gameFinished) return;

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

function startTimer() {
    clearInterval(timerId);
    seconds = 0;
    timerElement.textContent = "00:00";

    timerId = setInterval(() => {
        seconds++;
        timerElement.textContent = formatTime(seconds);
    }, 1000);
}

function finishGame() {
    gameFinished = true;
    clearInterval(timerId);
    messageElement.textContent = `Победа! Судоку решено за ${formatTime(seconds)}. Ошибок: ${mistakes}.`;
    selectedCharacter = null;
    renderPicker();
}

// Завершение игры после трёх ошибок
function gameOver() {
    // Блокируем дальнейшие действия
    gameFinished = true;

    // Останавливаем таймер
    clearInterval(timerId);

    // Обновляем информацию в окне
    finalTimeElement.textContent = formatTime(seconds);

    finalMistakesElement.textContent = `${mistakes} / 3`;

    // Сбрасываем выбранного персонажа
    selectedCharacter = null;

    // Обновляем панель персонажей
    renderPicker();

    // Показываем всплывающее окно
    gameOverModal.hidden = false;
}

function newGame() {
        // Закрываем окно окончания предыдущей игры
    gameOverModal.hidden = true;
    const difficulty = difficultyElement.value;
    const settings = DIFFICULTIES[difficulty];

    messageElement.textContent = "Создаём новую головоломку…";
    gameFinished = true;
    clearInterval(timerId);

    // Генерация выполняется в браузере. Для первой версии это достаточно.
    const generated = generatePuzzle(settings.clues);

    solution = generated.solution;
    puzzle = generated.puzzle.map(row => [...row]);
    currentBoard = generated.puzzle.map(row => [...row]);

    selectedCharacter = null;
mistakes = 0;
gameFinished = false;

// Собираем все пустые клетки
const emptyCells = [];

for (let row = 0; row < 9; row++) {
    for (let col = 0; col < 9; col++) {
        if (puzzle[row][col] === 0) {
            emptyCells.push({ row, col });
        }
    }
}

// Случайно выбираем одну пустую клетку
selectedCell = emptyCells[
    Math.floor(Math.random() * emptyCells.length)
];

createBoard();
renderBoard();
startTimer();

    messageElement.textContent = `Новая игра: ${settings.label.toLowerCase()} уровень. Удачи!`;
}

document.getElementById("new-game").addEventListener("click", newGame);
restartAfterLossButton.addEventListener("click", newGame);
document.getElementById("erase").addEventListener("click", eraseSelectedCell);
document.getElementById("check").addEventListener("click", checkGame);
difficultyElement.addEventListener("change", newGame);

createBoard();
createCharacterPicker();
newGame();
