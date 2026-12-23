import type { Cube } from "@/lib/cube-query";
import { loadJson } from "./load-json";

export const loadCube = () => loadJson<Cube>("/civ-cube.json");
