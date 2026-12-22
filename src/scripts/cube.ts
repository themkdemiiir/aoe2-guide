import type { Cube } from "@/lib/cube-query";

let request: Promise<Cube> | null = null;

/** Loads the win-rate cube once. A failed load does not block the next try. */
export function loadCube(): Promise<Cube> {
  request ??= fetch("/civ-cube.json").then((response) => {
    if (!response.ok) throw new Error(`civ-cube.json ${response.status}`);
    return response.json();
  });
  request.catch(() => {
    request = null;
  });
  return request;
}
