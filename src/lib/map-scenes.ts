// The landscape of each map: its own feature where the map has one, else the one of its type.
import type { SceneName } from "@/components/content/Scene.astro";

const OWN: Record<string, SceneName> = {
  arena: "walls",
  "black-forest": "forest",
  fortress: "castle",
  hideout: "palisade",
};
const BY_TYPE: Record<string, SceneName> = {
  open: "hills",
  closed: "forest",
  hybrid: "lake",
  water: "islands",
  nomad: "camp",
};

/** A map without a guide has no type, so it gets the neutral mountains. */
export const mapScene = (slug: string, type?: string): SceneName =>
  OWN[slug] ?? (type ? BY_TYPE[type] : "mountains");
