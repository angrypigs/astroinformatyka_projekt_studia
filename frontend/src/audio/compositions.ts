import bach from "../data/compositions/bwv565.json";
import elise from "../data/compositions/fur-elise.json";

export interface ScoreNote {
    time: number;
    duration: number;
    midi: number;
    velocity: number;
}

export interface Composition {
    id: string;
    title: string;
    composer: string;
    excerpt: string;
    source: { name: string; url: string };
    duration: number;
    notes: ScoreNote[];
}

export const COMPOSITIONS: Composition[] = [bach, elise];
