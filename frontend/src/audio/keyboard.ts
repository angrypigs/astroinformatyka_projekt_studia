export const PIANO_KEYS = [
    ["KeyQ", "Q"],
    ["Digit2", "2"],
    ["KeyW", "W"],
    ["Digit3", "3"],
    ["KeyE", "E"],
    ["KeyR", "R"],
    ["Digit5", "5"],
    ["KeyT", "T"],
    ["Digit6", "6"],
    ["KeyY", "Y"],
    ["Digit7", "7"],
    ["KeyU", "U"],
    ["KeyI", "I"],
    ["Digit9", "9"],
    ["KeyO", "O"],
    ["Digit0", "0"],
    ["KeyP", "P"],
] as const;

export function keyboardOffset(code: string): number | undefined {
    const index = PIANO_KEYS.findIndex(([key]) => key === code);
    if (index >= 0) return index;
    const match = /^Numpad([0-9])$/.exec(code);
    return match
        ? [0, 2, 4, 5, 7, 9, 11, 12, 14, 16][(Number(match[1]) + 9) % 10]
        : undefined;
}
