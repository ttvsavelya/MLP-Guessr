
// Генератор судоку работает в отдельном потоке,
// чтобы не блокировать интерфейс страницы.

const FULL_MASK = 0b1111111110;

// Перемешивание массива.
function shuffle(array) {
    const result = [...array];

    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
    }

    return result;
}

// Индекс квадрата 3x3.
function getBoxIndex(row, col) {
    return Math.floor(row / 3) * 3 + Math.floor(col / 3);
}

// Количество единичных битов в маске.
function countBits(mask) {
    let count = 0;

    while (mask !== 0) {
        mask &= mask - 1;
        count++;
    }

    return count;
}

// Получаем доступные цифры для клетки.
function getCandidates(row, col, rowMasks, colMasks, boxMasks) {
    const used =
        rowMasks[row] |
        colMasks[col] |
        boxMasks[getBoxIndex(row, col)];

    return FULL_MASK & ~used;
}

// Создаём маски на основе уже заполненной части сетки.
function createMasks(grid) {
    const rowMasks = Array(9).fill(0);
    const colMasks = Array(9).fill(0);
    const boxMasks = Array(9).fill(0);

    for (let row = 0; row < 9; row++) {
        for (let col = 0; col < 9; col++) {
            const value = grid[row][col];

            if (value === 0) continue;

            const bit = 1 << value;
            const box = getBoxIndex(row, col);

            if (
                (rowMasks[row] & bit) ||
                (colMasks[col] & bit) ||
                (boxMasks[box] & bit)
            ) {
                return null;
            }

            rowMasks[row] |= bit;
            colMasks[col] |= bit;
            boxMasks[box] |= bit;
        }
    }

    return { rowMasks, colMasks, boxMasks };
}

// Ищем пустую клетку с минимальным количеством вариантов.
// Это уменьшает количество перебираемых вариантов.
function findBestCell(grid, rowMasks, colMasks, boxMasks) {
    let bestCell = null;
    let bestMask = 0;
    let bestCount = 10;

    for (let row = 0; row < 9; row++) {
        for (let col = 0; col < 9; col++) {
            if (grid[row][col] !== 0) continue;

            const mask = getCandidates(
                row,
                col,
                rowMasks,
                colMasks,
                boxMasks
            );

            const count = countBits(mask);

            if (count === 0) {
                return { row, col, mask: 0 };
            }

            if (count < bestCount) {
                bestCell = { row, col };
                bestMask = mask;
                bestCount = count;
            }

            if (count === 1) {
                return { ...bestCell, mask: bestMask };
            }
        }
    }

    return bestCell
        ? { ...bestCell, mask: bestMask }
        : null;
}

// Заполняем полностью решённую сетку.
function fillGrid(grid, rowMasks, colMasks, boxMasks) {
    const cell = findBestCell(
        grid,
        rowMasks,
        colMasks,
        boxMasks
    );

    if (!cell) return true;
    if (cell.mask === 0) return false;

    const { row, col } = cell;
    const box = getBoxIndex(row, col);

    const candidates = [];

    for (let value = 1; value <= 9; value++) {
        if (cell.mask & (1 << value)) {
            candidates.push(value);
        }
    }

    for (const value of shuffle(candidates)) {
        const bit = 1 << value;

        grid[row][col] = value;
        rowMasks[row] |= bit;
        colMasks[col] |= bit;
        boxMasks[box] |= bit;

        if (fillGrid(grid, rowMasks, colMasks, boxMasks)) {
            return true;
        }

        grid[row][col] = 0;
        rowMasks[row] &= ~bit;
        colMasks[col] &= ~bit;
        boxMasks[box] &= ~bit;
    }

    return false;
}

// Считаем количество решений.
// Останавливаемся, когда найдено два: больше проверять не нужно.
function countSolutionsRecursive(
    grid,
    rowMasks,
    colMasks,
    boxMasks,
    limit
) {
    const cell = findBestCell(
        grid,
        rowMasks,
        colMasks,
        boxMasks
    );

    if (!cell) return 1;
    if (cell.mask === 0) return 0;

    const { row, col } = cell;
    const box = getBoxIndex(row, col);

    let total = 0;

    for (let value = 1; value <= 9; value++) {
        const bit = 1 << value;

        if (!(cell.mask & bit)) continue;

        grid[row][col] = value;
        rowMasks[row] |= bit;
        colMasks[col] |= bit;
        boxMasks[box] |= bit;

        total += countSolutionsRecursive(
            grid,
            rowMasks,
            colMasks,
            boxMasks,
            limit - total
        );

        grid[row][col] = 0;
        rowMasks[row] &= ~bit;
        colMasks[col] &= ~bit;
        boxMasks[box] &= ~bit;

        if (total >= limit) return total;
    }

    return total;
}

function countSolutions(grid, limit = 2) {
    const masks = createMasks(grid);

    if (!masks) return 0;

    return countSolutionsRecursive(
        grid,
        masks.rowMasks,
        masks.colMasks,
        masks.boxMasks,
        limit
    );
}

// Основная генерация головоломки.
function generatePuzzle(clueCount) {
    const solved = Array.from(
        { length: 9 },
        () => Array(9).fill(0)
    );

    const emptyMasks = {
        rowMasks: Array(9).fill(0),
        colMasks: Array(9).fill(0),
        boxMasks: Array(9).fill(0)
    };

    const completed = fillGrid(
        solved,
        emptyMasks.rowMasks,
        emptyMasks.colMasks,
        emptyMasks.boxMasks
    );

    if (!completed) {
        throw new Error("Не удалось создать решённую сетку.");
    }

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

        if (countSolutions(generated, 2) === 1) {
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

// Получаем задание от главной страницы.
self.addEventListener("message", event => {
    const { id, clueCount } = event.data;

    try {
        const result = generatePuzzle(clueCount);

        self.postMessage({
            id,
            result
        });
    } catch (error) {
        self.postMessage({
            id,
            error: error.message
        });
    }
});
